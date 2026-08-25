"use client";

import { ActiveFilterChips, FilterBar } from "@/components/dashboard/FilterBar";
import { MetricsTable } from "@/components/dashboard/MetricsTable";
import { useDashboard } from "@/components/providers/DashboardProvider";
import type { KpiInsight } from "@/lib/types";

export function KpiLibraryView({
  onEditKpi,
}: {
  onEditKpi: (kpi: KpiInsight) => void;
}) {
  const { snapshot, filters, visible, pendingId, setFilters, resetFilters } =
    useDashboard();

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">KPI Library</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Every KPI on record — sort, expand and update values here.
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

      <MetricsTable kpis={visible} pendingId={pendingId} onEdit={onEditKpi} />
    </>
  );
}
