"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDashboard } from "@/components/providers/DashboardProvider";
import { StatusPill } from "@/components/ui/StatusPill";
import { cn, formatValue } from "@/lib/format";
import { attainmentOf, statusOf } from "@/lib/metrics";
import type { KpiInsight } from "@/lib/types";

const UNIT_HINT: Record<KpiInsight["unit"], string> = {
  currency: "₦",
  percent: "%",
  days: "days",
  hours: "hours",
  score: "pts",
  number: "count",
};

export function EditKpiDrawer({
  kpi,
  onClose,
}: {
  kpi: KpiInsight | null;
  onClose: () => void;
}) {
  // Keyed remount per KPI so the form initialises during render rather than in
  // an effect. Seeding state from an effect meant a keystroke landing between
  // first paint and the effect was silently overwritten by the seeded value.
  return (
    <AnimatePresence>
      {kpi && <DrawerBody key={kpi.id} kpi={kpi} onClose={onClose} />}
    </AnimatePresence>
  );
}

function DrawerBody({
  kpi,
  onClose,
}: {
  kpi: KpiInsight;
  onClose: () => void;
}) {
  const { updateKpi, pendingId } = useDashboard();
  const [actual, setActual] = useState(() => String(kpi.actual));
  const [target, setTarget] = useState(() => String(kpi.target));
  const [notes, setNotes] = useState(() => kpi.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const firstField = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const t = setTimeout(() => firstField.current?.select(), 80);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      // Modal: keep Tab inside the drawer.
      if (e.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), textarea, input, [href], [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  const nextActual = Number(actual);
  const nextTarget = Number(target);
  const valid =
    Number.isFinite(nextActual) && Number.isFinite(nextTarget) && nextTarget > 0;

  // Live preview of what saving would do to the status.
  const preview = valid
    ? attainmentOf({
        actual: nextActual,
        target: nextTarget,
        direction: kpi.direction,
      })
    : kpi.attainment;
  const previewStatus = statusOf(preview);
  const saving = pendingId === kpi.id;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) {
      setError("Enter a numeric actual and a target greater than zero.");
      return;
    }
    const ok = await updateKpi(kpi.id, {
      actual: nextActual,
      target: nextTarget,
      notes: notes.trim() ? notes : null,
    });
    if (ok) onClose();
  }

  return (
    <>
      <motion.div
        key="scrim"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-[2px]"
      />
      <motion.aside
        ref={panelRef}
        key="panel"
        role="dialog"
        aria-modal="true"
        aria-label={`Update ${kpi.name}`}
        initial={{ x: 420, opacity: 0.6 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 420, opacity: 0 }}
        transition={{ type: "spring", stiffness: 340, damping: 34 }}
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[420px] flex-col border-l border-surface-border bg-surface-raised shadow-pop"
      >
        <header className="flex items-start justify-between gap-3 border-b border-surface-border px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wide text-ink-faint">
              {kpi.teamName} · {kpi.category}
            </p>
            <h2 className="truncate text-base font-semibold tracking-tight">
              {kpi.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-muted transition hover:bg-surface-sunken hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form onSubmit={onSubmit} className="flex flex-1 flex-col overflow-y-auto">
          <div className="space-y-4 p-5">
            <p className="text-xs text-ink-muted">{kpi.description}</p>

            <Field
              label="Actual"
              hint={UNIT_HINT[kpi.unit]}
              value={actual}
              onChange={setActual}
              inputRef={firstField}
            />
            <Field
              label="Target"
              hint={UNIT_HINT[kpi.unit]}
              value={target}
              onChange={setTarget}
            />

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-muted">
                Context note
              </span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                maxLength={400}
                placeholder="Why is this metric moving? The agent reads this too."
                className="focus-ring w-full resize-none rounded-xl border border-surface-border bg-surface-sunken px-3 py-2 text-sm placeholder:text-ink-faint"
              />
              <span className="mt-1 block text-right text-[11px] text-ink-faint">
                {notes.length}/400
              </span>
            </label>

            <div className="rounded-xl border border-surface-border bg-surface-sunken p-4">
              <p className="text-[11px] uppercase tracking-wide text-ink-faint">
                After saving
              </p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div>
                  <p className="num text-2xl font-semibold leading-none">
                    {preview.toFixed(1)}%
                  </p>
                  <p className="mt-1 text-[11px] text-ink-faint">
                    was {kpi.attainment.toFixed(1)}% ·{" "}
                    {valid ? formatValue(nextActual, kpi.unit) : "—"} of{" "}
                    {valid ? formatValue(nextTarget, kpi.unit) : "—"}
                  </p>
                </div>
                <StatusPill status={previewStatus} />
              </div>
              <p className="mt-3 text-[11px] text-ink-faint">
                {kpi.direction === "up"
                  ? "Higher is better — attainment is actual ÷ target."
                  : "Lower is better — attainment is target ÷ actual."}
              </p>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-300"
              >
                {error}
              </p>
            )}
          </div>

          <footer className="mt-auto flex items-center gap-2 border-t border-surface-border p-4">
            <button
              type="button"
              onClick={onClose}
              className="focus-ring h-10 flex-1 rounded-xl border border-surface-border text-sm font-medium text-ink-muted transition hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !valid}
              className={cn(
                "focus-ring inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-semibold text-white transition",
                saving || !valid
                  ? "cursor-not-allowed opacity-60"
                  : "hover:brightness-110",
              )}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? "Saving…" : "Save changes"}
            </button>
          </footer>
        </form>
      </motion.aside>
    </>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
  inputRef,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  inputRef?: React.RefObject<HTMLInputElement>;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-muted">{label}</span>
      <div className="relative">
        <input
          ref={inputRef}
          type="number"
          step="any"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="focus-ring num h-10 w-full rounded-xl border border-surface-border bg-surface-sunken pl-3 pr-14 text-sm"
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-ink-faint">
          {hint}
        </span>
      </div>
    </label>
  );
}
