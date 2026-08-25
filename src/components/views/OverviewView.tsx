"use client";

import { useMemo } from "react";
import {
  CategoryChart,
  StatusBreakdown,
  TeamPerformanceChart,
} from "@/components/dashboard/BreakdownCharts";
import { ActiveFilterChips, FilterBar } from "@/components/dashboard/FilterBar";
import { MetricsTable } from "@/components/dashboard/MetricsTable";
import { OverviewCards } from "@/components/dashboard/OverviewCards";
import { TrendChart } from "@/components/dashboard/TrendChart";
import { useDashboard } from "@/components/providers/DashboardProvider";
import { selectCategoryRollups, selectTeamRollups } from "@/lib/selectors";
import type { KpiInsight } from "@/lib/types";

export function OverviewView({
  onEditKpi,
}: {
  onEditKpi: (kpi: KpiInsight) => void;
}) {
  const {
    snapshot,
    filters,
    visible,
    summary,
    trend,
    pendingId,
    setFilters,
    resetFilters,
  } = useDashboard();

  const teamRollups = useMemo(() => selectTeamRollups(visible), [visible]);
  const categoryRollups = useMemo(() => selectCategoryRollups(visible), [visible]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Performance Overview
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Organisation-wide KPI attainment for the current reporting period.
          </p>
        </div>
        <ActiveFilterChips
          filters={filters}
          departments={snapshot.departments}
          teams={snapshot.teams}
          onChange={setFilters}
        />
      </div>

      <FilterBar
        filters={filters}
        departments={snapshot.departments}
        teams={snapshot.teams}
        onChange={setFilters}
        onReset={resetFilters}
        resultCount={visible.length}
      />

      <OverviewCards summary={summary} trend={trend} visible={visible} />

      <div className="grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
        <TrendChart series={trend} />
        <StatusBreakdown
          counts={summary.statusCounts}
          total={summary.count}
          activeStatus={filters.status}
          onSelect={(status) =>
            setFilters({ status: filters.status === status ? "all" : status })
          }
        />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <TeamPerformanceChart
          rollups={teamRollups}
          activeId={filters.teamId}
          onSelect={(teamId) =>
            setFilters({ teamId: filters.teamId === teamId ? "all" : teamId })
          }
        />
        <CategoryChart
          rollups={categoryRollups}
          activeId={filters.category}
          onSelect={(category) =>
            setFilters({
              category: (filters.category === category
                ? "all"
                : category) as typeof filters.category,
            })
          }
        />
      </div>

      <MetricsTable kpis={visible} pendingId={pendingId} onEdit={onEditKpi} />
    </>
  );
}
