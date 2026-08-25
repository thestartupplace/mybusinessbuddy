"use client";

import { useMemo } from "react";
import { useDashboard } from "@/components/providers/DashboardProvider";
import { StatusPill } from "@/components/ui/StatusPill";
import { cn } from "@/lib/format";
import { statusOf } from "@/lib/metrics";
import { selectTeamRollups } from "@/lib/selectors";

export function TeamsView({
  onOpenTeam,
}: {
  onOpenTeam: (teamId: string) => void;
}) {
  const { snapshot, all } = useDashboard();

  const rollups = useMemo(() => selectTeamRollups(all), [all]);
  const byTeamId = useMemo(
    () => new Map(snapshot.teams.map((t) => [t.id, t])),
    [snapshot.teams],
  );
  const byMemberId = useMemo(
    () => new Map(snapshot.members.map((m) => [m.id, m])),
    [snapshot.members],
  );

  return (
    <>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Teams</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {rollups.length} team{rollups.length === 1 ? "" : "s"} across the
          organisation — click one to see its KPIs.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rollups.map((r) => {
          const team = byTeamId.get(r.id);
          const lead = team ? byMemberId.get(team.leadId) : undefined;
          const status = statusOf(r.score);
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onOpenTeam(r.id)}
              className="card focus-ring flex flex-col items-start gap-3 p-5 text-left transition hover:border-brand-500/40"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">
                    {r.name}
                  </p>
                  <p className="truncate text-xs text-ink-faint">{r.sub}</p>
                </div>
                <StatusPill status={status} size="sm" />
              </div>

              <p className="num text-2xl font-semibold tracking-tight">
                {r.score.toFixed(1)}%
              </p>

              <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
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
                {team && <span>{team.headcount} people</span>}
              </div>

              {lead && (
                <p className="text-[11px] text-ink-faint">Led by {lead.name}</p>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
