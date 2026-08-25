"use client";

import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Sparkline } from "@/components/ui/Sparkline";
import { cn, formatPct } from "@/lib/format";
import type { Summary, TrendPoint } from "@/lib/selectors";
import type { KpiInsight } from "@/lib/types";

type Tone = "neutral" | "good" | "warn" | "bad";

interface Tile {
  id: string;
  label: string;
  value: string;
  chip: string;
  chipTone: Tone;
  /** Only shown when the chip really is a period-over-period change. */
  arrow?: "up" | "down";
  helper: string;
  icon: LucideIcon;
  accent: string;
  spark: number[];
}

const CHIP_CLASS: Record<Tone, string> = {
  neutral: "bg-surface-sunken text-ink-muted",
  good: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300",
  warn: "bg-amber-500/10 text-amber-600 dark:text-amber-300",
  bad: "bg-red-500/10 text-red-600 dark:text-red-300",
};

export function buildTiles(
  summary: Summary,
  trend: TrendPoint[],
  visible: KpiInsight[],
): Tile[] {
  const count = summary.count || 1;
  const share = summary.onTarget / count;

  // Count of healthy KPIs at each point in the shared history window.
  const depth = trend.length;
  const healthySeries = Array.from({ length: depth }, (_, i) =>
    visible.reduce((sum, k) => {
      const p = k.history[k.history.length - depth + i];
      if (!p) return sum;
      const ratio =
        k.direction === "up"
          ? p.actual / (p.target || 1)
          : (p.target || 1) / (p.actual || 1);
      return sum + (ratio >= 0.95 ? 1 : 0);
    }, 0),
  );

  return [
    {
      id: "health",
      label: "Organisation Health",
      value: summary.count === 0 ? "—" : formatPct(summary.health, 1),
      chip:
        summary.count === 0
          ? "nothing to measure"
          : `${summary.avgDeltaPct >= 0 ? "+" : ""}${summary.avgDeltaPct.toFixed(1)}% vs last period`,
      chipTone:
        summary.count === 0
          ? "neutral"
          : summary.avgDeltaPct > 0.05
            ? "good"
            : summary.avgDeltaPct < -0.05
              ? "bad"
              : "neutral",
      arrow:
        summary.count === 0
          ? undefined
          : summary.avgDeltaPct > 0.05
            ? "up"
            : summary.avgDeltaPct < -0.05
              ? "down"
              : undefined,
      helper: `Weighted across ${summary.count} tracked KPI${summary.count === 1 ? "" : "s"}`,
      icon: TrendingUp,
      accent: "#6366f1",
      spark: trend.map((p) => p.blended),
    },
    {
      id: "ontarget",
      label: "KPIs On or Above Target",
      value: `${summary.onTarget}/${summary.count}`,
      chip: summary.count === 0 ? "no KPIs in view" : `${formatPct(share * 100)} of portfolio`,
      // A share of the portfolio is a level, not a change — colour by threshold.
      // With nothing in view there is no level to judge, so stay neutral.
      chipTone:
        summary.count === 0
          ? "neutral"
          : share >= 0.75
            ? "good"
            : share >= 0.5
              ? "warn"
              : "bad",
      helper: `${summary.improving} metric${summary.improving === 1 ? "" : "s"} improving, ${summary.declining} declining`,
      icon: Target,
      accent: "#10b981",
      spark: healthySeries,
    },
    {
      id: "risk",
      label: "Needs Attention",
      value: String(summary.atRisk),
      chip:
        summary.count === 0
          ? "—"
          : summary.atRisk === 0
            ? "All clear"
            : `${summary.atRisk} flagged`,
      chipTone: summary.count === 0 ? "neutral" : summary.atRisk === 0 ? "good" : "warn",
      helper: "At Risk + Underperforming KPIs",
      icon: AlertTriangle,
      accent: "#f59e0b",
      spark: healthySeries.map((v) => summary.count - v),
    },
    {
      id: "coverage",
      label: "Teams Reporting",
      value: String(summary.teams),
      chip: `${summary.departments} department${summary.departments === 1 ? "" : "s"}`,
      chipTone: "neutral",
      helper: "Scorecards refreshed nightly",
      icon: Users,
      accent: "#06b6d4",
      spark: healthySeries,
    },
  ];
}

export function OverviewCards({
  summary,
  trend,
  visible,
}: {
  summary: Summary;
  trend: TrendPoint[];
  visible: KpiInsight[];
}) {
  const tiles = buildTiles(summary, trend, visible);

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((tile, i) => {
        const Icon = tile.icon;
        const Arrow = tile.arrow === "up" ? ArrowUpRight : ArrowDownRight;
        return (
          <motion.article
            key={tile.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, duration: 0.35, ease: "easeOut" }}
            className="card group relative overflow-hidden p-5"
          >
            <div
              className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full opacity-[0.07] blur-2xl transition-opacity group-hover:opacity-[0.14]"
              style={{ background: tile.accent }}
            />
            <div className="flex items-start justify-between">
              <div
                className="grid h-9 w-9 place-items-center rounded-xl"
                style={{ background: `${tile.accent}1a`, color: tile.accent }}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={2.1} />
              </div>
              <Sparkline values={tile.spark} color={tile.accent} width={72} height={26} />
            </div>

            <p className="mt-4 text-xs font-medium uppercase tracking-wide text-ink-faint">
              {tile.label}
            </p>
            <p className="num mt-1 text-[28px] font-semibold leading-tight tracking-tight">
              {tile.value}
            </p>

            <div className="mt-2">
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
                  CHIP_CLASS[tile.chipTone],
                )}
              >
                {tile.arrow && <Arrow className="h-3 w-3" />}
                {tile.chip}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-ink-faint">{tile.helper}</p>
          </motion.article>
        );
      })}
    </div>
  );
}
