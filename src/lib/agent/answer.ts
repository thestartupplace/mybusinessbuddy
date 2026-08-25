import { formatValue } from "../format";
import {
  selectDepartmentRollups,
  selectSummary,
  selectTeamRollups,
} from "../selectors";
import type { Filters, KpiInsight, PerformanceStatus } from "../types";
import {
  describeScope,
  generateInsights,
  generateSummary,
  scopeIn,
  streakOf,
} from "./insights";

/**
 * Rule-based natural-language answering.
 *
 * Intent is scored from keyword groups, entities are resolved against the KPI
 * set actually in view, and every answer is assembled from real numbers with the
 * KPI ids it used. No model required — this is what answers when there is no
 * API key, and what grounds the model when there is one.
 */

export type Intent =
  | "summary"
  | "risks"
  | "top"
  | "trend"
  | "metric"
  | "team"
  | "owner"
  | "count"
  | "compare"
  | "help";

export interface RuleAnswer {
  text: string;
  citations: string[];
  intent: Intent;
  /** Facts handed to the LLM so its prose stays anchored to these numbers. */
  grounding: string;
}

const STOP = new Set([
  "the", "a", "an", "is", "are", "was", "were", "of", "in", "on", "for", "to",
  "how", "what", "which", "who", "did", "do", "does", "my", "our", "we", "this",
  "that", "and", "or", "me", "show", "tell", "give", "any", "there", "it", "at",
  "be", "been", "with", "from", "by", "about", "please", "can", "you",
]);

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s%-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const tokens = (s: string) => norm(s).split(" ").filter((t) => t && !STOP.has(t));

const KEYWORDS: Record<Intent, string[]> = {
  summary: ["summary", "summarise", "summarize", "recap", "overview", "how", "doing", "went", "perform", "performance", "week", "month", "quarter", "report"],
  risks: ["risk", "at-risk", "behind", "missing", "miss", "below", "under", "underperform", "underperforming", "failing", "problem", "problems", "worry", "concern", "flag", "flagged", "attention", "worst", "bad", "off-track", "trouble"],
  top: ["best", "top", "strongest", "exceeding", "winning", "ahead", "outperform", "great", "well", "highest"],
  trend: ["trend", "trending", "improving", "declining", "moving", "movers", "momentum", "better", "worse", "direction", "change", "changed", "slipping", "recovering"],
  metric: ["kpi", "metric"],
  team: ["team", "teams", "squad", "department", "departments", "org"],
  owner: ["who", "owner", "owns", "responsible", "accountable", "lead"],
  count: ["many", "count", "number", "total"],
  compare: ["compare", "versus", "vs", "against", "difference", "better than"],
  help: ["help", "what can you", "capabilities", "examples"],
};

const STATUS_WORDS: Array<[PerformanceStatus, string[]]> = [
  ["underperforming", ["underperforming", "underperform", "failing", "critical"]],
  ["at-risk", ["at risk", "at-risk", "risky", "slipping"]],
  ["on-track", ["on track", "on-track", "healthy"]],
  ["exceeding", ["exceeding", "above target", "over target", "beating"]],
];

interface Entities {
  kpis: KpiInsight[];
  teamName?: string;
  departmentName?: string;
  category?: string;
  ownerName?: string;
  status?: PerformanceStatus;
}

function resolveEntities(question: string, list: KpiInsight[]): Entities {
  const q = norm(question);
  const qTokens = new Set(tokens(question));
  const entities: Entities = { kpis: [] };

  // KPI name match: exact substring first, then token overlap.
  const scored = list
    .map((k) => {
      const name = norm(k.name);
      if (q.includes(name)) return { k, score: 100 + name.length };
      const kTokens = tokens(k.name);
      const overlap = kTokens.filter((t) => qTokens.has(t)).length;
      return { k, score: overlap >= Math.max(1, kTokens.length - 1) ? overlap * 10 : 0 };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  entities.kpis = scored.slice(0, 3).map((x) => x.k);

  for (const k of list) {
    if (!entities.teamName && q.includes(norm(k.teamName))) entities.teamName = k.teamName;
    if (!entities.departmentName && q.includes(norm(k.departmentName)))
      entities.departmentName = k.departmentName;
    if (!entities.category && q.includes(norm(k.category))) entities.category = k.category;
    if (!entities.ownerName) {
      const first = norm(k.ownerName).split(" ")[0];
      if (first.length > 2 && q.includes(first)) entities.ownerName = k.ownerName;
    }
  }

  for (const [status, words] of STATUS_WORDS) {
    if (words.some((w) => q.includes(w))) {
      entities.status = status;
      break;
    }
  }

  return entities;
}

function detectIntent(question: string, entities: Entities): Intent {
  const q = norm(question);
  const qTokens = tokens(question);
  const scores = new Map<Intent, number>();

  for (const [intent, words] of Object.entries(KEYWORDS) as Array<[Intent, string[]]>) {
    let score = 0;
    for (const word of words) {
      if (word.includes(" ")) {
        if (q.includes(word)) score += 3;
      } else if (qTokens.includes(word)) {
        score += 2;
      }
    }
    if (score) scores.set(intent, score);
  }

  // Entity presence steers ambiguous phrasing.
  if (entities.kpis.length) scores.set("metric", (scores.get("metric") ?? 0) + 6);
  if (entities.teamName || entities.departmentName)
    scores.set("team", (scores.get("team") ?? 0) + 4);
  if (entities.ownerName) scores.set("owner", (scores.get("owner") ?? 0) + 4);
  // A healthy status word ("exceeding", "on track") is a request for winners,
  // not for problems — steer it to `top` rather than `risks`.
  if (entities.status)
    scores.set(
      entities.status === "exceeding" || entities.status === "on-track"
        ? "top"
        : "risks",
      (scores.get(
        entities.status === "exceeding" || entities.status === "on-track"
          ? "top"
          : "risks",
      ) ?? 0) + 4,
    );
  // Plural "teams"/"departments" with no named entity asks for the scorecards.
  if (
    /\bteams\b|\bdepartments\b|\bscorecards?\b/.test(q) &&
    !entities.teamName &&
    !entities.departmentName
  )
    scores.set("team", (scores.get("team") ?? 0) + 5);
  if (/^who\b/.test(q)) scores.set("owner", (scores.get("owner") ?? 0) + 5);
  if (/^how many\b/.test(q)) scores.set("count", (scores.get("count") ?? 0) + 6);
  // An explicit comparison beats the team/metric entity boosts above.
  if (/\bcompare\b|\bvs\b|\bversus\b|\bagainst\b|\bbetter than\b/.test(q))
    scores.set("compare", (scores.get("compare") ?? 0) + 12);

  // A named metric plus a "how is it doing" phrasing is a metric lookup, not a summary.
  if (entities.kpis.length && scores.has("summary"))
    scores.set("summary", (scores.get("summary") ?? 0) - 4);

  if (scores.size === 0) return q.length < 4 ? "help" : "summary";
  return [...scores.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/** Narrow the KPI set to whatever the question actually asked about. */
function scopeFor(entities: Entities, list: KpiInsight[]): KpiInsight[] {
  let scoped = list;
  if (entities.teamName) scoped = scoped.filter((k) => k.teamName === entities.teamName);
  else if (entities.departmentName)
    scoped = scoped.filter((k) => k.departmentName === entities.departmentName);
  if (entities.category) scoped = scoped.filter((k) => k.category === entities.category);
  if (entities.ownerName) scoped = scoped.filter((k) => k.ownerName === entities.ownerName);
  if (entities.status) scoped = scoped.filter((k) => k.status === entities.status);
  return scoped.length ? scoped : list;
}

const pct = (n: number) => `${n.toFixed(1)}%`;
const round = (n: number) => Math.round(n);

function describeKpi(k: KpiInsight): string {
  const move =
    k.trend === "flat"
      ? "flat on the previous period"
      : `${k.trend === "improving" ? "up" : "down"} ${pct(Math.abs(k.deltaPct))} on the previous period`;
  return `**${k.name}** is at **${formatValue(k.actual, k.unit)}** against a target of ${formatValue(
    k.target,
    k.unit,
  )} — ${round(k.attainment)}% of target, ${statusPhrase(k.status)}, ${move}. ${k.teamName} owns it (${k.ownerName}).`;
}

function statusPhrase(status: PerformanceStatus): string {
  return {
    exceeding: "**exceeding**",
    "on-track": "**on track**",
    "at-risk": "**at risk**",
    underperforming: "**underperforming**",
  }[status];
}

const bullet = (k: KpiInsight) =>
  `- **${k.name}** — ${round(k.attainment)}% of target (${formatValue(k.actual, k.unit)} of ${formatValue(k.target, k.unit)}), ${k.teamName}`;

export function answerQuestion(
  question: string,
  list: KpiInsight[],
  filters: Filters,
): RuleAnswer {
  const entities = resolveEntities(question, list);
  const intent = detectIntent(question, entities);
  const scoped = scopeFor(entities, list);
  const s = selectSummary(scoped);
  const scopeLabel =
    entities.teamName ??
    entities.departmentName ??
    (entities.category ? `${entities.category} metrics` : undefined) ??
    (entities.ownerName ? `${entities.ownerName}'s metrics` : undefined) ??
    describeScope(scoped, filters);

  const grounding = [
    `Scope: ${scopeLabel} (${scoped.length} KPIs, window: ${filters.timeframe}).`,
    `Weighted attainment ${pct(s.health)}; ${s.onTarget} at or above target, ${s.atRisk} needing attention; ${s.improving} improving, ${s.declining} declining.`,
    scoped.length
      ? `Lowest: ${s.worst
          .slice(0, 3)
          .map((k) => `${k.name} ${round(k.attainment)}% (${k.teamName})`)
          .join("; ")}.`
      : "",
    scoped.length
      ? `Highest: ${s.best
          .map((k) => `${k.name} ${round(k.attainment)}%`)
          .join("; ")}.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const cite = (ks: KpiInsight[]) => ks.map((k) => k.id);

  // If the question names a period the dashboard is not set to, say so rather
  // than silently answering for a different window.
  const askedWindow = /\bquarter/.test(norm(question))
    ? "quarterly"
    : /\bmonth/.test(norm(question))
      ? "monthly"
      : /\bweek/.test(norm(question))
        ? "weekly"
        : null;
  const windowNote =
    askedWindow && askedWindow !== filters.timeframe
      ? `\n\n_Note: the dashboard is on the ${filters.timeframe} window, so these are ${filters.timeframe} figures. Switch the reporting window to ${askedWindow} for a ${askedWindow.replace("ly", "")}-over-${askedWindow.replace("ly", "")} comparison._`
      : "";

  switch (intent) {
    case "metric": {
      if (!entities.kpis.length) break;
      const primary = entities.kpis[0];
      const streak = streakOf(primary);
      const extra =
        streak.length >= 3
          ? ` It has been ${streak.direction === "down" ? "falling" : "rising"} for ${streak.length} periods running.`
          : "";
      const note = primary.notes ? `\n\nOwner note: “${primary.notes}”` : "";
      const others =
        entities.kpis.length > 1
          ? `\n\nAlso matching your question:\n${entities.kpis
              .slice(1)
              .map(bullet)
              .join("\n")}`
          : "";
      return {
        text: `${describeKpi(primary)}${extra}${note}${others}`,
        citations: cite(entities.kpis),
        intent,
        grounding,
      };
    }

    case "risks": {
      const flagged = scoped
        .filter((k) => k.status === "at-risk" || k.status === "underperforming")
        .sort((a, b) => a.attainment - b.attainment);
      if (!flagged.length)
        return {
          text: `Nothing ${scopeIn(scopeLabel)} is below target right now — all ${scoped.length} KPIs are at 85% of target or better, with weighted attainment of ${pct(s.health)}.`,
          citations: [],
          intent,
          grounding,
        };
      const worstOwner = flagged[0];
      return {
        text: `**${flagged.length} KPI${flagged.length === 1 ? " is" : "s are"} missing target** ${scopeIn(
          scopeLabel,
        )}:\n\n${flagged
          .slice(0, 6)
          .map(bullet)
          .join("\n")}${flagged.length > 6 ? `\n\n…and ${flagged.length - 6} more.` : ""}\n\nThe most urgent is **${worstOwner.name}** at ${round(
          worstOwner.attainment,
        )}% — ${worstOwner.ownerName} owns it${worstOwner.weight >= 4 ? ", and it carries a weight of " + worstOwner.weight + "/5" : ""}.`,
        citations: cite(flagged.slice(0, 6)),
        intent,
        grounding,
      };
    }

    case "top": {
      const best = [...scoped].sort((a, b) => b.attainment - a.attainment).slice(0, 5);
      return {
        text: `**Strongest metrics** ${scopeIn(scopeLabel)}:\n\n${best
          .map(bullet)
          .join("\n")}\n\n${s.statusCounts.exceeding} of ${scoped.length} are above target.`,
        citations: cite(best),
        intent,
        grounding,
      };
    }

    case "trend": {
      const up = [...scoped]
        .filter((k) => k.trend === "improving")
        .sort((a, b) => b.deltaPct - a.deltaPct)
        .slice(0, 3);
      const down = [...scoped]
        .filter((k) => k.trend === "declining")
        .sort((a, b) => a.deltaPct - b.deltaPct)
        .slice(0, 3);
      const sections: string[] = [];
      if (up.length)
        sections.push(
          `**Improving (${s.improving})**\n${up
            .map((k) => `- **${k.name}** — up ${pct(Math.abs(k.deltaPct))}, now ${round(k.attainment)}% of target`)
            .join("\n")}`,
        );
      if (down.length)
        sections.push(
          `**Declining (${s.declining})**\n${down
            .map((k) => `- **${k.name}** — down ${pct(Math.abs(k.deltaPct))}, now ${round(k.attainment)}% of target`)
            .join("\n")}`,
        );
      if (!sections.length)
        sections.push("Every metric in this view is flat against the previous period.");
      return {
        text: sections.join("\n\n"),
        citations: cite([...up, ...down]),
        intent,
        grounding,
      };
    }

    case "team": {
      const rollups = selectTeamRollups(scoped);
      // No teams in view at all — nothing to roll up.
      if (rollups.length === 0) break;

      if (entities.teamName || entities.departmentName || rollups.length === 1) {
        const label =
          entities.teamName ?? entities.departmentName ?? rollups[0].name;
        return {
          text: generateSummary(scoped, filters, label) + windowNote,
          citations: cite(scoped.slice(0, 8)),
          intent,
          grounding,
        };
      }

      const ranking = `\n\n${rollups[rollups.length - 1].name} is furthest behind; ${rollups[0].name} is furthest ahead.`;
      return {
        text: `**Team scorecards** (weighted attainment):\n\n${rollups
          .map(
            (t) =>
              `- **${t.name}** — ${pct(t.score)} across ${t.count} KPI${t.count === 1 ? "" : "s"}${
                t.atRisk ? `, ${t.atRisk} needing attention` : ""
              }`,
          )
          .join("\n")}${ranking}`,
        citations: cite(scoped.slice(0, 8)),
        intent,
        grounding,
      };
    }

    case "owner": {
      if (entities.kpis.length) {
        const k = entities.kpis[0];
        return {
          text: `**${k.ownerName}** owns **${k.name}** (${k.teamName}, ${k.departmentName}). It is currently at ${round(
            k.attainment,
          )}% of target and ${statusPhrase(k.status)}.`,
          citations: [k.id],
          intent,
          grounding,
        };
      }
      if (entities.ownerName) {
        const owned = scoped.filter((k) => k.ownerName === entities.ownerName);
        return {
          text: `**${entities.ownerName}** owns ${owned.length} KPI${owned.length === 1 ? "" : "s"} in this view:\n\n${owned
            .map(bullet)
            .join("\n")}`,
          citations: cite(owned),
          intent,
          grounding,
        };
      }
      const owners = new Map<string, number>();
      scoped.forEach((k) => owners.set(k.ownerName, (owners.get(k.ownerName) ?? 0) + 1));
      if (owners.size === 0) break;
      return {
        text: `Ownership in this view:\n\n${[...owners.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([name, n]) => `- **${name}** — ${n} KPI${n === 1 ? "" : "s"}`)
          .join("\n")}\n\nName a metric and I will tell you who owns it.`,
        citations: [],
        intent,
        grounding,
      };
    }

    case "count": {
      const label = entities.status
        ? `${entities.status.replace("-", " ")} KPIs`
        : "KPIs";
      return {
        text: entities.status
          ? `There ${scoped.length === 1 ? "is" : "are"} **${scoped.length} ${label}** ${scopeIn(
              scopeLabel,
            )}${scoped.length ? `: ${scoped
              .slice()
              .sort((a, b) => a.attainment - b.attainment)
              .slice(0, 5)
              .map((k) => `${k.name} (${round(k.attainment)}%)`)
              .join(", ")}` : ""}.`
          : `There ${scoped.length === 1 ? "is" : "are"} **${scoped.length} ${label}** ${scopeIn(
              scopeLabel,
            )}: ${s.statusCounts.exceeding} exceeding, ${s.statusCounts["on-track"]} on track, ${s.statusCounts["at-risk"]} at risk, ${s.statusCounts.underperforming} underperforming.`,
        citations: [],
        intent,
        grounding,
      };
    }

    case "compare": {
      // The two things being compared may be teams or departments — look in both.
      const teamRollups = selectTeamRollups(list);
      const deptRollups = selectDepartmentRollups(list);
      const q = norm(question);
      const namedTeams = teamRollups.filter((t) => q.includes(norm(t.name)));
      const namedDepts = deptRollups.filter((d) => q.includes(norm(d.name)));

      const named =
        namedDepts.length >= 2
          ? namedDepts
          : namedTeams.length >= 2
            ? namedTeams
            : [...namedDepts, ...namedTeams];

      const pair = named.length >= 2 ? named.slice(0, 2) : teamRollups.slice(0, 2);
      if (pair.length < 2) break;
      const [a, b] = pair;
      const memberOf = (k: KpiInsight, name: string) =>
        k.teamName === name || k.departmentName === name;
      const gap = Math.abs(a.score - b.score);
      const ahead = a.score >= b.score ? a : b;
      const behind = a.score >= b.score ? b : a;
      return {
        text: `**${ahead.name}** is ahead of **${behind.name}** by ${pct(gap)} of weighted attainment (${pct(
          ahead.score,
        )} vs ${pct(behind.score)}).\n\n- ${ahead.name}: ${ahead.count} KPIs, ${ahead.atRisk} needing attention\n- ${behind.name}: ${behind.count} KPIs, ${behind.atRisk} needing attention`,
        citations: cite(
          list.filter((k) => memberOf(k, a.name) || memberOf(k, b.name)).slice(0, 8),
        ),
        intent,
        grounding,
      };
    }

    case "help":
      return {
        text: `I read the dashboard as you have it filtered right now. Things I can answer:\n\n- “How did the Platform team do this week?”\n- “Which KPIs are missing target?”\n- “What's improving and what's slipping?”\n- “What is CSAT at?”\n- “Who owns escaped defects?”\n- “Compare Support and Onboarding”\n\nChange a filter and ask again — the answer follows the view.`,
        citations: [],
        intent,
        grounding,
      };

    default:
      break;
  }

  if (scoped.length === 0)
    return {
      text: "There are no KPIs in the current view, so there is nothing to report. Clear a filter and ask again.",
      citations: [],
      intent: "summary",
      grounding,
    };

  return {
    text: generateSummary(scoped, filters, scopeLabel) + windowNote,
    citations: cite(scoped.slice(0, 8)),
    intent: "summary",
    grounding,
  };
}

/** Question suggestions that make sense for the current view. */
export function suggestQuestions(list: KpiInsight[]): string[] {
  const suggestions = ["How did we do this period?", "Which KPIs are missing target?"];
  const flagged = list
    .filter((k) => k.status === "underperforming")
    .sort((a, b) => b.weight - a.weight);
  if (flagged.length) suggestions.push(`Why is ${flagged[0].name} behind?`);
  const rollups = selectTeamRollups(list);
  if (rollups.length > 1)
    suggestions.push(`How is ${rollups[rollups.length - 1].name} doing?`);
  suggestions.push("What's improving and what's slipping?");
  return suggestions.slice(0, 5);
}

export { generateInsights, generateSummary };
