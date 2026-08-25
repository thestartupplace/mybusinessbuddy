import { beforeEach, describe, expect, it } from "vitest";
import { RepositoryError, repository } from "@/lib/repository";
import { attainmentOf } from "@/lib/metrics";

describe("InMemoryKpiRepository", () => {
  beforeEach(async () => {
    await repository.reset();
  });

  it("returns a snapshot with every reference table populated", async () => {
    const snapshot = await repository.getSnapshot();
    expect(snapshot.kpis.length).toBeGreaterThan(0);
    expect(snapshot.teams.length).toBeGreaterThan(0);
    expect(snapshot.departments.length).toBeGreaterThan(0);
    expect(snapshot.members.length).toBeGreaterThan(0);
    expect(Number.isNaN(Date.parse(snapshot.readAt))).toBe(false);
  });

  it("hands out copies, so a caller cannot mutate the store", async () => {
    const first = await repository.listKpis();
    first[0].actual = -999;
    const second = await repository.listKpis();
    expect(second[0].actual).not.toBe(-999);
  });

  it("updates actual and keeps the latest history point in step", async () => {
    const updated = await repository.updateKpi("kpi-csat", { actual: 95.5 });
    expect(updated.actual).toBe(95.5);
    expect(updated.history[updated.history.length - 1].actual).toBe(95.5);
  });

  it("updates target across every history point", async () => {
    const updated = await repository.updateKpi("kpi-csat", { target: 90 });
    expect(updated.target).toBe(90);
    expect(updated.history.every((p) => p.target === 90)).toBe(true);
  });

  it("keeps attainment consistent after an edit", async () => {
    const updated = await repository.updateKpi("kpi-csat", { actual: 90, target: 90 });
    expect(attainmentOf(updated)).toBe(100);
  });

  it("trims, caps and clears notes", async () => {
    const trimmed = await repository.updateKpi("kpi-csat", { notes: "   spaced   " });
    expect(trimmed.notes).toBe("spaced");

    const long = await repository.updateKpi("kpi-csat", { notes: "x".repeat(900) });
    expect(long.notes).toHaveLength(400);

    const cleared = await repository.updateKpi("kpi-csat", { notes: null });
    expect(cleared.notes).toBeUndefined();

    const blanked = await repository.updateKpi("kpi-csat", { notes: "    " });
    expect(blanked.notes).toBeUndefined();
  });

  it("rejects an unknown id with a 404", async () => {
    await expect(repository.updateKpi("nope", { actual: 1 })).rejects.toThrow(
      RepositoryError,
    );
    await expect(repository.updateKpi("nope", { actual: 1 })).rejects.toMatchObject({
      status: 404,
    });
  });

  it("rejects a non-positive target", async () => {
    await expect(
      repository.updateKpi("kpi-csat", { target: 0 }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      repository.updateKpi("kpi-csat", { target: -5 }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("rejects non-finite numbers", async () => {
    await expect(
      repository.updateKpi("kpi-csat", { actual: Number.NaN }),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      repository.updateKpi("kpi-csat", { actual: Number.POSITIVE_INFINITY }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("leaves the record untouched when validation fails", async () => {
    const before = await repository.getKpi("kpi-csat");
    await repository.updateKpi("kpi-csat", { target: -1 }).catch(() => {});
    const after = await repository.getKpi("kpi-csat");
    expect(after).toEqual(before);
  });

  it("persists across reads and resets cleanly", async () => {
    await repository.updateKpi("kpi-csat", { actual: 42 });
    expect((await repository.getKpi("kpi-csat"))?.actual).toBe(42);
    await repository.reset();
    expect((await repository.getKpi("kpi-csat"))?.actual).not.toBe(42);
  });

  it("stamps updatedAt on every write", async () => {
    const before = (await repository.getKpi("kpi-csat"))!.updatedAt;
    const after = await repository.updateKpi("kpi-csat", { actual: 88 });
    expect(Date.parse(after.updatedAt)).toBeGreaterThanOrEqual(Date.parse(before));
  });

  it("records an activity event with the changed fields, newest first", async () => {
    await repository.updateKpi("kpi-csat", { actual: 91, target: 90 });
    await repository.updateKpi("kpi-csat", { notes: "Escalated to support lead" });

    const events = await repository.listActivity();
    expect(events).toHaveLength(2);
    expect(events[0].changes).toEqual([
      { field: "notes", from: null, to: "Escalated to support lead" },
    ]);
    expect(events[1].kpiId).toBe("kpi-csat");
    expect(events[1].changes).toEqual(
      expect.arrayContaining([
        { field: "actual", from: expect.any(Number), to: 91 },
        { field: "target", from: expect.any(Number), to: 90 },
      ]),
    );
  });

  it("does not log an event when the patched value is unchanged", async () => {
    const current = (await repository.getKpi("kpi-csat"))!;
    await repository.updateKpi("kpi-csat", { actual: current.actual });
    expect(await repository.listActivity()).toEqual([]);
  });

  it("tags an import-sourced update distinctly from a manual edit", async () => {
    await repository.updateKpi("kpi-csat", { actual: 77 }, "import");
    const [event] = await repository.listActivity();
    expect(event.kind).toBe("import");
  });

  it("clears activity on reset", async () => {
    await repository.updateKpi("kpi-csat", { actual: 77 });
    expect(await repository.listActivity()).not.toEqual([]);
    await repository.reset();
    expect(await repository.listActivity()).toEqual([]);
  });
});
