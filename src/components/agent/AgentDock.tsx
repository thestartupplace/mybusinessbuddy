"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { AgentPanel } from "@/components/agent/AgentPanel";
import { useDashboard } from "@/components/providers/DashboardProvider";
import { generateInsights } from "@/lib/agent/insights";

export function AgentDock() {
  const { visible } = useDashboard();
  const [open, setOpen] = useState(false);

  // Badge the launcher with the number of things worth escalating right now.
  const urgent = generateInsights(visible).filter(
    (i) => i.severity === "critical",
  ).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <AnimatePresence>{open && <AgentPanel onClose={() => setOpen(false)} />}</AnimatePresence>

      <AnimatePresence>
        {!open && (
          <motion.button
            type="button"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            onClick={() => setOpen(true)}
            title="Performance Insights Agent (⌘J)"
            aria-label="Open the Performance Insights Agent"
            className="focus-ring fixed bottom-6 right-6 z-40 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-violet-600 text-white shadow-pop transition hover:brightness-110"
          >
            <Sparkles className="h-6 w-6" />
            {urgent > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-surface-base">
                {urgent}
              </span>
            )}
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
}
