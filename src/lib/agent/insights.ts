import { formatValue } from "../format";
import { selectSummary, selectTeamRollups } from "../selectors";
import type { AgentInsight, Filters, KpiInsight } from "../types";

/**
 * Deterministic insight engine.
 *
 * This is the agent's floor, not its ceiling: it runs with no network, no API
 * key and no latency, and it produces the flags and the period summary. When an
 * LLM is configured it receives these same findings as grounded facts, so the
 * prose can get better but the numbers can never drift.
 */

/** Attainment at each historical observation, normalised the same way as `attainmentOf`. */
export function attainmentSeries(kpi: KpiInsight): number[] {
  return kpi.history.map((p) =>
    kpi.direction === "up"
      ? (p.actual / (p.target || 1)) * 100
      : ((p.target || 1) / (p.actual || 1)) * 100,
  );
}

/** Length of the current run of consecutive declines (or improvements). */
export function streakOf(kpi: KpiInsight): { direction: "down" | "up"; length: number } {
  const series = attainmentSeries(kpi);
  if (series.length < 3) return { direction: "up", length: 0 };
  const last = series[series.length - 1];
  const prev = series[series.length - 2];
  const direction: "down" | "up" = last < prev ? "down" : "up";
  let length = 1;
  for (let i = series.length - 2; i > 0; i -= 1) {
    const falling = series[i] < series[i - 1];
    if ((direction === "down") === falling) length += 1;
    else break;
  }
  return { direction, length };
}

const pct = (n: number) => `${n.toFixed(1)}%`;

function actualVsTarget(k: KpiInsight) {
  return `${formatValue(k.actual, k.unit)} against a target of ${formatValue(k.target, k.unit)}`;
}

/**
 * Ranked, deduplicated findings for the KPI set currently in view.
 * Severity order: critical → warning → positive → info.
 */
export function generateInsights(list: KpiInsight[]): AgentInsight[] {
  if (list.length === 0) return [];

  const insights: AgentInsight[] = [];
  const claimed = new Set<string>();
  const claim = (id: string) => {
    if (claimed.has(id)) return false;
    claimed.add(id);
    return true;
  };

  /* 1. Heavily weighted metrics that are underperforming. */
  const critical = list
    .filter((k) => k.status === "underperforming")
    .sort((a, b) => b.weight - a.weight || a.attainment - b.attainment);

  for (const k of critical.slice(0, 3)) {
    if (!claim(k.id)) continue;
    const streak = streakOf(k);
    const trendClause =
      streak.direction === "down" && streak.length >= 3
        ? ` It has fallen for ${streak.length} consecutive periods.`
        : k.trend === "improving"
          ? ` It is recovering — up ${pct(Math.abs(k.deltaPct))} on the last period.`
          : "";
    insights.push({
      id: `critical-${k.id}`,
      severity: "critical",
      title: `${k.name} is at ${Math.round(k.attainment)}% of target`,
      detail: `${k.teamName} is reporting ${actualVsTarget(k)} (weight ${k.weight}/5).${trendClause}${
        k.notes ? ` Owner note: “${k.notes}”` : ""
      }`,
      kpiIds: [k.id],
      action:
        k.weight >= 4
          ? `Escalate with ${k.ownerName} — this is one of the highest-weighted metrics in the set.`
          : `Ask ${k.ownerName} for a recovery plan before the next review.`,
    });
  }

  /* 2. At-risk metrics that are still sliding — the ones about to become critical. */
  const sliding = list
    .filter((k) => k.status === "at-risk" && k.trend === "declining")
    .sort((a, b) => a.deltaPct - b.deltaPct);

  for (const k of sliding.slice(0, 2)) {
    if (!claim(k.id)) continue;
    insights.push({
      id: `sliding-${k.id}`,
      severity: "warning",
      title: `${k.name} is slipping toward underperformance`,
      detail: `At ${Math.round(k.attainment)}% of target and down ${pct(Math.abs(k.deltaPct))} on the last period. ${k.teamName} owns this metric.`,
      kpiIds: [k.id],
      action: `Worth a check-in with ${k.ownerName} before it crosses the 85% threshold.`,
    });
  }

  /* 3. Sustained declines regardless of current status — the early warning. */
  const streaking = list
    .map((k) => ({ k, streak: streakOf(k) }))
    .filter(
      ({ k, streak }) =>
        streak.direction === "down" && streak.length >= 3 && !claimed.has(k.id),
    )
    .sort((a, b) => b.streak.length - a.streak.length);

  for (const { k, streak } of streaking.slice(0, 2)) {
    if (!claim(k.id)) continue;
    insights.push({
      id: `streak-${k.id}`,
      severity: "warning",
      title: `${k.name} has declined ${streak.length} periods running`,
      detail: `Still ${k.status === "exceeding" || k.status === "on-track" ? "inside" : "outside"} target at ${Math.round(k.attainment)}%, but the direction of travel is consistent. Currently ${actualVsTarget(k)}.`,
      kpiIds: [k.id],
      action: "Look for a structural cause rather than period-to-period noise.",
    });
  }

  /* 4. Teams carrying a disproportionate share of the problems. */
  const rollups = selectTeamRollups(list);
  const concentrated = rollups
    .filter((t) => t.atRisk >= 2 && t.score < 95)
    .sort((a, b) => a.score - b.score);

  for (const team of concentrated.slice(0, 1)) {
    insights.push({
      id: `team-${team.id}`,
      severity: "warning",
      title: `${team.name} is carrying ${team.atRisk} of the flagged metrics`,
      detail: `Weighted attainment across the team is ${pct(team.score)} over ${team.count} KPIs (${team.sub}).`,
      kpiIds: list.filter((k) => k.teamId === team.id).map((k) => k.id),
      action: "Check whether these share a root cause — capacity, tooling or scope.",
    });
  }

  /* 5. The good news, so the panel is not only alarms. */
  const improvers = list
    .filter((k) => k.trend === "improving" && !claimed.has(k.id))
    .sort((a, b) => b.deltaPct - a.deltaPct);

  if (improvers.length > 0) {
    const k = improvers[0];
    claim(k.id);
    insights.push({
      id: `improver-${k.id}`,
      severity: "positive",
      title: `${k.name} is the strongest mover, up ${pct(Math.abs(k.deltaPct))}`,
      detail: `${k.teamName} is now at ${Math.round(k.attainment)}% of target — ${actualVsTarget(k)}.`,
      kpiIds: [k.id],
    });
  }

  const exceeding = list.filter((k) => k.status === "exceeding");
  if (exceeding.length >= 2) {
    insights.push({
      id: "exceeding-group",
      severity: "positive",
      title: `${exceeding.length} metrics are running above target`,
      detail: `Led by ${exceeding
        .slice()
        .sort((a, b) => b.attainment - a.attainment)
        .slice(0, 2)
        .map((k) => `${k.name} (${Math.round(k.attainment)}%)`)
        .join(" and ")}.`,
      kpiIds: exceeding.map((k) => k.id),
    });
  }

  /* 6. All-clear, when there is genuinely nothing to flag. */
  if (insights.every((i) => i.severity === "positive")) {
    const summary = selectSummary(list);
    insights.unshift({
      id: "all-clear",
      severity: "info",
      title: "Nothing is flagged in this view",
      detail: `All ${summary.count} KPIs are at or above 85% of target, with weighted attainment of ${pct(summary.health)}.`,
      kpiIds: [],
    });
  }

  const rank = { critical: 0, warning: 1, positive: 2, info: 3 } as const;
  return insights.sort((a, b) => rank[a.severity] - rank[b.severity]).slice(0, 6);
}

const WINDOW_WORD: Record<Filters["timeframe"], string> = {
  weekly: "this week",
  monthly: "this month",
  quarterly: "this quarter",
};

/** Narrative period summary — the "how did we do?" answer. */
export function generateSummary(
  list: KpiInsight[],
  filters: Filters,
  /** Overrides the filter-derived label when a question narrowed the set itself. */
  scopeLabel?: string,
): string {
  if (list.length === 0)
    return "There are no KPIs in the current view, so there is nothing to summarise. Try clearing a filter.";

  const s = selectSummary(list);
  const window = WINDOW_WORD[filters.timeframe];
  const scope = scopeLabel ?? describeScope(list, filters);

  const direction =
    s.avgDeltaPct > 0.5
      ? `up ${pct(s.avgDeltaPct)} on the previous period`
      : s.avgDeltaPct < -0.5
        ? `down ${pct(Math.abs(s.avgDeltaPct))} on the previous period`
        : "broadly flat on the previous period";

  const lines: string[] = [];

  lines.push(
    `**${scope} ${window}:** weighted attainment is ${pct(s.health)}, ${direction}. ${s.onTarget} of ${s.count} KPIs are at or above target.`,
  );

  if (s.atRisk > 0) {
    // Only metrics that are actually flagged — never pad the list with healthy ones.
    const worst = s.worst
      .filter((k) => k.status === "at-risk" || k.status === "underperforming")
      .slice(0, 3);
    lines.push(
      `**Needs attention (${s.atRisk}):** ${worst
        .map((k) => `${k.name} at ${Math.round(k.attainment)}% (${k.teamName})`)
        .join("; ")}.`,
    );
  } else {
    lines.push("**Needs attention:** nothing is below 85% of target.");
  }

  if (s.best.length > 0) {
    lines.push(
      `**Strongest:** ${s.best
        .slice(0, 2)
        .map((k) => `${k.name} at ${Math.round(k.attainment)}%`)
        .join(" and ")}.`,
    );
  }

  lines.push(
    `**Direction:** ${s.improving} metric${s.improving === 1 ? "" : "s"} improving, ${s.declining} declining.`,
  );

  const topInsight = generateInsights(list).find((i) => i.action);
  if (topInsight?.action) lines.push(`**Next step:** ${topInsight.action}`);

  return lines.join("\n\n");
}

/** Fits a scope label into a sentence: "across the organisation" vs "in Support". */
export function scopeIn(label: string): string {
  return label.toLowerCase().startsWith("across")
    ? label.toLowerCase()
    : `in ${label}`;
}

/** Human-readable description of what the current filters select. */
export function describeScope(list: KpiInsight[], filters: Filters): string {
  if (filters.teamId !== "all" && list.length)
    return list[0].teamName;
  if (filters.departmentId !== "all" && list.length)
    return `${list[0].departmentName}`;
  if (filters.category !== "all") return `${filters.category} metrics`;
  if (filters.status !== "all") return "The filtered view";
  return "Across the organisation";
}
