"use client";

import { useCallback, useMemo, useState } from "react";
import { AgentDock } from "@/components/agent/AgentDock";
import { EditKpiDrawer } from "@/components/dashboard/EditKpiDrawer";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { useDashboard } from "@/components/providers/DashboardProvider";
import { Toasts } from "@/components/ui/Toasts";
import { AnalyticsView } from "@/components/views/AnalyticsView";
import { ActivityView } from "@/components/views/ActivityView";
import { DepartmentsView } from "@/components/views/DepartmentsView";
import { KpiLibraryView } from "@/components/views/KpiLibraryView";
import { OverviewView } from "@/components/views/OverviewView";
import { ReportsView } from "@/components/views/ReportsView";
import { TeamsView } from "@/components/views/TeamsView";
import { toCsv } from "@/lib/selectors";
import type { KpiInsight } from "@/lib/types";

type NavId =
  | "overview"
  | "kpis"
  | "teams"
  | "departments"
  | "analytics"
  | "reports"
  | "activity";

const PERIOD_LABEL: Record<string, string> = {
  weekly: "Week of 17–21 Aug 2026",
  monthly: "Month to 21 Aug 2026",
  quarterly: "Quarter to 21 Aug 2026",
};

/** Recent enough to badge in the sidebar without the count going stale-looking. */
const RECENT_ACTIVITY_WINDOW_MS = 24 * 60 * 60 * 1000;

export function DashboardView() {
  const { snapshot, filters, all, visible, activity, setFilters, importCsv } =
    useDashboard();

  const [active, setActive] = useState<NavId>("overview");
  const [editingId, setEditingId] = useState<string | null>(null);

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

  const handleOpenTeam = useCallback(
    (teamId: string) => {
      const team = snapshot.teams.find((t) => t.id === teamId);
      setFilters({ departmentId: team?.departmentId ?? "all", teamId });
      setActive("kpis");
    },
    [snapshot.teams, setFilters],
  );

  const handleOpenDepartment = useCallback(
    (departmentId: string) => {
      setFilters({ departmentId, teamId: "all" });
      setActive("kpis");
    },
    [setFilters],
  );

  const recentActivityCount = useMemo(
    () =>
      activity.filter(
        (e) => Date.now() - new Date(e.at).getTime() < RECENT_ACTIVITY_WINDOW_MS,
      ).length,
    [activity],
  );

  return (
    <div className="flex min-h-screen bg-surface-base">
      <Sidebar
        active={active}
        onNavigate={(id) => setActive(id as NavId)}
        badges={{ kpis: snapshot.kpis.length, activity: recentActivityCount }}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          search={filters.search}
          onSearchChange={(search) => setFilters({ search })}
          periodLabel={PERIOD_LABEL[filters.timeframe]}
          onExport={exportCsv}
          onImport={(file) => importCsv(file)}
        />

        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 p-4 sm:p-6">
          {active === "overview" && (
            <OverviewView onEditKpi={(kpi) => setEditingId(kpi.id)} />
          )}
          {active === "kpis" && (
            <KpiLibraryView onEditKpi={(kpi) => setEditingId(kpi.id)} />
          )}
          {active === "teams" && <TeamsView onOpenTeam={handleOpenTeam} />}
          {active === "departments" && (
            <DepartmentsView onOpenDepartment={handleOpenDepartment} />
          )}
          {active === "analytics" && <AnalyticsView />}
          {active === "reports" && <ReportsView />}
          {active === "activity" && <ActivityView />}
        </main>
      </div>

      <EditKpiDrawer kpi={editing} onClose={() => setEditingId(null)} />
      <Toasts />
      <AgentDock />
    </div>
  );
}
