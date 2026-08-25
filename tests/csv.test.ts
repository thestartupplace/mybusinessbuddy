import { describe, expect, it } from "vitest";
import { parseCsv } from "@/lib/csv";
import { departments, kpis, members, teams } from "@/lib/data/seed";
import { buildImportPatches, selectAllInsights, toCsv } from "@/lib/selectors";

describe("parseCsv", () => {
  it("splits simple rows on commas and newlines", () => {
    expect(parseCsv("a,b,c\n1,2,3")).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ]);
  });

  it("handles quoted fields containing commas and doubled quotes", () => {
    expect(parseCsv('KPI,Notes\n"Escaped, Defects","Said ""hi"""')).toEqual([
      ["KPI", "Notes"],
      ["Escaped, Defects", 'Said "hi"'],
    ]);
  });

  it("handles CRLF line endings and a trailing newline", () => {
    expect(parseCsv("a,b\r\n1,2\r\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("drops blank lines", () => {
    expect(parseCsv("a,b\n\n1,2\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("returns nothing for empty input", () => {
    expect(parseCsv("")).toEqual([]);
  });
});

const snapshot = {
  departments,
  teams,
  members,
  kpis,
  activity: [],
  readAt: "2026-08-25T00:00:00.000Z",
};
const all = selectAllInsights(snapshot, "weekly");

describe("buildImportPatches", () => {
  it("round-trips an exported report back to the same actual/target values", () => {
    const { patches, errors } = buildImportPatches(toCsv(all), kpis);
    expect(errors).toEqual([]);
    expect(patches).toHaveLength(kpis.length);
    const byId = new Map(kpis.map((k) => [k.id, k]));
    for (const { id, patch } of patches) {
      const kpi = byId.get(id)!;
      expect(patch.actual).toBe(kpi.actual);
      expect(patch.target).toBe(kpi.target);
    }
  });

  it("matches a KPI by name (case-insensitive) and patches actual/target", () => {
    const kpi = kpis[0];
    const csv = `KPI,Actual,Target\n${kpi.name.toUpperCase()},${kpi.actual + 5},${kpi.target + 1}`;
    const { patches, errors } = buildImportPatches(csv, kpis);
    expect(errors).toEqual([]);
    expect(patches).toEqual([
      {
        id: kpi.id,
        name: kpi.name,
        patch: { actual: kpi.actual + 5, target: kpi.target + 1 },
      },
    ]);
  });

  it("reports an unknown KPI name without throwing", () => {
    const { patches, errors } = buildImportPatches(
      "KPI,Actual\nNot A Real KPI,10",
      kpis,
    );
    expect(patches).toEqual([]);
    expect(errors).toEqual(['Row 2: no KPI named "Not A Real KPI".']);
  });

  it("reports a non-numeric actual value", () => {
    const kpi = kpis[0];
    const { patches, errors } = buildImportPatches(
      `KPI,Actual\n${kpi.name},not-a-number`,
      kpis,
    );
    expect(patches).toEqual([]);
    expect(errors).toEqual([`Row 2 (${kpi.name}): "Actual" is not a number.`]);
  });

  it("rejects a target of zero or less", () => {
    const kpi = kpis[0];
    const { patches, errors } = buildImportPatches(
      `KPI,Target\n${kpi.name},0`,
      kpis,
    );
    expect(patches).toEqual([]);
    expect(errors).toEqual([
      `Row 2 (${kpi.name}): "Target" must be a number greater than zero.`,
    ]);
  });

  it("requires a KPI column", () => {
    const { patches, errors } = buildImportPatches("Actual,Target\n1,2", kpis);
    expect(patches).toEqual([]);
    expect(errors).toEqual(['Missing a "KPI" column.']);
  });

  it("requires an actual or target column", () => {
    const { patches, errors } = buildImportPatches("KPI,Notes\nFoo,bar", kpis);
    expect(patches).toEqual([]);
    expect(errors).toEqual(['Need at least an "Actual" or "Target" column.']);
  });

  it("skips blank lines and rows with no usable value", () => {
    const kpi = kpis[0];
    const { patches, errors } = buildImportPatches(
      `KPI,Actual\n\n${kpi.name},`,
      kpis,
    );
    expect(patches).toEqual([]);
    expect(errors).toEqual([]);
  });
});
