"use client";

import { FileUp, Pencil } from "lucide-react";
import { useDashboard } from "@/components/providers/DashboardProvider";
import { Card, CardHeader } from "@/components/ui/Card";
import { formatValue, relativeTime } from "@/lib/format";
import type { ActivityChange, MetricUnit } from "@/lib/types";

export function ActivityView() {
  const { activity, all } = useDashboard();
  const byKpiId = new Map(all.map((k) => [k.id, k]));

  return (
    <>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Activity</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Every edit and report upload applied to the KPI register, most recent
          first.
        </p>
      </div>

      <Card>
        <CardHeader
          title="All Changes"
          subtitle={`${activity.length} event${activity.length === 1 ? "" : "s"}`}
        />
        {activity.length === 0 ? (
          <div className="grid h-[200px] place-items-center">
            <p className="text-sm text-ink-muted">No changes yet</p>
          </div>
        ) : (
          <ul className="divide-y divide-surface-border">
            {activity.map((event) => {
              const kpi = byKpiId.get(event.kpiId);
              const Icon = event.kind === "import" ? FileUp : Pencil;
              return (
                <li key={event.id} className="flex items-start gap-3 px-5 py-4">
                  <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-surface-sunken text-ink-muted">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-ink">
                      <span className="font-medium">{event.kpiName}</span>{" "}
                      {event.kind === "import" ? "updated from a report" : "edited"}
                    </p>
                    <ul className="mt-1 space-y-0.5 text-xs text-ink-muted">
                      {event.changes.map((change, i) => (
                        <li key={i}>{describeChange(change, kpi?.unit)}</li>
                      ))}
                    </ul>
                  </div>
                  <span className="shrink-0 text-[11px] text-ink-faint">
                    {relativeTime(event.at)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}

function describeChange(change: ActivityChange, unit?: MetricUnit) {
  if (change.field === "notes") {
    return `Notes → ${change.to ? `"${change.to}"` : "cleared"}`;
  }
  const label = change.field === "actual" ? "Actual" : "Target";
  const from = unit ? formatValue(Number(change.from), unit) : String(change.from);
  const to = unit ? formatValue(Number(change.to), unit) : String(change.to);
  return `${label} ${from} → ${to}`;
}
