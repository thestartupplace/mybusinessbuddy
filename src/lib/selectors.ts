import { parseCsv } from "./csv";
import { enrich, healthScore, statusCounts, statusOf } from "./metrics";
import type { KpiPatch, Snapshot } from "./repository";
import type {
  AgentContext,
  Filters,
  KpiInsight,
  PerformanceStatus,
} from "./types";

/**
 * Derived-state layer.
 *
 * Components read from here rather than recomputing; the AI agent (Step 3) is
 * handed `buildAgentContext(...)` output, so the model sees exactly the numbers
 * the user is looking at — same filters, same window, same rounding.
 */

export const DEFAULT_FILTERS: Filters = {
  search: "",
  departmentId: "all",
  teamId: "all",
  category: "all",
  status: "all",
  timeframe: "weekly",
  periods: 12,
};

export function selectAllInsights(
  snapshot: Snapshot,
  window: Filters["timeframe"],
): KpiInsight[] {
  const lookups = {
    departments: snapshot.departments,
    teams: snapshot.teams,
    members: snapshot.members,
  };
  return snapshot.kpis.map((k) => enrich(k, lookups, window));
}

export function matchesFilters(kpi: KpiInsight, filters: Filters): boolean {
  if (filters.departmentId !== "all" && kpi.departmentId !== filters.departmentId)
    return false;
  if (filters.teamId !== "all" && kpi.teamId !== filters.teamId) return false;
  if (filters.category !== "all" && kpi.category !== filters.category) return false;
  if (filters.status !== "all" && kpi.status !== filters.status) return false;

  const q = filters.search.trim().toLowerCase();
  if (!q) return true;
  return [
    kpi.name,
    kpi.description,
    kpi.teamName,
    kpi.departmentName,
    kpi.ownerName,
    kpi.category,
    kpi.notes ?? "",
  ]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

export function selectFiltered(all: KpiInsight[], filters: Filters): KpiInsight[] {
  return all.filter((k) => matchesFilters(k, filters));
}

export interface Rollup {
  id: string;
  name: string;
  sub: string;
  score: number;
  status: PerformanceStatus;
  count: number;
  atRisk: number;
}

function rollup(
  list: KpiInsight[],
  keyOf: (k: KpiInsight) => string,
  nameOf: (k: KpiInsight) => string,
  subOf: (k: KpiInsight) => string,
): Rollup[] {
  const groups = new Map<string, KpiInsight[]>();
  for (const k of list) {
    const key = keyOf(k);
    const bucket = groups.get(key);
    if (bucket) bucket.push(k);
    else groups.set(key, [k]);
  }
  return [...groups.entries()]
    .map(([id, group]) => {
      const score = healthScore(group);
      return {
        id,
        name: nameOf(group[0]),
        sub: subOf(group[0]),
        score,
        status: statusOf(score),
        count: group.length,
        atRisk: group.filter(
          (k) => k.status === "at-risk" || k.status === "underperforming",
        ).length,
      };
    })
    .sort((a, b) => b.score - a.score);
}

export const selectTeamRollups = (list: KpiInsight[]) =>
  rollup(
    list,
    (k) => k.teamId,
    (k) => k.teamName,
    (k) => k.departmentName,
  );

export const selectDepartmentRollups = (list: KpiInsight[]) =>
  rollup(
    list,
    (k) => k.departmentId,
    (k) => k.departmentName,
    () => "Department",
  );

export const selectCategoryRollups = (list: KpiInsight[]) =>
  rollup(
    list,
    (k) => k.category,
    (k) => k.category,
    () => "Category",
  );

export interface Summary {
  count: number;
  health: number;
  onTarget: number;
  atRisk: number;
  improving: number;
  declining: number;
  avgDeltaPct: number;
  teams: number;
  departments: number;
  statusCounts: Record<PerformanceStatus, number>;
  worst: KpiInsight[];
  best: KpiInsight[];
}

export function selectSummary(list: KpiInsight[]): Summary {
  const count = list.length;
  const byAttainment = [...list].sort((a, b) => a.attainment - b.attainment);
  return {
    count,
    health: healthScore(list),
    onTarget: list.filter(
      (k) => k.status === "on-track" || k.status === "exceeding",
    ).length,
    atRisk: list.filter(
      (k) => k.status === "at-risk" || k.status === "underperforming",
    ).length,
    improving: list.filter((k) => k.trend === "improving").length,
    declining: list.filter((k) => k.trend === "declining").length,
    avgDeltaPct: count
      ? Math.round((list.reduce((s, k) => s + k.deltaPct, 0) / count) * 10) / 10
      : 0,
    teams: new Set(list.map((k) => k.teamId)).size,
    departments: new Set(list.map((k) => k.departmentId)).size,
    statusCounts: statusCounts(list),
    worst: byAttainment.slice(0, 5),
    best: byAttainment.slice(-3).reverse(),
  };
}

/** Blended attainment series used by the trend chart. */
export interface TrendPoint {
  date: string;
  blended: number;
  best: number;
  worst: number;
}

export function selectTrendSeries(list: KpiInsight[], periods: number): TrendPoint[] {
  if (list.length === 0) return [];
  const depth = Math.min(...list.map((k) => k.history.length), periods);
  const totalWeight = list.reduce((s, k) => s + k.weight, 0) || 1;

  return Array.from({ length: depth }, (_, i) => {
    let weighted = 0;
    let best = -Infinity;
    let worst = Infinity;
    let date = "";
    for (const k of list) {
      const p = k.history[k.history.length - depth + i];
      if (!p) continue;
      date = p.date;
      const ratio =
        k.direction === "up"
          ? p.actual / (p.target || 1)
          : (p.target || 1) / (p.actual || 1);
      const pct = Math.min(ratio * 100, 145);
      weighted += pct * k.weight;
      best = Math.max(best, pct);
      worst = Math.min(worst, pct);
    }
    return {
      date,
      blended: Math.round((weighted / totalWeight) * 10) / 10,
      best: Math.round(best * 10) / 10,
      worst: Math.round(worst * 10) / 10,
    };
  });
}

/**
 * The grounded payload handed to the AI agent. Deliberately small and flat:
 * only the KPIs currently in view, only the fields an answer can cite.
 */
export function buildAgentContext(
  list: KpiInsight[],
  filters: Filters,
): AgentContext {
  const summary = selectSummary(list);
  return {
    generatedAt: new Date().toISOString(),
    filters,
    organization: {
      kpiCount: summary.count,
      healthScore: summary.health,
      statusCounts: summary.statusCounts,
    },
    kpis: list.map((k) => ({
      id: k.id,
      name: k.name,
      category: k.category,
      teamName: k.teamName,
      departmentName: k.departmentName,
      ownerName: k.ownerName,
      unit: k.unit,
      direction: k.direction,
      timeframe: k.timeframe,
      target: k.target,
      actual: k.actual,
      previous: k.previous,
      attainment: k.attainment,
      status: k.status,
      trend: k.trend,
    })),
    teams: selectTeamRollups(list).map((t) => ({
      id: t.id,
      name: t.name,
      department: t.sub,
      healthScore: t.score,
      kpiCount: t.count,
      atRisk: t.atRisk,
    })),
  };
}

/* ---------- filter serialisation (URL round-trip) ---------- */

const FILTER_KEYS = [
  "search",
  "departmentId",
  "teamId",
  "category",
  "status",
  "timeframe",
] as const;

export function filtersToQuery(filters: Filters): string {
  const params = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = filters[key];
    if (value && value !== "all" && value !== DEFAULT_FILTERS[key]) {
      params.set(key === "departmentId" ? "dept" : key === "teamId" ? "team" : key, String(value));
    }
  }
  return params.toString();
}

const CATEGORIES = [
  "Revenue",
  "Growth",
  "Delivery",
  "Quality",
  "Customer",
  "People",
  "Efficiency",
];
const STATUSES = ["exceeding", "on-track", "at-risk", "underperforming"];
const TIMEFRAMES = ["weekly", "monthly", "quarterly"];

/**
 * Parses a query string back into filters. Unknown values fall back to the
 * default rather than being trusted — a hand-edited URL should never put the
 * dashboard into a state that silently matches nothing.
 */
export function filtersFromQuery(query: string): Filters {
  const params = new URLSearchParams(query);
  const oneOf = (key: string, allowed: string[], fallback: string) => {
    const value = params.get(key);
    return value && allowed.includes(value) ? value : fallback;
  };
  return {
    ...DEFAULT_FILTERS,
    search: (params.get("search") ?? "").slice(0, 120),
    departmentId: params.get("dept") || "all",
    teamId: params.get("team") || "all",
    category: oneOf("category", CATEGORIES, "all") as Filters["category"],
    status: oneOf("status", STATUSES, "all") as Filters["status"],
    timeframe: oneOf("timeframe", TIMEFRAMES, "weekly") as Filters["timeframe"],
  };
}

/* ---------- export ---------- */

export function toCsv(list: KpiInsight[]): string {
  const headers = [
    "KPI",
    "Category",
    "Department",
    "Team",
    "Owner",
    "Cadence",
    "Unit",
    "Direction",
    "Actual",
    "Target",
    "Previous",
    "Attainment %",
    "Status",
    "Trend",
    "Change %",
    "Updated",
  ];
  const escape = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = list.map((k) =>
    [
      k.name,
      k.category,
      k.departmentName,
      k.teamName,
      k.ownerName,
      k.timeframe,
      k.unit,
      k.direction,
      k.actual,
      k.target,
      k.previous,
      k.attainment,
      k.status,
      k.trend,
      k.deltaPct,
      k.updatedAt,
    ]
      .map(escape)
      .join(","),
  );
  return [headers.join(","), ...rows].join("\n");
}

/* ---------- import ---------- */

export interface ImportPatch {
  id: string;
  name: string;
  patch: KpiPatch;
}

export interface ImportOutcome {
  patches: ImportPatch[];
  errors: string[];
}

/**
 * Matches an uploaded report against the KPIs already on record and produces
 * the patches to apply. Rows are matched by name (case-insensitive) against
 * the "KPI" column, so a report exported via `toCsv`, edited in a
 * spreadsheet, and re-uploaded round-trips without any reformatting.
 */
export function buildImportPatches(
  csv: string,
  kpis: Array<{ id: string; name: string }>,
): ImportOutcome {
  const rows = parseCsv(csv);
  if (rows.length === 0) return { patches: [], errors: ["The file is empty."] };

  const [headerRow, ...dataRows] = rows;
  const header = headerRow.map((h) => h.trim().toLowerCase());
  const nameIdx = header.findIndex((h) => h === "kpi" || h === "name");
  const actualIdx = header.indexOf("actual");
  const targetIdx = header.indexOf("target");
  const notesIdx = header.indexOf("notes");

  if (nameIdx === -1)
    return { patches: [], errors: ['Missing a "KPI" column.'] };
  if (actualIdx === -1 && targetIdx === -1)
    return {
      patches: [],
      errors: ['Need at least an "Actual" or "Target" column.'],
    };

  const byName = new Map(kpis.map((k) => [k.name.trim().toLowerCase(), k]));
  const patches: ImportPatch[] = [];
  const errors: string[] = [];

  dataRows.forEach((row, i) => {
    if (row.every((cell) => cell.trim() === "")) return; // blank line
    const line = i + 2; // header occupies line 1

    const name = (row[nameIdx] ?? "").trim();
    if (!name) {
      errors.push(`Row ${line}: missing KPI name.`);
      return;
    }
    const kpi = byName.get(name.toLowerCase());
    if (!kpi) {
      errors.push(`Row ${line}: no KPI named "${name}".`);
      return;
    }

    const patch: KpiPatch = {};
    if (actualIdx !== -1 && row[actualIdx]?.trim()) {
      const n = Number(row[actualIdx]);
      if (!Number.isFinite(n)) {
        errors.push(`Row ${line} (${name}): "Actual" is not a number.`);
        return;
      }
      patch.actual = n;
    }
    if (targetIdx !== -1 && row[targetIdx]?.trim()) {
      const n = Number(row[targetIdx]);
      if (!Number.isFinite(n) || n <= 0) {
        errors.push(
          `Row ${line} (${name}): "Target" must be a number greater than zero.`,
        );
        return;
      }
      patch.target = n;
    }
    if (notesIdx !== -1 && row[notesIdx] !== undefined) {
      patch.notes = row[notesIdx];
    }

    if (Object.keys(patch).length === 0) return; // nothing to change
    patches.push({ id: kpi.id, name: kpi.name, patch });
  });

  return { patches, errors };
}
