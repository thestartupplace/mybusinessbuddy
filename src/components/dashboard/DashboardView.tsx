"use client";

import { useCallback, useMemo, useState } from "react";
import { AgentDock } from "@/components/agent/AgentDock";
import {
  CategoryChart,
  StatusBreakdown,
  TeamPerformanceChart,
} from "@/components/dashboard/BreakdownCharts";
import { EditKpiDrawer } from "@/components/dashboard/EditKpiDrawer";
import { ActiveFilterChips, FilterBar } from "@/components/dashboard/FilterBar";
import { MetricsTable } from "@/components/dashboard/MetricsTable";
import { OverviewCards } from "@/components/dashboard/OverviewCards";
import { TrendChart } from "@/components/dashboard/TrendChart";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { useDashboard } from "@/components/providers/DashboardProvider";
import { Toasts } from "@/components/ui/Toasts";
import {
  selectCategoryRollups,
  selectTeamRollups,
  toCsv,
} from "@/lib/selectors";
import type { KpiInsight } from "@/lib/types";

const PERIOD_LABEL: Record<string, string> = {
  weekly: "Week of 17–21 Aug 2026",
  monthly: "Month to 21 Aug 2026",
  quarterly: "Quarter to 21 Aug 2026",
};

export function DashboardView() {
  const {
    snapshot,
    filters,
    all,
    visible,
    summary,
    trend,
    pendingId,
    setFilters,
    resetFilters,
  } = useDashboard();

  const [editingId, setEditingId] = useState<string | null>(null);

  const teamRollups = useMemo(() => selectTeamRollups(visible), [visible]);
  const categoryRollups = useMemo(() => selectCategoryRollups(visible), [visible]);

  // Resolve from the full set: filtering while the drawer is open (or an edit
  // that moves the KPI out of view) must not discard what the user is typing.
  const editing: KpiInsight | null = editingId
    ? (all.find((k) => k.id === editingId) ?? null)
    : null;

  const exportCsv = useCallback(() => {
    const blob = new Blob([toCsv(visible)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `performancetrack-${filters.timeframe}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [visible, filters.timeframe]);

  return (
    <div className="flex min-h-screen bg-surface-base">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          search={filters.search}
          onSearchChange={(search) => setFilters({ search })}
          periodLabel={PERIOD_LABEL[filters.timeframe]}
          onExport={exportCsv}
        />

        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 p-4 sm:p-6">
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

          <MetricsTable
            kpis={visible}
            pendingId={pendingId}
            onEdit={(kpi) => setEditingId(kpi.id)}
          />
        </main>
      </div>

      <EditKpiDrawer kpi={editing} onClose={() => setEditingId(null)} />
      <Toasts />
      <AgentDock />
    </div>
  );
}
