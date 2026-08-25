import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { MetricUnit, PerformanceStatus } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatValue(value: number, unit: MetricUnit): string {
  switch (unit) {
    case "currency":
      if (Math.abs(value) >= 1_000_000)
        return `₦${(value / 1_000_000).toFixed(1)}M`;
      if (Math.abs(value) >= 1_000) return `₦${(value / 1_000).toFixed(0)}k`;
      return `₦${value.toFixed(0)}`;
    case "percent":
      return `${value.toFixed(1)}%`;
    case "days":
      return `${value.toFixed(1)}d`;
    case "hours":
      return `${value.toFixed(1)}h`;
    case "score":
      return value.toFixed(1);
    default:
      if (Math.abs(value) >= 1_000_000)
        return `${(value / 1_000_000).toFixed(2)}M`;
      if (Math.abs(value) >= 10_000) return `${(value / 1_000).toFixed(1)}k`;
      return Number.isInteger(value) ? value.toLocaleString() : value.toFixed(1);
  }
}

export function formatDelta(value: number, unit: MetricUnit): string {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatValue(Math.abs(value), unit)}`;
}

export function formatPct(value: number, digits = 0): string {
  return `${value.toFixed(digits)}%`;
}

export function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function relativeTime(iso: string, now = new Date()): string {
  const then = new Date(iso).getTime();
  const mins = Math.round((now.getTime() - then) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days}d ago`;
}

export const STATUS_META: Record<
  PerformanceStatus,
  { label: string; dot: string; chip: string; hex: string }
> = {
  exceeding: {
    label: "Exceeding",
    dot: "bg-exceeding",
    chip: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-300 ring-1 ring-inset ring-cyan-500/25",
    hex: "#06b6d4",
  },
  "on-track": {
    label: "On Track",
    dot: "bg-ontrack",
    chip: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/25",
    hex: "#10b981",
  },
  "at-risk": {
    label: "At Risk",
    dot: "bg-atrisk",
    chip: "bg-amber-500/10 text-amber-600 dark:text-amber-300 ring-1 ring-inset ring-amber-500/25",
    hex: "#f59e0b",
  },
  underperforming: {
    label: "Underperforming",
    dot: "bg-under",
    chip: "bg-red-500/10 text-red-600 dark:text-red-300 ring-1 ring-inset ring-red-500/25",
    hex: "#ef4444",
  },
};
