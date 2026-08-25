import { describe, expect, it } from "vitest";
import { departments, kpis, members, teams } from "@/lib/data/seed";
import { answerQuestion, suggestQuestions } from "@/lib/agent/answer";
import { generateInsights, generateSummary, streakOf } from "@/lib/agent/insights";
import { DEFAULT_FILTERS, selectAllInsights, selectFiltered } from "@/lib/selectors";
import type { Filters, KpiInsight } from "@/lib/types";

const snapshot = {
  departments,
  teams,
  members,
  kpis,
  activity: [],
  readAt: "2026-08-25T00:00:00.000Z",
};
const all = selectAllInsights(snapshot, "weekly");
const filters = (patch: Partial<Filters> = {}): Filters => ({
  ...DEFAULT_FILTERS,
  ...patch,
});

const ask = (q: string, list: KpiInsight[] = all, f = filters()) =>
  answerQuestion(q, list, f);

describe("streakOf", () => {
  it("never reports a streak from too little history", () => {
    const short = { ...all[0], history: all[0].history.slice(0, 2) };
    expect(streakOf(short).length).toBe(0);
  });

  it("counts a monotonic decline", () => {
    const falling: KpiInsight = {
      ...all[0],
      direction: "up",
      history: [100, 90, 80, 70, 60].map((actual, i) => ({
        date: `2026-07-0${i + 1}`,
        actual,
        target: 100,
      })),
    };
    const streak = streakOf(falling);
    expect(streak.direction).toBe("down");
    expect(streak.length).toBe(4);
  });
});

describe("generateInsights", () => {
  const insights = generateInsights(all);

  it("produces findings ranked by severity", () => {
    const rank = { critical: 0, warning: 1, positive: 2, info: 3 } as const;
    for (let i = 1; i < insights.length; i += 1)
      expect(rank[insights[i - 1].severity]).toBeLessThanOrEqual(
        rank[insights[i].severity],
      );
  });

  it("never repeats a KPI across findings", () => {
    const singles = insights.filter((i) => i.kpiIds.length === 1);
    const ids = singles.map((i) => i.kpiIds[0]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("attaches an action to every critical finding", () => {
    for (const insight of insights.filter((i) => i.severity === "critical"))
      expect(insight.action).toBeTruthy();
  });

  it("cites only KPIs that exist in the set", () => {
    const known = new Set(all.map((k) => k.id));
    for (const insight of insights)
      for (const id of insight.kpiIds) expect(known.has(id)).toBe(true);
  });

  it("returns nothing for an empty view", () => {
    expect(generateInsights([])).toEqual([]);
  });

  it("says so explicitly when there is nothing to flag", () => {
    const healthy = all.filter((k) => k.status === "exceeding");
    const insights = generateInsights(healthy);
    expect(insights.some((i) => i.severity === "info")).toBe(true);
    expect(insights.some((i) => i.severity === "critical")).toBe(false);
  });

  it("handles a single-KPI view", () => {
    expect(() => generateInsights([all[0]])).not.toThrow();
  });

  it("quotes the owner note when one exists", () => {
    const withNote = all.find((k) => k.notes)!;
    const insights = generateInsights([withNote]);
    const text = insights.map((i) => i.detail).join(" ");
    if (withNote.status === "underperforming") expect(text).toContain(withNote.notes!);
  });
});

describe("generateSummary", () => {
  it("uses the supplied scope label", () => {
    const platform = all.filter((k) => k.teamName === "Platform");
    expect(generateSummary(platform, filters(), "Platform")).toContain("**Platform this week:**");
  });

  it("only lists genuinely flagged KPIs under 'needs attention'", () => {
    const platform = all.filter((k) => k.teamName === "Platform");
    const summary = generateSummary(platform, filters(), "Platform");
    const flagged = platform.filter(
      (k) => k.status === "at-risk" || k.status === "underperforming",
    );
    const healthy = platform.filter(
      (k) => k.status === "on-track" || k.status === "exceeding",
    );
    const section = summary.split("**Needs attention")[1]?.split("\n\n")[0] ?? "";
    for (const k of flagged) expect(section).toContain(k.name);
    for (const k of healthy) expect(section).not.toContain(k.name);
  });

  it("reflects the reporting window in its wording", () => {
    expect(generateSummary(all, filters({ timeframe: "monthly" }))).toContain("this month");
    expect(generateSummary(all, filters({ timeframe: "quarterly" }))).toContain("this quarter");
  });

  it("degrades gracefully on an empty view", () => {
    expect(generateSummary([], filters())).toContain("no KPIs");
  });
});

describe("intent detection", () => {
  const cases: Array<[string, string]> = [
    ["How did my team do this week?", "summary"],
    ["Give me a recap", "summary"],
    ["Which KPIs are missing target?", "risks"],
    ["anything I should worry about?", "risks"],
    ["what's behind?", "risks"],
    ["Show me the best performers", "top"],
    ["which metrics are exceeding?", "top"],
    ["What's improving and what's slipping?", "trend"],
    ["What is CSAT at?", "metric"],
    ["how is churn?", "metric"],
    ["Who owns escaped defects?", "owner"],
    ["How many KPIs are underperforming?", "count"],
    ["Compare Support and Onboarding", "compare"],
    ["Engineering vs Revenue", "compare"],
    ["How are the teams doing?", "team"],
    ["help", "help"],
  ];

  for (const [question, expected] of cases)
    it(`routes "${question}" to ${expected}`, () => {
      expect(ask(question).intent).toBe(expected);
    });
});

describe("answerQuestion", () => {
  it("always returns non-empty text", () => {
    for (const q of ["", "   ", "asdfgh", "?", "1", "🙂"])
      expect(ask(q).text.length).toBeGreaterThan(0);
  });

  it("cites only KPIs that exist", () => {
    const known = new Set(all.map((k) => k.id));
    for (const q of ["risks", "best", "trend", "who owns CSAT", "compare teams"])
      for (const id of ask(q).citations) expect(known.has(id)).toBe(true);
  });

  it("never invents a number: every figure appears in the data", () => {
    const answer = ask("What is CSAT at?");
    const csat = all.find((k) => k.name === "CSAT")!;
    expect(answer.text).toContain(csat.actual.toFixed(1));
    expect(answer.text).toContain(csat.target.toFixed(1));
  });

  it("scopes to the team named in the question, not the whole org", () => {
    const answer = ask("How is the Platform team doing?");
    expect(answer.text).toContain("**Platform this week:**");
    expect(answer.text).not.toContain("Across the organisation");
  });

  it("compares departments as well as teams", () => {
    const answer = ask("Engineering vs Revenue");
    expect(answer.text).toMatch(/Engineering/);
    expect(answer.text).toMatch(/Revenue/);
    expect(answer.text).toMatch(/ahead of/);
  });

  it("flags a reporting-window mismatch instead of answering silently", () => {
    const answer = ask("summarise the month", all, filters({ timeframe: "weekly" }));
    expect(answer.text).toContain("weekly window");
    expect(answer.text).toContain("monthly");
  });

  it("does not add a window note when the question matches the view", () => {
    const answer = ask("summarise the week", all, filters({ timeframe: "weekly" }));
    expect(answer.text).not.toContain("_Note:");
  });

  it("answers honestly when nothing is off target", () => {
    const healthy = all.filter((k) => k.status === "exceeding");
    expect(ask("which KPIs are missing target?", healthy).text).toContain(
      "below target",
    );
  });

  /* --- the empty-view cases: every intent must survive an empty KPI set --- */
  const emptyQuestions = [
    "How did we do?",
    "Which KPIs are missing target?",
    "best performers",
    "what's improving?",
    "how are the teams doing?",
    "who owns what?",
    "how many KPIs?",
    "compare teams",
    "What is CSAT at?",
    "help",
  ];

  for (const q of emptyQuestions)
    it(`survives "${q}" with no KPIs in view`, () => {
      expect(() => ask(q, [])).not.toThrow();
      expect(ask(q, []).text.length).toBeGreaterThan(0);
    });

  it("survives a single-KPI view for every intent", () => {
    for (const q of emptyQuestions)
      expect(() => ask(q, [all[0]])).not.toThrow();
  });

  it("respects a filtered view rather than reaching past it", () => {
    const support = selectFiltered(all, filters({ teamId: "team-support" }));
    const answer = ask("Which KPIs are missing target?", support, filters({ teamId: "team-support" }));
    for (const id of answer.citations)
      expect(support.some((k) => k.id === id)).toBe(true);
  });

  it("produces grounding text for the model on every answer", () => {
    for (const q of ["risks", "summary", "who owns CSAT"])
      expect(ask(q).grounding.length).toBeGreaterThan(20);
  });
});

describe("suggestQuestions", () => {
  it("returns a usable set for a populated view", () => {
    const suggestions = suggestQuestions(all);
    expect(suggestions.length).toBeGreaterThan(2);
    expect(new Set(suggestions).size).toBe(suggestions.length);
  });

  it("does not throw on an empty view", () => {
    expect(() => suggestQuestions([])).not.toThrow();
  });
});
