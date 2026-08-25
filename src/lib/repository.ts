import { departments, kpis as seedKpis, members, teams } from "./data/seed";
import type { ActivityChange, ActivityEvent, Department, Kpi, Member, Team } from "./types";

/**
 * The only surface the app uses to reach data.
 *
 * Everything above this line (routes, selectors, components, the agent) talks to
 * `KpiRepository`. Swapping the in-memory implementation for Postgres/Prisma is
 * therefore a single-file change: implement this interface and export a
 * different `repository` singleton at the bottom of the file.
 */
export interface Snapshot {
  departments: Department[];
  teams: Team[];
  members: Member[];
  kpis: Kpi[];
  /** Most recent first. */
  activity: ActivityEvent[];
  /** ISO timestamp of the read, so clients can show data freshness. */
  readAt: string;
}

/** Fields a user is allowed to change from the dashboard. */
export interface KpiPatch {
  actual?: number;
  target?: number;
  notes?: string | null;
}

export interface KpiRepository {
  getSnapshot(): Promise<Snapshot>;
  listKpis(): Promise<Kpi[]>;
  getKpi(id: string): Promise<Kpi | null>;
  updateKpi(id: string, patch: KpiPatch, source?: ActivityEvent["kind"]): Promise<Kpi>;
  listActivity(): Promise<ActivityEvent[]>;
  reset(): Promise<void>;
}

export class RepositoryError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "RepositoryError";
  }
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Oldest-first cap on the in-memory activity log, so a long-running dev server doesn't grow it unbounded. */
const ACTIVITY_LIMIT = 300;

class InMemoryKpiRepository implements KpiRepository {
  private kpis: Kpi[] = clone(seedKpis);
  private activity: ActivityEvent[] = [];
  private activitySeq = 0;

  async getSnapshot(): Promise<Snapshot> {
    return {
      departments: clone(departments),
      teams: clone(teams),
      members: clone(members),
      kpis: clone(this.kpis),
      activity: await this.listActivity(),
      readAt: new Date().toISOString(),
    };
  }

  async listActivity(): Promise<ActivityEvent[]> {
    return clone([...this.activity].reverse());
  }

  async listKpis() {
    return clone(this.kpis);
  }

  async getKpi(id: string) {
    const found = this.kpis.find((k) => k.id === id);
    return found ? clone(found) : null;
  }

  async updateKpi(
    id: string,
    patch: KpiPatch,
    source: ActivityEvent["kind"] = "edit",
  ): Promise<Kpi> {
    const index = this.kpis.findIndex((k) => k.id === id);
    if (index === -1) throw new RepositoryError(`Unknown KPI "${id}"`, 404);

    const current = this.kpis[index];
    const next: Kpi = { ...current, history: [...current.history] };
    const changes: ActivityChange[] = [];

    if (patch.actual !== undefined) {
      if (!Number.isFinite(patch.actual))
        throw new RepositoryError("`actual` must be a finite number", 422);
      if (patch.actual !== current.actual)
        changes.push({ field: "actual", from: current.actual, to: patch.actual });
      next.actual = patch.actual;
      // The latest observation *is* the current value — keep them in step so
      // charts, sparklines and the trend baseline never disagree with the table.
      const last = next.history[next.history.length - 1];
      next.history[next.history.length - 1] = { ...last, actual: patch.actual };
    }

    if (patch.target !== undefined) {
      if (!Number.isFinite(patch.target))
        throw new RepositoryError("`target` must be a finite number", 422);
      if (patch.target <= 0)
        throw new RepositoryError("`target` must be greater than zero", 422);
      if (patch.target !== current.target)
        changes.push({ field: "target", from: current.target, to: patch.target });
      next.target = patch.target;
      next.history = next.history.map((p) => ({ ...p, target: patch.target! }));
    }

    if (patch.notes !== undefined) {
      const trimmed = (patch.notes ?? "").trim();
      next.notes = trimmed.length ? trimmed.slice(0, 400) : undefined;
      if (next.notes !== current.notes)
        changes.push({
          field: "notes",
          from: current.notes ?? null,
          to: next.notes ?? null,
        });
    }

    next.updatedAt = new Date().toISOString();
    this.kpis[index] = next;

    if (changes.length > 0) {
      this.activity.push({
        id: `evt-${++this.activitySeq}`,
        kind: source,
        kpiId: next.id,
        kpiName: next.name,
        changes,
        at: next.updatedAt,
      });
      if (this.activity.length > ACTIVITY_LIMIT) this.activity.shift();
    }

    return clone(next);
  }

  async reset() {
    this.kpis = clone(seedKpis);
    this.activity = [];
    this.activitySeq = 0;
  }
}

/**
 * Module-level singleton. In dev, Next's module cache is cleared on some hot
 * reloads, so the instance is parked on `globalThis` to keep edits alive.
 */
const globalForRepo = globalThis as unknown as { __ptRepo?: KpiRepository };

export const repository: KpiRepository =
  globalForRepo.__ptRepo ?? new InMemoryKpiRepository();

if (process.env.NODE_ENV !== "production") globalForRepo.__ptRepo = repository;
