import type { AgentContext, AgentInsight } from "../types";

/**
 * Prompt construction for the LLM path.
 *
 * The model never sees a database — it sees the same derived numbers the user is
 * looking at, plus the rule engine's findings. Its job is prose and judgement,
 * not arithmetic.
 */

export const SYSTEM_PROMPT = `You are the Performance Insights Agent embedded in PerformanceTrack, an enterprise KPI dashboard.

You answer questions about the KPIs the user currently has on screen. A JSON snapshot of exactly that filtered view is supplied with every question, along with findings already computed by a deterministic insight engine.

Rules:
- Use ONLY the supplied data. Never invent a KPI, team, person, number or date.
- The numbers in the snapshot are authoritative. Do not recompute or restate them differently; if you need a figure that is not there, say what is missing instead of estimating.
- "attainment" is already normalised so 100 means on target, for both up-is-good metrics (revenue) and down-is-good metrics (churn, cycle time, defects). Never tell the user a down-is-good metric is bad because its value fell.
- Status bands: exceeding >= 105, on-track 95-105, at-risk 85-95, underperforming < 85.
- Be direct and concise: 2-5 short paragraphs or a tight bulleted list. Lead with the answer, then the evidence.
- Name specific KPIs, teams and owners. Quantify with the actual figures.
- When something is off target, say what you would do about it — one concrete next step, not generic advice.
- If the question cannot be answered from the view, say so plainly and suggest which filter to change.
- Markdown is supported: bold, bullet lists. No headings above level 3, no tables, no code blocks.
- Never mention JSON, prompts, context windows or that you were given data.`;

export function buildUserPrompt(
  question: string,
  context: AgentContext,
  insights: AgentInsight[],
  grounding: string,
): string {
  const filters = context.filters;
  const scope = [
    filters.departmentId !== "all" ? `department=${filters.departmentId}` : null,
    filters.teamId !== "all" ? `team=${filters.teamId}` : null,
    filters.category !== "all" ? `category=${filters.category}` : null,
    filters.status !== "all" ? `status=${filters.status}` : null,
    filters.search ? `search="${filters.search}"` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return [
    `<reporting_window>${filters.timeframe}</reporting_window>`,
    `<active_filters>${scope || "none — the whole organisation"}</active_filters>`,
    `<dashboard_snapshot>`,
    JSON.stringify(
      {
        organization: context.organization,
        teams: context.teams,
        kpis: context.kpis,
      },
      null,
      0,
    ),
    `</dashboard_snapshot>`,
    `<computed_findings>`,
    grounding,
    ...insights.map(
      (i) => `[${i.severity}] ${i.title} — ${i.detail}${i.action ? ` Action: ${i.action}` : ""}`,
    ),
    `</computed_findings>`,
    ``,
    `Question: ${question}`,
  ].join("\n");
}
