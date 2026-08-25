"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardHeader } from "@/components/ui/Card";
import { cn, formatDate } from "@/lib/format";
import type { TrendPoint } from "@/lib/selectors";

type Mode = "blended" | "spread";

/**
 * Blended attainment trend. The series is computed in the selector layer
 * (`selectTrendSeries`) — this component only draws it.
 */
export function TrendChart({ series }: { series: TrendPoint[] }) {
  const [mode, setMode] = useState<Mode>("blended");

  const data = useMemo(
    () => series.map((p) => ({ ...p, label: formatDate(p.date), target: 100 })),
    [series],
  );

  // Keep 100% (target) inside the frame, pad to the data's own range, then snap
  // to a "nice" step so gridline labels read as round numbers.
  const { domain, ticks } = useMemo(() => {
    if (data.length === 0)
      return { domain: [80, 120] as [number, number], ticks: [80, 90, 100, 110, 120] };
    const values = data.flatMap((d) =>
      mode === "blended" ? [d.blended] : [d.best, d.worst],
    );
    const rawLo = Math.min(100, ...values);
    const rawHi = Math.max(100, ...values);
    const pad = Math.max(4, (rawHi - rawLo) * 0.18);
    const rough = (rawHi + pad - (rawLo - pad)) / 4;
    const mag = 10 ** Math.floor(Math.log10(rough));
    const n = rough / mag;
    const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
    const lo = Math.floor((rawLo - pad) / step) * step;
    const hi = Math.ceil((rawHi + pad) / step) * step;
    const t: number[] = [];
    for (let v = lo; v <= hi + 1e-9; v += step) t.push(Math.round(v * 100) / 100);
    return { domain: [lo, hi] as [number, number], ticks: t };
  }, [data, mode]);

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Attainment Trend"
        subtitle="Weighted % of target across the filtered KPI set"
        action={
          <div className="flex rounded-lg border border-surface-border bg-surface-sunken p-0.5">
            {(
              [
                ["blended", "Blended"],
                ["spread", "Best / Worst"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                aria-pressed={mode === value}
                className={cn(
                  "focus-ring rounded-md px-2.5 py-1 text-xs font-medium transition",
                  mode === value
                    ? "bg-surface-raised text-ink shadow-sm"
                    : "text-ink-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />
      <div className="h-[280px] px-2 py-4">
        {data.length === 0 ? (
          <div className="grid h-full place-items-center text-center">
            <div>
              <p className="text-sm font-medium text-ink-muted">Nothing to plot</p>
              <p className="mt-1 text-xs text-ink-faint">
                No KPIs match the current filters.
              </p>
            </div>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="grad-attainment" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.32} />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} dy={6} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                domain={domain}
                ticks={ticks}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                content={<TrendTooltip />}
                cursor={{ stroke: "#94a3b8", strokeDasharray: "3 3" }}
              />
              <Legend
                verticalAlign="top"
                align="right"
                height={28}
                iconType="plainline"
                iconSize={14}
                wrapperStyle={{ fontSize: 11, color: "rgb(var(--ink-muted))" }}
              />
              <Line
                type="monotone"
                dataKey="target"
                name="Target"
                stroke="#94a3b8"
                strokeDasharray="5 4"
                strokeWidth={1.25}
                dot={false}
                activeDot={false}
              />
              {mode === "blended" ? (
                <Area
                  type="monotone"
                  dataKey="blended"
                  name="Blended attainment"
                  stroke="#6366f1"
                  strokeWidth={2.4}
                  fill="url(#grad-attainment)"
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff" }}
                />
              ) : (
                <>
                  <Area
                    type="monotone"
                    dataKey="best"
                    name="Best performer"
                    stroke="#06b6d4"
                    strokeWidth={2}
                    fill="none"
                    dot={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="worst"
                    name="Worst performer"
                    stroke="#ef4444"
                    strokeWidth={2}
                    fill="none"
                    dot={false}
                  />
                </>
              )}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
}

function TrendTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-surface-border bg-surface-raised px-3 py-2 shadow-pop">
      <p className="mb-1 text-[11px] font-medium text-ink-faint">{label}</p>
      {payload.map((entry: any) => (
        <p key={entry.dataKey} className="flex items-center gap-2 text-xs">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: entry.stroke }}
          />
          <span className="text-ink-muted">{entry.name}</span>
          <span className="num ml-auto font-semibold text-ink">
            {Number(entry.value).toFixed(1)}%
          </span>
        </p>
      ))}
    </div>
  );
}
