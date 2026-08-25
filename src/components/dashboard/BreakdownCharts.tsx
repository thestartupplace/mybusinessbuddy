"use client";

import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardHeader } from "@/components/ui/Card";
import { STATUS_META } from "@/lib/format";
import type { Rollup } from "@/lib/selectors";
import type { PerformanceStatus } from "@/lib/types";

/** Horizontal bars of weighted health score per team. */
export function TeamPerformanceChart({
  rollups,
  activeId,
  onSelect,
  title = "Team Scorecards",
  subtitle = "Weighted attainment by team — click a bar to filter",
}: {
  rollups: Rollup[];
  activeId: string;
  onSelect?: (id: string) => void;
  title?: string;
  subtitle?: string;
}) {
  const data = rollups.map((r) => ({ ...r, fill: STATUS_META[r.status].hex }));

  return (
    <Card className="self-start">
      <CardHeader title={title} subtitle={subtitle} />
      {data.length === 0 ? (
        <Empty label="No teams in view" />
      ) : (
        <div
          className="px-2 py-4"
          style={{ height: Math.max(220, data.length * 34 + 40) }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 0, right: 46, left: 8, bottom: 0 }}
              barCategoryGap={8}
            >
              <XAxis type="number" domain={[0, 132]} hide />
              <YAxis
                type="category"
                dataKey="name"
                width={124}
                tickLine={false}
                axisLine={false}
              />
              <ReferenceLine
                x={100}
                stroke="rgb(var(--ink-faint))"
                strokeDasharray="3 3"
              />
              <Tooltip
                cursor={{ fill: "rgb(var(--surface-sunken))" }}
                content={<RollupTooltip />}
              />
              <Bar
                dataKey="score"
                radius={[0, 6, 6, 0]}
                onClick={(d: any) => onSelect?.(d.id)}
                className="cursor-pointer"
              >
                {data.map((d) => (
                  <Cell
                    key={d.id}
                    fill={d.fill}
                    fillOpacity={activeId === "all" || activeId === d.id ? 1 : 0.35}
                  />
                ))}
                <LabelList
                  dataKey="score"
                  position="right"
                  offset={8}
                  formatter={(v: number) => `${v.toFixed(0)}%`}
                  style={{
                    fill: "rgb(var(--ink-muted))",
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

/** Vertical bars of weighted attainment per KPI category. */
export function CategoryChart({
  rollups,
  activeId,
  onSelect,
}: {
  rollups: Rollup[];
  activeId: string;
  onSelect?: (id: string) => void;
}) {
  const data = rollups.map((r) => ({ ...r, fill: STATUS_META[r.status].hex }));

  return (
    <Card className="self-start">
      <CardHeader
        title="Attainment by Category"
        subtitle="Where the portfolio is strong and where it is leaking"
      />
      {data.length === 0 ? (
        <Empty label="No categories in view" />
      ) : (
        <div className="h-[268px] px-2 py-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                interval={0}
                dy={6}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                domain={[0, 130]}
                ticks={[0, 25, 50, 75, 100, 125]}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                cursor={{ fill: "rgb(var(--surface-sunken))" }}
                content={<RollupTooltip />}
              />
              <ReferenceLine
                y={100}
                stroke="rgb(var(--ink-faint))"
                strokeDasharray="3 3"
              />
              <Bar
                dataKey="score"
                radius={[6, 6, 0, 0]}
                maxBarSize={44}
                className="cursor-pointer"
                onClick={(d: any) => onSelect?.(d.id)}
              >
                {data.map((d) => (
                  <Cell
                    key={d.id}
                    fill={d.fill}
                    fillOpacity={activeId === "all" || activeId === d.id ? 1 : 0.35}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

/** Donut of status distribution with a legend that doubles as a filter. */
export function StatusBreakdown({
  counts,
  total,
  activeStatus,
  onSelect,
}: {
  counts: Record<PerformanceStatus, number>;
  total: number;
  activeStatus: PerformanceStatus | "all";
  onSelect?: (status: PerformanceStatus) => void;
}) {
  const data = (
    ["exceeding", "on-track", "at-risk", "underperforming"] as PerformanceStatus[]
  ).map((status) => ({
    status,
    name: STATUS_META[status].label,
    value: counts[status],
    fill: STATUS_META[status].hex,
  }));
  const safeTotal = total || 1;
  const healthy = counts.exceeding + counts["on-track"];

  return (
    <Card className="self-start">
      <CardHeader title="Status Distribution" subtitle="Current period" />
      <div className="flex flex-col items-center gap-4 p-5 sm:flex-row">
        <div className="relative h-[152px] w-[152px] shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data.filter((d) => d.value > 0)}
                dataKey="value"
                nameKey="name"
                innerRadius={50}
                outerRadius={72}
                paddingAngle={3}
                stroke="none"
                isAnimationActive={false}
              >
                {data
                  .filter((d) => d.value > 0)
                  .map((d) => (
                    <Cell
                      key={d.status}
                      fill={d.fill}
                      fillOpacity={
                        activeStatus === "all" || activeStatus === d.status ? 1 : 0.35
                      }
                      className="cursor-pointer outline-none"
                      onClick={() => onSelect?.(d.status)}
                    />
                  ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="text-center">
              <p className="num text-2xl font-semibold leading-none">
                {Math.round((healthy / safeTotal) * 100)}%
              </p>
              <p className="mt-1 text-[10px] uppercase tracking-wide text-ink-faint">
                healthy
              </p>
            </div>
          </div>
        </div>

        <ul className="w-full space-y-1.5">
          {data.map((d) => (
            <li key={d.status}>
              <button
                type="button"
                onClick={() => onSelect?.(d.status)}
                aria-pressed={activeStatus === d.status}
                className="focus-ring flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-surface-sunken"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ background: d.fill }}
                />
                <span className="text-xs text-ink-muted">{d.name}</span>
                <span className="num ml-auto text-xs font-semibold">{d.value}</span>
                <span className="num w-10 text-right text-[11px] text-ink-faint">
                  {Math.round((d.value / safeTotal) * 100)}%
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

function RollupTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload as Rollup;
  return (
    <div className="rounded-xl border border-surface-border bg-surface-raised px-3 py-2 shadow-pop">
      <p className="text-xs font-semibold">{d.name}</p>
      <p className="text-[11px] text-ink-faint">{d.sub}</p>
      <p className="num mt-1 text-xs text-ink-muted">
        {d.score.toFixed(1)}% attainment · {d.count} KPIs
      </p>
      {d.atRisk > 0 && (
        <p className="mt-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-300">
          {d.atRisk} needing attention
        </p>
      )}
    </div>
  );
}

function Empty({ label }: { label: string }) {
  return (
    <div className="grid h-[220px] place-items-center">
      <p className="text-sm text-ink-muted">{label}</p>
    </div>
  );
}
