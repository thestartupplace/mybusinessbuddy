"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, X, XCircle } from "lucide-react";
import { useDashboard } from "@/components/providers/DashboardProvider";

export function Toasts() {
  const { toasts, dismissToast } = useDashboard();

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const Icon = toast.tone === "success" ? CheckCircle2 : XCircle;
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-2.5 shadow-pop"
            >
              <Icon
                className={
                  toast.tone === "success"
                    ? "h-4 w-4 text-emerald-500"
                    : "h-4 w-4 text-red-500"
                }
              />
              <span className="text-xs font-medium">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss"
                className="focus-ring -mr-1 ml-1 grid h-6 w-6 place-items-center rounded-md text-ink-faint transition hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
