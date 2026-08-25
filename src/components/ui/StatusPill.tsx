import { cn, STATUS_META } from "@/lib/format";
import type { PerformanceStatus } from "@/lib/types";

export function StatusPill({
  status,
  size = "md",
  className,
}: {
  status: PerformanceStatus;
  size?: "sm" | "md";
  className?: string;
}) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full font-medium",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        meta.chip,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}

export function AttainmentBar({
  attainment,
  status,
}: {
  attainment: number;
  status: PerformanceStatus;
}) {
  const width = Math.max(4, Math.min(attainment, 120)) / 1.2; // 120% maps to full bar
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-1.5 w-20 overflow-hidden rounded-full bg-surface-sunken">
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500"
          style={{ width: `${width}%`, backgroundColor: STATUS_META[status].hex }}
        />
        {/* target marker at 100% attainment */}
        <div className="absolute inset-y-0 left-[83.33%] w-px bg-ink-faint/60" />
      </div>
      <span className="num w-11 text-right text-xs tabular-nums text-ink-muted">
        {attainment.toFixed(0)}%
      </span>
    </div>
  );
}
