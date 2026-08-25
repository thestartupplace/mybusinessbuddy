"use client";

import { useMemo } from "react";
import { useDashboard } from "@/components/providers/DashboardProvider";
import { StatusPill } from "@/components/ui/StatusPill";
import { cn } from "@/lib/format";
import { statusOf } from "@/lib/metrics";
import { selectDepartmentRollups } from "@/lib/selectors";

export function DepartmentsView({
  onOpenDepartment,
}: {
  onOpenDepartment: (departmentId: string) => void;
}) {
  const { snapshot, all } = useDashboard();

  const rollups = useMemo(() => selectDepartmentRollups(all), [all]);
  const byDeptId = useMemo(
    () => new Map(snapshot.departments.map((d) => [d.id, d])),
    [snapshot.departments],
  );

  return (
    <>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Departments</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {rollups.length} department{rollups.length === 1 ? "" : "s"} — click
          one to see its KPIs.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rollups.map((r) => {
          const dept = byDeptId.get(r.id);
          const teamCount = snapshot.teams.filter(
            (t) => t.departmentId === r.id,
          ).length;
          const status = statusOf(r.score);
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onOpenDepartment(r.id)}
              className="card focus-ring flex flex-col items-start gap-3 p-5 text-left transition hover:border-brand-500/40"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ background: dept?.color ?? "#6366f1" }}
                  />
                  <p className="truncate text-sm font-semibold text-ink">
                    {r.name}
                  </p>
                </div>
                <StatusPill status={status} size="sm" />
              </div>

              <p className="num text-2xl font-semibold tracking-tight">
                {r.score.toFixed(1)}%
              </p>

              <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
                <span>
                  {teamCount} team{teamCount === 1 ? "" : "s"}
                </span>
                <span>
                  {r.count} KPI{r.count === 1 ? "" : "s"}
                </span>
                <span
                  className={cn(
                    r.atRisk > 0 && "font-medium text-amber-600 dark:text-amber-300",
                  )}
                >
                  {r.atRisk} at risk
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}
