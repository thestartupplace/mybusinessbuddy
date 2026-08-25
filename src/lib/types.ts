/**
 * Domain model for PerformanceTrack.
 *
 * Everything the dashboard renders and everything the AI agent reasons over is
 * described here. The agent receives a serialized subset of these types as its
 * context payload, so keep the shapes small, flat and self-describing.
 */

export type PerformanceStatus =
  | "exceeding"
  | "on-track"
  | "at-risk"
  | "underperforming";

/** Whether a higher actual value is good ("up") or bad ("down", e.g. churn). */
export type MetricDirection = "up" | "down";

export type MetricUnit =
  | "number"
  | "percent"
  | "currency"
  | "days"
  | "hours"
  | "score";

export type Timeframe = "weekly" | "monthly" | "quarterly";

export type KpiCategory =
  | "Revenue"
  | "Growth"
  | "Delivery"
  | "Quality"
  | "Customer"
  | "People"
  | "Efficiency";

export interface Department {
  id: string;
  name: string;
  color: string;
}

export interface Team {
  id: string;
  name: string;
  departmentId: string;
  leadId: string;
  headcount: number;
}

export interface Member {
  id: string;
  name: string;
  role: string;
  teamId: string;
  initials: string;
}

/** A single observation of a KPI at a point in time. */
export interface PerformancePoint {
  /** ISO date (YYYY-MM-DD) marking the end of the period. */
  date: string;
  actual: number;
  target: number;
}

export interface Kpi {
  id: string;
  name: string;
  description: string;
  category: KpiCategory;
  departmentId: string;
  teamId: string;
  ownerId: string;
  unit: MetricUnit;
  direction: MetricDirection;
  timeframe: Timeframe;
  /** Relative importance (1-5) used to weight the composite health score. */
  weight: number;
  target: number;
  actual: number;
  /** Value in the immediately preceding period, for delta calculations. */
  previous: number;
  /** Trailing observations, oldest first. */
  history: PerformancePoint[];
  updatedAt: string;
  notes?: string;
}

/** A KPI enriched with everything derived from it. */
export interface KpiInsight extends Kpi {
  attainment: number;
  status: PerformanceStatus;
  delta: number;
  deltaPct: number;
  trend: "improving" | "declining" | "flat";
  departmentName: string;
  teamName: string;
  ownerName: string;
}

export interface Filters {
  search: string;
  departmentId: string | "all";
  teamId: string | "all";
  category: KpiCategory | "all";
  status: PerformanceStatus | "all";
  timeframe: Timeframe;
  /** Number of trailing periods included in charts and comparisons. */
  periods: number;
}

export interface OverviewStat {
  id: string;
  label: string;
  value: number;
  unit: MetricUnit;
  delta: number;
  helper: string;
  status?: PerformanceStatus;
}

/** Payload handed to the AI agent as grounded context. */
export interface AgentContext {
  generatedAt: string;
  filters: Filters;
  organization: {
    kpiCount: number;
    healthScore: number;
    statusCounts: Record<PerformanceStatus, number>;
  };
  kpis: Array<
    Pick<
      KpiInsight,
      | "id"
      | "name"
      | "category"
      | "teamName"
      | "departmentName"
      | "ownerName"
      | "unit"
      | "direction"
      | "timeframe"
      | "target"
      | "actual"
      | "previous"
      | "attainment"
      | "status"
      | "trend"
    >
  >;
  teams: Array<{
    id: string;
    name: string;
    department: string;
    healthScore: number;
    kpiCount: number;
    atRisk: number;
  }>;
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  /** KPI ids the answer was grounded in, for source chips in the UI. */
  citations?: string[];
  source?: "rules" | "llm";
}

export interface AgentInsight {
  id: string;
  severity: "critical" | "warning" | "positive" | "info";
  title: string;
  detail: string;
  kpiIds: string[];
  action?: string;
}

/** One field changed on a KPI, recorded for the Activity feed. */
export interface ActivityChange {
  field: "actual" | "target" | "notes";
  from: number | string | null;
  to: number | string | null;
}

export interface ActivityEvent {
  id: string;
  /** A single-KPI edit from the drawer, or a row applied from an uploaded report. */
  kind: "edit" | "import";
  kpiId: string;
  kpiName: string;
  changes: ActivityChange[];
  at: string;
}
