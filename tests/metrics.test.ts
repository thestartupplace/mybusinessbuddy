import { describe, expect, it } from "vitest";
import {
  attainmentOf,
  baselineSteps,
  baselineValue,
  enrich,
  healthScore,
  statusCounts,
  statusOf,
  trendOf,
} from "@/lib/metrics";
import { departments, kpis, members, teams } from "@/lib/data/seed";
import type { Kpi } from "@/lib/types";

const makeKpi = (overrides: Partial<Kpi> = {}): Kpi => ({
  id: "k1",
  name: "Test KPI",
  description: "",
  category: "Delivery",
  departmentId: "dep-eng",
  teamId: "team-platform",
  ownerId: "usr-emeka",
  unit: "number",
  direction: "up",
  timeframe: "weekly",
  weight: 3,
  target: 100,
  actual: 100,
  previous: 100,
  history: Array.from({ length: 12 }, (_, i) => ({
    date: `2026-06-${String(i + 1).padStart(2, "0")}`,
    actual: 90 + i,
    target: 100,
  })),
  updatedAt: "2026-08-21T00:00:00.000Z",
  ...overrides,
});

describe("attainmentOf", () => {
  it("is actual/target when up is good", () => {
    expect(attainmentOf({ actual: 90, target: 100, direction: "up" })).toBe(90);
    expect(attainmentOf({ actual: 120, target: 100, direction: "up" })).toBe(120);
  });

  it("inverts for down-is-good metrics so 100 always means on target", () => {
    // Churn of 1.5% against a 1.5% target is exactly on target.
    expect(attainmentOf({ actual: 1.5, target: 1.5, direction: "down" })).toBe(100);
    // Lower churn than target is *better*, so attainment must exceed 100.
    expect(attainmentOf({ actual: 1.0, target: 1.5, direction: "down" })).toBe(150);
    // Higher churn is worse.
    expect(attainmentOf({ actual: 3.0, target: 1.5, direction: "down" })).toBe(50);
  });

  it("never returns NaN or Infinity", () => {
    expect(attainmentOf({ actual: 0, target: 0, direction: "up" })).toBe(100);
    expect(attainmentOf({ actual: 5, target: 0, direction: "up" })).toBe(0);
    expect(attainmentOf({ actual: 0, target: 10, direction: "down" })).toBe(0);
    expect(attainmentOf({ actual: -5, target: 10, direction: "up" })).toBe(0);
  });
});

describe("statusOf", () => {
  it("maps the documented bands", () => {
    expect(statusOf(120)).toBe("exceeding");
    expect(statusOf(105)).toBe("exceeding");
    expect(statusOf(104.9)).toBe("on-track");
    expect(statusOf(95)).toBe("on-track");
    expect(statusOf(94.9)).toBe("at-risk");
    expect(statusOf(85)).toBe("at-risk");
    expect(statusOf(84.9)).toBe("underperforming");
    expect(statusOf(0)).toBe("underperforming");
  });
});

describe("trendOf", () => {
  it("orients the change so positive is always good", () => {
    // Up-is-good: rising is improving.
    expect(trendOf({ actual: 110, previous: 100, direction: "up" }).trend).toBe("improving");
    // Down-is-good: rising is declining.
    expect(trendOf({ actual: 110, previous: 100, direction: "down" }).trend).toBe("declining");
    expect(trendOf({ actual: 90, previous: 100, direction: "down" }).trend).toBe("improving");
  });

  it("treats sub-1% movement as flat", () => {
    expect(trendOf({ actual: 100.5, previous: 100, direction: "up" }).trend).toBe("flat");
  });

  it("does not divide by zero", () => {
    const t = trendOf({ actual: 5, previous: 0, direction: "up" });
    expect(Number.isFinite(t.deltaPct)).toBe(true);
  });
});

describe("baselineSteps", () => {
  it("aligns each cadence to the selected reporting window", () => {
    expect(baselineSteps("weekly", "weekly")).toBe(1);
    expect(baselineSteps("weekly", "monthly")).toBe(4);
    expect(baselineSteps("weekly", "quarterly")).toBe(12);
    expect(baselineSteps("monthly", "monthly")).toBe(1);
    expect(baselineSteps("monthly", "quarterly")).toBe(3);
    expect(baselineSteps("quarterly", "quarterly")).toBe(1);
  });

  it("never steps back less than one observation", () => {
    expect(baselineSteps("quarterly", "weekly")).toBe(1);
    expect(baselineSteps("monthly", "weekly")).toBe(1);
  });
});

describe("baselineValue", () => {
  it("reads further back on a wider window", () => {
    const kpi = makeKpi();
    expect(baselineValue(kpi, "weekly")).toBe(100); // index 10 → 90 + 10
    expect(baselineValue(kpi, "monthly")).toBe(97); // index 7
  });

  it("clamps to the oldest observation instead of returning undefined", () => {
    const kpi = makeKpi({
      history: [
        { date: "2026-08-14", actual: 1, target: 100 },
        { date: "2026-08-21", actual: 2, target: 100 },
      ],
    });
    expect(baselineValue(kpi, "quarterly")).toBe(1);
  });
});

describe("healthScore", () => {
  it("weights by importance", () => {
    const score = healthScore([
      { attainment: 100, weight: 4 },
      { attainment: 50, weight: 1 },
    ]);
    expect(score).toBe(90);
  });

  it("caps a runaway metric at 110 so it cannot mask failures", () => {
    const capped = healthScore([
      { attainment: 400, weight: 1 },
      { attainment: 50, weight: 1 },
    ]);
    expect(capped).toBe(80);
  });

  it("returns 0 for an empty set rather than NaN", () => {
    expect(healthScore([])).toBe(0);
  });
});

describe("statusCounts", () => {
  it("always returns every band, including zeroes", () => {
    expect(statusCounts([])).toEqual({
      exceeding: 0,
      "on-track": 0,
      "at-risk": 0,
      underperforming: 0,
    });
  });
});

describe("enrich", () => {
  const lookups = { departments, teams, members };

  it("resolves names and derives status", () => {
    const enriched = enrich(kpis[0], lookups, "weekly");
    expect(enriched.teamName).not.toBe("—");
    expect(enriched.ownerName).not.toBe("—");
    expect(enriched.attainment).toBeGreaterThan(0);
    expect(["exceeding", "on-track", "at-risk", "underperforming"]).toContain(
      enriched.status,
    );
  });

  it("falls back to an em dash for unknown references", () => {
    const orphan = makeKpi({ teamId: "nope", departmentId: "nope", ownerId: "nope" });
    const enriched = enrich(orphan, lookups, "weekly");
    expect(enriched.teamName).toBe("—");
    expect(enriched.departmentName).toBe("—");
    expect(enriched.ownerName).toBe("—");
  });

  it("re-bases `previous` from the selected window", () => {
    const weekly = enrich(makeKpi(), lookups, "weekly");
    const monthly = enrich(makeKpi(), lookups, "monthly");
    expect(weekly.previous).not.toBe(monthly.previous);
  });
});

describe("seed data", () => {
  it("is internally consistent", () => {
    for (const kpi of kpis) {
      expect(kpi.history.length).toBeGreaterThan(1);
      expect(kpi.target).toBeGreaterThan(0);
      expect(kpi.actual).toBe(kpi.history[kpi.history.length - 1].actual);
      expect(teams.some((t) => t.id === kpi.teamId)).toBe(true);
      expect(departments.some((d) => d.id === kpi.departmentId)).toBe(true);
      expect(members.some((m) => m.id === kpi.ownerId)).toBe(true);
      expect(kpi.weight).toBeGreaterThanOrEqual(1);
      expect(kpi.weight).toBeLessThanOrEqual(5);
    }
  });

  it("has unique ids", () => {
    expect(new Set(kpis.map((k) => k.id)).size).toBe(kpis.length);
  });
});
