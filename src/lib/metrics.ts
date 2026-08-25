import type {
  Department,
  Kpi,
  KpiInsight,
  Member,
  PerformanceStatus,
  Team,
  Timeframe,
} from "./types";

/**
 * Attainment is normalised so that 100 always means "hit target", regardless of
 * whether the metric is one where up is good (revenue) or down is good (churn,
 * cycle time, defect rate).
 */
export function attainmentOf(kpi: Pick<Kpi, "actual" | "target" | "direction">) {
  const { actual, target, direction } = kpi;
  if (target === 0) return actual === 0 ? 100 : 0;
  const raw = direction === "up" ? actual / target : target / actual;
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.round(raw * 1000) / 10;
}

export const STATUS_THRESHOLDS = {
  exceeding: 105,
  onTrack: 95,
  atRisk: 85,
} as const;

export function statusOf(attainment: number): PerformanceStatus {
  if (attainment >= STATUS_THRESHOLDS.exceeding) return "exceeding";
  if (attainment >= STATUS_THRESHOLDS.onTrack) return "on-track";
  if (attainment >= STATUS_THRESHOLDS.atRisk) return "at-risk";
  return "underperforming";
}

export const STATUS_ORDER: PerformanceStatus[] = [
  "underperforming",
  "at-risk",
  "on-track",
  "exceeding",
];

/** Rough length of each cadence, in weeks — used to align comparison windows. */
const CADENCE_WEEKS: Record<Timeframe, number> = {
  weekly: 1,
  monthly: 4,
  quarterly: 12,
};

/**
 * How many of a KPI's own observations to step back to find the baseline for the
 * selected reporting window. A weekly KPI viewed on a monthly window compares
 * against four observations ago; a quarterly KPI always compares against one.
 */
export function baselineSteps(cadence: Timeframe, window: Timeframe) {
  return Math.max(1, Math.round(CADENCE_WEEKS[window] / CADENCE_WEEKS[cadence]));
}

/** The KPI's value one comparison window ago, given the selected reporting window. */
export function baselineValue(kpi: Kpi, window: Timeframe) {
  const steps = baselineSteps(kpi.timeframe, window);
  const idx = kpi.history.length - 1 - steps;
  if (idx >= 0) return kpi.history[idx].actual;
  return kpi.history.length > 1 ? kpi.history[0].actual : kpi.previous;
}

/** Signed change vs. the baseline, oriented so positive is always good. */
export function trendOf(kpi: Pick<Kpi, "actual" | "previous" | "direction">) {
  const raw = kpi.actual - kpi.previous;
  const oriented = kpi.direction === "up" ? raw : -raw;
  const base = Math.abs(kpi.previous) || 1;
  const pct = (oriented / base) * 100;
  const trend: KpiInsight["trend"] =
    Math.abs(pct) < 1 ? "flat" : pct > 0 ? "improving" : "declining";
  return { delta: raw, deltaPct: Math.round(pct * 10) / 10, trend };
}

export function enrich(
  kpi: Kpi,
  lookups: {
    departments: Department[];
    teams: Team[];
    members: Member[];
  },
  /** Reporting window the dashboard is currently set to. */
  window: Timeframe = "weekly",
): KpiInsight {
  const attainment = attainmentOf(kpi);
  const previous = baselineValue(kpi, window);
  const { delta, deltaPct, trend } = trendOf({ ...kpi, previous });
  return {
    ...kpi,
    previous,
    attainment,
    status: statusOf(attainment),
    delta,
    deltaPct,
    trend,
    departmentName:
      lookups.departments.find((d) => d.id === kpi.departmentId)?.name ?? "—",
    teamName: lookups.teams.find((t) => t.id === kpi.teamId)?.name ?? "—",
    ownerName: lookups.members.find((m) => m.id === kpi.ownerId)?.name ?? "—",
  };
}

/**
 * Weighted composite health score for a set of KPIs. Attainment is capped at
 * 110 so one runaway metric cannot mask several failing ones.
 */
export function healthScore(kpis: Array<Pick<KpiInsight, "attainment" | "weight">>) {
  if (kpis.length === 0) return 0;
  const totalWeight = kpis.reduce((sum, k) => sum + k.weight, 0) || 1;
  const weighted = kpis.reduce(
    (sum, k) => sum + Math.min(k.attainment, 110) * k.weight,
    0,
  );
  return Math.round((weighted / totalWeight) * 10) / 10;
}

export function statusCounts(
  kpis: Array<Pick<KpiInsight, "status">>,
): Record<PerformanceStatus, number> {
  const counts: Record<PerformanceStatus, number> = {
    exceeding: 0,
    "on-track": 0,
    "at-risk": 0,
    underperforming: 0,
  };
  for (const k of kpis) counts[k.status] += 1;
  return counts;
}
