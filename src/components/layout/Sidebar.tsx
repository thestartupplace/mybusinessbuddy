"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  BarChart3,
  Building2,
  ChevronLeft,
  FileBarChart,
  Gauge,
  Settings,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/format";

const NAV = [
  { id: "overview", label: "Overview", icon: Gauge },
  { id: "kpis", label: "KPI Library", icon: Target },
  { id: "teams", label: "Teams", icon: Users },
  { id: "departments", label: "Departments", icon: Building2 },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "reports", label: "Reports", icon: FileBarChart },
  { id: "activity", label: "Activity", icon: Activity },
] as const;

export function Sidebar({
  active = "overview",
  badges = {},
  onNavigate,
  onOpenAgent,
}: {
  active?: string;
  /** Dynamic counts keyed by nav id — omitted ids show no badge. */
  badges?: Partial<Record<(typeof NAV)[number]["id"], number>>;
  onNavigate?: (id: string) => void;
  onOpenAgent?: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <motion.aside
      animate={{ width: collapsed ? 76 : 248 }}
      transition={{ type: "spring", stiffness: 320, damping: 34 }}
      className="sticky top-0 hidden h-screen shrink-0 flex-col border-r border-surface-border bg-surface-raised lg:flex"
    >
      <div className="flex h-16 items-center gap-2.5 px-5">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 shadow-sm">
          <Gauge className="h-[18px] w-[18px] text-white" strokeWidth={2.25} />
        </div>
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -6 }}
              className="min-w-0"
            >
              <p className="truncate text-sm font-semibold tracking-tight">
                PerformanceTrack
              </p>
              <p className="truncate text-[11px] text-ink-faint">
                Enterprise KPI reporting
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {NAV.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === active;
          const badge = badges[item.id];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate?.(item.id)}
              title={collapsed ? item.label : undefined}
              className={cn(
                "focus-ring group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                isActive
                  ? "bg-brand-500/10 text-brand-600 dark:text-brand-300"
                  : "text-ink-muted hover:bg-surface-sunken hover:text-ink",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-brand-500"
                />
              )}
              <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={2} />
              {!collapsed && (
                <>
                  <span className="truncate font-medium">{item.label}</span>
                  {!!badge && (
                    <span className="ml-auto rounded-md bg-surface-sunken px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                      {badge > 99 ? "99+" : badge}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </nav>

      <div className="space-y-2 p-3">
        <button
          type="button"
          onClick={onOpenAgent}
          className="focus-ring flex w-full items-center gap-3 rounded-xl bg-gradient-to-br from-brand-600 to-violet-600 px-3 py-2.5 text-sm font-medium text-white shadow-sm transition hover:brightness-110"
        >
          <Sparkles className="h-[18px] w-[18px] shrink-0" strokeWidth={2} />
          {!collapsed && <span className="truncate">Ask the Agent</span>}
        </button>
        <button
          type="button"
          className="focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-muted transition hover:bg-surface-sunken hover:text-ink"
        >
          <Settings className="h-[18px] w-[18px] shrink-0" strokeWidth={2} />
          {!collapsed && <span className="truncate">Settings</span>}
        </button>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs text-ink-faint transition hover:bg-surface-sunken hover:text-ink-muted"
        >
          <ChevronLeft
            className={cn(
              "h-4 w-4 shrink-0 transition-transform",
              collapsed && "rotate-180",
            )}
          />
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </motion.aside>
  );
}
