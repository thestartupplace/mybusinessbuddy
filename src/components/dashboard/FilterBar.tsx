"use client";

import { motion } from "framer-motion";
import { Filter, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/format";
import type {
  Department,
  Filters,
  KpiCategory,
  PerformanceStatus,
  Team,
  Timeframe,
} from "@/lib/types";

const CATEGORIES: KpiCategory[] = [
  "Revenue",
  "Growth",
  "Delivery",
  "Quality",
  "Customer",
  "People",
  "Efficiency",
];

const STATUSES: PerformanceStatus[] = [
  "exceeding",
  "on-track",
  "at-risk",
  "underperforming",
];

const TIMEFRAMES: Timeframe[] = ["weekly", "monthly", "quarterly"];

export function FilterBar({
  filters,
  departments,
  teams,
  onChange,
  onReset,
  resultCount,
}: {
  filters: Filters;
  departments: Department[];
  teams: Team[];
  onChange: (patch: Partial<Filters>) => void;
  onReset: () => void;
  resultCount: number;
}) {
  const visibleTeams =
    filters.departmentId === "all"
      ? teams
      : teams.filter((t) => t.departmentId === filters.departmentId);

  const active =
    (filters.departmentId !== "all" ? 1 : 0) +
    (filters.teamId !== "all" ? 1 : 0) +
    (filters.category !== "all" ? 1 : 0) +
    (filters.status !== "all" ? 1 : 0) +
    (filters.search ? 1 : 0);

  return (
    <div className="card flex flex-wrap items-center gap-2 p-3">
      <span className="ml-1 mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
        <Filter className="h-3.5 w-3.5" />
        Filters
        {active > 0 && (
          <span className="grid h-4 min-w-4 place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">
            {active}
          </span>
        )}
      </span>

      <Segmented
        value={filters.timeframe}
        options={TIMEFRAMES.map((t) => ({ value: t, label: cap(t) }))}
        onChange={(v) => onChange({ timeframe: v as Timeframe })}
      />

      <Select
        label="Department"
        value={filters.departmentId}
        onChange={(v) => onChange({ departmentId: v, teamId: "all" })}
        options={[
          { value: "all", label: "All departments" },
          ...departments.map((d) => ({ value: d.id, label: d.name })),
        ]}
      />

      <Select
        label="Team"
        value={filters.teamId}
        onChange={(v) => onChange({ teamId: v })}
        options={[
          { value: "all", label: "All teams" },
          ...visibleTeams.map((t) => ({ value: t.id, label: t.name })),
        ]}
      />

      <Select
        label="Category"
        value={filters.category}
        onChange={(v) => onChange({ category: v as Filters["category"] })}
        options={[
          { value: "all", label: "All categories" },
          ...CATEGORIES.map((c) => ({ value: c, label: c })),
        ]}
      />

      <Select
        label="Status"
        value={filters.status}
        onChange={(v) => onChange({ status: v as Filters["status"] })}
        options={[
          { value: "all", label: "Any status" },
          ...STATUSES.map((s) => ({ value: s, label: cap(s.replace("-", " ")) })),
        ]}
      />

      <div className="ml-auto flex items-center gap-2">
        <motion.span
          key={resultCount}
          initial={{ opacity: 0.4, y: -2 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          aria-live="polite"
          className="num text-xs text-ink-faint"
        >
          {resultCount} result{resultCount === 1 ? "" : "s"}
        </motion.span>
        {active > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-surface-border px-2.5 text-xs font-medium text-ink-muted transition hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  const isActive = value !== "all";
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "focus-ring h-8 cursor-pointer appearance-none rounded-lg border bg-surface-raised py-0 pl-2.5 pr-7 text-xs font-medium transition",
          isActive
            ? "border-brand-500/40 bg-brand-500/10 text-brand-600 dark:text-brand-300"
            : "border-surface-border text-ink-muted hover:text-ink",
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 12 12"
        className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-ink-faint"
      >
        <path d="M3 4.5 6 8l3-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </label>
  );
}

function Segmented({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex rounded-lg border border-surface-border bg-surface-sunken p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "focus-ring relative rounded-md px-2.5 py-1 text-xs font-medium transition",
            value === o.value ? "text-ink" : "text-ink-muted hover:text-ink",
          )}
        >
          {value === o.value && (
            <motion.span
              layoutId="segmented-active"
              className="absolute inset-0 rounded-md bg-surface-raised shadow-sm"
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
            />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function ActiveFilterChips({
  filters,
  departments,
  teams,
  onChange,
}: {
  filters: Filters;
  departments: Department[];
  teams: Team[];
  onChange: (patch: Partial<Filters>) => void;
}) {
  const chips: Array<{ key: keyof Filters; label: string; reset: Partial<Filters> }> =
    [];
  if (filters.departmentId !== "all")
    chips.push({
      key: "departmentId",
      label: departments.find((d) => d.id === filters.departmentId)?.name ?? "",
      reset: { departmentId: "all", teamId: "all" },
    });
  if (filters.teamId !== "all")
    chips.push({
      key: "teamId",
      label: teams.find((t) => t.id === filters.teamId)?.name ?? "",
      reset: { teamId: "all" },
    });
  if (filters.category !== "all")
    chips.push({ key: "category", label: filters.category, reset: { category: "all" } });
  if (filters.status !== "all")
    chips.push({
      key: "status",
      label: cap(filters.status.replace("-", " ")),
      reset: { status: "all" },
    });
  if (filters.search)
    chips.push({
      key: "search",
      label: `“${filters.search}”`,
      reset: { search: "" },
    });

  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chips.map((chip) => (
        <button
          key={String(chip.key)}
          type="button"
          onClick={() => onChange(chip.reset)}
          className="focus-ring inline-flex items-center gap-1 rounded-full bg-brand-500/10 px-2.5 py-1 text-[11px] font-medium text-brand-600 transition hover:bg-brand-500/20 dark:text-brand-300"
        >
          {chip.label}
          <X className="h-3 w-3" />
        </button>
      ))}
    </div>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
