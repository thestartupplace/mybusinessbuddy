import { departments, kpis as seedKpis, members, teams } from "./data/seed";
import type { Department, Kpi, Member, Team } from "./types";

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
  updateKpi(id: string, patch: KpiPatch): Promise<Kpi>;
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

class InMemoryKpiRepository implements KpiRepository {
  private kpis: Kpi[] = clone(seedKpis);

  async getSnapshot(): Promise<Snapshot> {
    return {
      departments: clone(departments),
      teams: clone(teams),
      members: clone(members),
      kpis: clone(this.kpis),
      readAt: new Date().toISOString(),
    };
  }

  async listKpis() {
    return clone(this.kpis);
  }

  async getKpi(id: string) {
    const found = this.kpis.find((k) => k.id === id);
    return found ? clone(found) : null;
  }

  async updateKpi(id: string, patch: KpiPatch): Promise<Kpi> {
    const index = this.kpis.findIndex((k) => k.id === id);
    if (index === -1) throw new RepositoryError(`Unknown KPI "${id}"`, 404);

    const current = this.kpis[index];
    const next: Kpi = { ...current, history: [...current.history] };

    if (patch.actual !== undefined) {
      if (!Number.isFinite(patch.actual))
        throw new RepositoryError("`actual` must be a finite number", 422);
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
      next.target = patch.target;
      next.history = next.history.map((p) => ({ ...p, target: patch.target! }));
    }

    if (patch.notes !== undefined) {
      const trimmed = (patch.notes ?? "").trim();
      next.notes = trimmed.length ? trimmed.slice(0, 400) : undefined;
    }

    next.updatedAt = new Date().toISOString();
    this.kpis[index] = next;
    return clone(next);
  }

  async reset() {
    this.kpis = clone(seedKpis);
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
