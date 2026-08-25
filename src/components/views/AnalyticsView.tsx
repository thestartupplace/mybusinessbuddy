"use client";

import { useMemo } from "react";
import {
  CategoryChart,
  TeamPerformanceChart,
} from "@/components/dashboard/BreakdownCharts";
import { TrendChart } from "@/components/dashboard/TrendChart";
import { useDashboard } from "@/components/providers/DashboardProvider";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusPill } from "@/components/ui/StatusPill";
import { formatValue } from "@/lib/format";
import {
  selectCategoryRollups,
  selectDepartmentRollups,
  selectSummary,
  selectTrendSeries,
} from "@/lib/selectors";
import type { KpiInsight } from "@/lib/types";

/** Org-wide view — deliberately ignores the dashboard filters so it always
 * reads the whole portfolio, unlike Overview which reflects the current view. */
export function AnalyticsView() {
  const { all } = useDashboard();

  const summary = useMemo(() => selectSummary(all), [all]);
  const trend = useMemo(() => selectTrendSeries(all, 12), [all]);
  const departmentRollups = useMemo(() => selectDepartmentRollups(all), [all]);
  const categoryRollups = useMemo(() => selectCategoryRollups(all), [all]);

  return (
    <>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Analytics</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Whole-organisation view across all {summary.count} tracked KPIs,
          independent of the current filters.
        </p>
      </div>

      <TrendChart series={trend} />

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <TeamPerformanceChart
          rollups={departmentRollups}
          activeId="all"
          title="Department Scorecards"
          subtitle="Weighted attainment by department"
        />
        <CategoryChart rollups={categoryRollups} activeId="all" />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <MoverList
          title="Needs the Most Attention"
          subtitle="Lowest attainment"
          kpis={summary.worst}
        />
        <MoverList
          title="Strongest Performers"
          subtitle="Highest attainment"
          kpis={summary.best}
        />
      </div>
    </>
  );
}

function MoverList({
  title,
  subtitle,
  kpis,
}: {
  title: string;
  subtitle: string;
  kpis: KpiInsight[];
}) {
  return (
    <Card className="self-start">
      <CardHeader title={title} subtitle={subtitle} />
      {kpis.length === 0 ? (
        <div className="grid h-[140px] place-items-center">
          <p className="text-sm text-ink-muted">Nothing to show</p>
        </div>
      ) : (
        <ul className="divide-y divide-surface-border">
          {kpis.map((kpi) => (
            <li
              key={kpi.id}
              className="flex items-center justify-between gap-3 px-5 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{kpi.name}</p>
                <p className="truncate text-[11px] text-ink-faint">
                  {kpi.teamName} · {formatValue(kpi.actual, kpi.unit)} /{" "}
                  {formatValue(kpi.target, kpi.unit)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="num text-sm font-semibold">
                  {kpi.attainment.toFixed(0)}%
                </span>
                <StatusPill status={kpi.status} size="sm" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
