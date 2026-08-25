import { describe, expect, it } from "vitest";
import { departments, kpis, members, teams } from "@/lib/data/seed";
import {
  DEFAULT_FILTERS,
  buildAgentContext,
  filtersFromQuery,
  filtersToQuery,
  selectAllInsights,
  selectCategoryRollups,
  selectFiltered,
  selectSummary,
  selectTeamRollups,
  selectTrendSeries,
  toCsv,
} from "@/lib/selectors";
import type { Filters } from "@/lib/types";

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

describe("selectFiltered", () => {
  it("returns everything with default filters", () => {
    expect(selectFiltered(all, filters())).toHaveLength(all.length);
  });

  it("narrows by department and team", () => {
    const byDept = selectFiltered(all, filters({ departmentId: "dep-eng" }));
    expect(byDept.length).toBeGreaterThan(0);
    expect(byDept.every((k) => k.departmentId === "dep-eng")).toBe(true);

    const byTeam = selectFiltered(all, filters({ teamId: "team-support" }));
    expect(byTeam.every((k) => k.teamId === "team-support")).toBe(true);
  });

  it("searches across name, team, owner and notes", () => {
    expect(selectFiltered(all, filters({ search: "csat" }))).toHaveLength(1);
    expect(
      selectFiltered(all, filters({ search: "Bola" })).every(
        (k) => k.ownerName === "Bola Adeyemi",
      ),
    ).toBe(true);
    expect(
      selectFiltered(all, filters({ search: "regression suite" })).length,
    ).toBeGreaterThan(0);
  });

  it("is case and whitespace insensitive", () => {
    expect(selectFiltered(all, filters({ search: "  CSAT " }))).toHaveLength(1);
  });

  it("returns an empty array rather than throwing on no matches", () => {
    expect(selectFiltered(all, filters({ search: "zzzz-no-such-kpi" }))).toEqual([]);
  });

  it("combines filters conjunctively", () => {
    const combined = selectFiltered(
      all,
      filters({ departmentId: "dep-eng", status: "underperforming" }),
    );
    expect(
      combined.every(
        (k) => k.departmentId === "dep-eng" && k.status === "underperforming",
      ),
    ).toBe(true);
  });
});

describe("selectSummary", () => {
  it("is internally consistent", () => {
    const s = selectSummary(all);
    expect(s.count).toBe(all.length);
    expect(s.onTarget + s.atRisk).toBe(s.count);
    expect(
      Object.values(s.statusCounts).reduce((a, b) => a + b, 0),
    ).toBe(s.count);
  });

  it("handles an empty set without NaN", () => {
    const s = selectSummary([]);
    expect(s.count).toBe(0);
    expect(s.health).toBe(0);
    expect(s.avgDeltaPct).toBe(0);
    expect(s.worst).toEqual([]);
    expect(s.best).toEqual([]);
  });

  it("orders worst ascending and best descending by attainment", () => {
    const s = selectSummary(all);
    expect(s.worst[0].attainment).toBeLessThanOrEqual(s.worst[1].attainment);
    expect(s.best[0].attainment).toBeGreaterThanOrEqual(s.best[1].attainment);
  });
});

describe("rollups", () => {
  it("cover every KPI exactly once", () => {
    const teamTotal = selectTeamRollups(all).reduce((sum, r) => sum + r.count, 0);
    const catTotal = selectCategoryRollups(all).reduce((sum, r) => sum + r.count, 0);
    expect(teamTotal).toBe(all.length);
    expect(catTotal).toBe(all.length);
  });

  it("sort strongest first", () => {
    const rollups = selectTeamRollups(all);
    for (let i = 1; i < rollups.length; i += 1)
      expect(rollups[i - 1].score).toBeGreaterThanOrEqual(rollups[i].score);
  });

  it("returns an empty array for an empty set", () => {
    expect(selectTeamRollups([])).toEqual([]);
  });
});

describe("selectTrendSeries", () => {
  it("returns one point per shared observation", () => {
    const series = selectTrendSeries(all, 12);
    expect(series).toHaveLength(12);
    expect(series.every((p) => Number.isFinite(p.blended))).toBe(true);
    expect(series.every((p) => p.best >= p.worst)).toBe(true);
  });

  it("respects the requested window", () => {
    expect(selectTrendSeries(all, 4)).toHaveLength(4);
  });

  it("is empty for an empty set", () => {
    expect(selectTrendSeries([], 12)).toEqual([]);
  });

  it("works with a single KPI", () => {
    const series = selectTrendSeries([all[0]], 12);
    expect(series).toHaveLength(12);
    expect(series[0].best).toBe(series[0].worst);
  });
});

describe("filter URL round-trip", () => {
  it("survives a round-trip", () => {
    const original = filters({
      departmentId: "dep-eng",
      teamId: "team-platform",
      category: "Quality",
      status: "at-risk",
      timeframe: "monthly",
      search: "defects",
    });
    const restored = filtersFromQuery(filtersToQuery(original));
    expect(restored).toEqual(original);
  });

  it("omits defaults from the query string", () => {
    expect(filtersToQuery(filters())).toBe("");
  });

  it("falls back to defaults on a malformed query", () => {
    const restored = filtersFromQuery("timeframe=fortnightly&status=banana&dept=");
    expect(restored.timeframe).toBe("weekly");
    expect(restored.status).toBe("all");
  });

  it("does not throw on junk input", () => {
    expect(() => filtersFromQuery("%%%&&&==")).not.toThrow();
  });
});

describe("toCsv", () => {
  const csv = toCsv(all);
  const lines = csv.split("\n");

  it("emits a header plus one row per KPI", () => {
    expect(lines).toHaveLength(all.length + 1);
  });

  it("keeps the column count stable across every row", () => {
    const count = (line: string) => line.match(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/g)?.length ?? 0;
    const header = count(lines[0]);
    for (const line of lines.slice(1)) expect(count(line)).toBe(header);
  });

  it("escapes commas and quotes", () => {
    const tricky = toCsv([
      { ...all[0], name: 'Revenue, "net"' },
    ] as typeof all);
    expect(tricky.split("\n")[1].startsWith('"Revenue, ""net"""')).toBe(true);
  });

  it("handles an empty selection", () => {
    expect(toCsv([]).split("\n")).toHaveLength(1);
  });
});

describe("buildAgentContext", () => {
  const context = buildAgentContext(all, filters());

  it("carries only the KPIs in view", () => {
    expect(context.kpis).toHaveLength(all.length);
    expect(context.organization.kpiCount).toBe(all.length);
  });

  it("never leaks raw history into the prompt payload", () => {
    for (const kpi of context.kpis)
      expect(Object.keys(kpi)).not.toContain("history");
  });

  it("keeps the derived numbers identical to the dashboard", () => {
    const summary = selectSummary(all);
    expect(context.organization.healthScore).toBe(summary.health);
    expect(context.organization.statusCounts).toEqual(summary.statusCounts);
    for (const kpi of context.kpis) {
      const source = all.find((k) => k.id === kpi.id)!;
      expect(kpi.attainment).toBe(source.attainment);
      expect(kpi.status).toBe(source.status);
    }
  });

  it("stays small enough to prompt with", () => {
    expect(JSON.stringify(context).length).toBeLessThan(30_000);
  });
});
