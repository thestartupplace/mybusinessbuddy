"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUp,
  CheckCircle2,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Markdown } from "@/components/agent/Markdown";
import { useDashboard } from "@/components/providers/DashboardProvider";
import { suggestQuestions } from "@/lib/agent/answer";
import { generateInsights, generateSummary } from "@/lib/agent/insights";
import { cn } from "@/lib/format";
import type { AgentInsight, AgentMessage } from "@/lib/types";

const SEVERITY = {
  critical: {
    icon: AlertTriangle,
    ring: "ring-red-500/25",
    bg: "bg-red-500/[0.07]",
    text: "text-red-600 dark:text-red-400",
    label: "Critical",
  },
  warning: {
    icon: AlertTriangle,
    ring: "ring-amber-500/25",
    bg: "bg-amber-500/[0.07]",
    text: "text-amber-600 dark:text-amber-400",
    label: "Watch",
  },
  positive: {
    icon: TrendingUp,
    ring: "ring-emerald-500/25",
    bg: "bg-emerald-500/[0.07]",
    text: "text-emerald-600 dark:text-emerald-400",
    label: "Good",
  },
  info: {
    icon: Info,
    ring: "ring-surface-border",
    bg: "bg-surface-sunken",
    text: "text-ink-muted",
    label: "Note",
  },
} as const;

export function AgentPanel({ onClose }: { onClose: () => void }) {
  const { all, visible, filters, setFilters } = useDashboard();
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Insights are pure functions of the view — computed locally, so the panel is
  // useful instantly and keeps working with no network.
  const insights = useMemo(() => generateInsights(visible), [visible]);
  const suggestions = useMemo(() => suggestQuestions(visible), [visible]);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    return () => previouslyFocused?.focus?.();
  }, []);

  // Keep Tab inside the panel while it is open.
  useEffect(() => {
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'button, textarea, input, [href], [tabindex]:not([tabindex="-1"])',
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
    };
    window.addEventListener("keydown", onTab);
    return () => window.removeEventListener("keydown", onTab);
  }, []);

  // Follow the conversation, but don't scroll past the insights on first open.
  useEffect(() => {
    if (messages.length === 0) return;
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, busy]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function ask(question: string) {
    const trimmed = question.trim();
    if (!trimmed || busy) return;

    const userMessage: AgentMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((m) => [...m, userMessage]);
    setDraft("");
    setBusy(true);
    setNote(null);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, filters }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);

      setMessages((m) => [
        ...m,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.answer,
          createdAt: new Date().toISOString(),
          citations: data.citations ?? [],
          source: data.source,
        },
      ]);
      if (data.note) setNote(data.note);
    } catch (error) {
      setMessages((m) => [
        ...m,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            error instanceof Error
              ? `I couldn't reach the insights service: ${error.message}. The dashboard numbers are unaffected — try again in a moment.`
              : "Something went wrong reaching the insights service.",
          createdAt: new Date().toISOString(),
          source: "rules",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function summarise() {
    const summary = generateSummary(visible, filters);
    setMessages((m) => [
      ...m,
      {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: summary,
        createdAt: new Date().toISOString(),
        citations: visible.slice(0, 6).map((k) => k.id),
        source: "rules",
      },
    ]);
  }

  // Look up in the full set — a citation stays readable after the view narrows.
  const citationName = (id: string) => all.find((k) => k.id === id)?.name ?? id;

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-40 bg-slate-950/30 backdrop-blur-[2px] lg:hidden"
      />
      <motion.aside
        ref={panelRef}
        role="dialog"
        aria-modal="false"
        aria-label="AI Performance Insights Agent"
        initial={{ x: 40, opacity: 0, scale: 0.98 }}
        animate={{ x: 0, opacity: 1, scale: 1 }}
        exit={{ x: 40, opacity: 0, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
        className="fixed bottom-4 right-4 top-4 z-50 flex w-[min(100vw-2rem,420px)] flex-col overflow-hidden rounded-2xl border border-surface-border bg-surface-raised shadow-pop sm:bottom-6 sm:right-6 sm:top-6"
      >
        <header className="flex items-center gap-2.5 border-b border-surface-border px-4 py-3">
          <div className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold tracking-tight">Performance Insights</p>
            <p className="truncate text-[11px] text-ink-faint">
              Reading {visible.length} KPI{visible.length === 1 ? "" : "s"} in the current view
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMessages([])}
            title="Clear conversation"
            aria-label="Clear conversation"
            className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-ink-faint transition hover:bg-surface-sunken hover:text-ink"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close agent"
            className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-ink-muted transition hover:bg-surface-sunken hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                Automated insights
              </h3>
              <button
                type="button"
                onClick={summarise}
                className="focus-ring rounded-md px-1.5 py-0.5 text-[11px] font-medium text-brand-600 transition hover:bg-brand-500/10 dark:text-brand-300"
              >
                Summarise period
              </button>
            </div>
            <div className="space-y-2">
              {insights.length === 0 && (
                <p className="rounded-xl border border-surface-border bg-surface-sunken p-3 text-xs text-ink-muted">
                  No KPIs in view — clear a filter and I'll analyse the set.
                </p>
              )}
              {insights.map((insight) => (
                <InsightCard
                  key={insight.id}
                  insight={insight}
                  onFocus={(id) =>
                    setFilters({ search: citationName(id), status: "all" })
                  }
                  nameOf={citationName}
                />
              ))}
            </div>
          </section>

          {messages.length > 0 && (
            <section className="space-y-3 border-t border-surface-border pt-4">
              {messages.map((message) =>
                message.role === "user" ? (
                  <div key={message.id} className="flex justify-end">
                    <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-brand-600 px-3.5 py-2 text-[13px] text-white">
                      {message.content}
                    </p>
                  </div>
                ) : (
                  <div key={message.id} className="space-y-2">
                    <Markdown text={message.content} />
                    {message.citations && message.citations.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {message.citations.slice(0, 6).map((id) => (
                          <button
                            key={id}
                            type="button"
                            data-citation={id}
                            title={`Filter the dashboard to ${citationName(id)}`}
                            onClick={() => setFilters({ search: citationName(id) })}
                            className="focus-ring rounded-md bg-surface-sunken px-2 py-0.5 text-[10.5px] font-medium text-ink-muted transition hover:text-ink"
                          >
                            {citationName(id)}
                          </button>
                        ))}
                      </div>
                    )}
                    {message.source && (
                      <p className="text-[10.5px] text-ink-faint">
                        {message.source === "llm"
                          ? "Written by Claude from the live dashboard state"
                          : "Answered by the deterministic insight engine"}
                      </p>
                    )}
                  </div>
                ),
              )}
              {busy && (
                <div className="flex items-center gap-2 text-xs text-ink-faint">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Reading the current view…
                </div>
              )}
            </section>
          )}

          {note && (
            <p className="rounded-lg border border-surface-border bg-surface-sunken px-3 py-2 text-[11px] text-ink-faint">
              {note}
            </p>
          )}
        </div>

        <div className="border-t border-surface-border p-3">
          {/* One scrollable line: on a phone, wrapped chips ate half the panel. */}
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                disabled={busy}
                onClick={() => ask(suggestion)}
                className="focus-ring shrink-0 whitespace-nowrap rounded-full border border-surface-border px-2.5 py-1 text-[11px] text-ink-muted transition hover:border-brand-500/40 hover:text-ink disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(draft);
            }}
            className="relative"
          >
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  ask(draft);
                }
              }}
              rows={2}
              maxLength={500}
              placeholder="Ask about the KPIs on screen…"
              className="focus-ring w-full resize-none rounded-xl border border-surface-border bg-surface-sunken py-2.5 pl-3 pr-11 text-[13px] placeholder:text-ink-faint"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              aria-label="Send question"
              className={cn(
                "absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-lg transition",
                busy || !draft.trim()
                  ? "cursor-not-allowed bg-surface-border text-ink-faint"
                  : "bg-brand-600 text-white hover:brightness-110",
              )}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      </motion.aside>
    </>
  );
}

function InsightCard({
  insight,
  onFocus,
  nameOf,
}: {
  insight: AgentInsight;
  onFocus: (id: string) => void;
  nameOf: (id: string) => string;
}) {
  const meta = SEVERITY[insight.severity];
  const Icon = insight.severity === "positive" ? TrendingUp : meta.icon;
  const [open, setOpen] = useState(insight.severity === "critical");

  return (
    <div className={cn("rounded-xl p-3 ring-1 ring-inset", meta.bg, meta.ring)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="focus-ring flex w-full items-start gap-2.5 text-left"
      >
        <Icon className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", meta.text)} />
        <span className="flex-1 text-[12.5px] font-semibold leading-snug text-ink">
          {insight.title}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <p className="mt-1.5 pl-6 text-[12px] leading-relaxed text-ink-muted">
              {insight.detail}
            </p>
            {insight.action && (
              <p className={cn("mt-1.5 pl-6 text-[12px] font-medium", meta.text)}>
                → {insight.action}
              </p>
            )}
            {insight.kpiIds.length > 0 && insight.kpiIds.length <= 3 && (
              <div className="mt-2 flex flex-wrap gap-1.5 pl-6">
                {insight.kpiIds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    data-citation={id}
                    title={`Filter the dashboard to ${nameOf(id)}`}
                    onClick={() => onFocus(id)}
                    className="focus-ring rounded-md bg-surface-raised px-2 py-0.5 text-[10.5px] font-medium text-ink-muted ring-1 ring-inset ring-surface-border transition hover:text-ink"
                  >
                    {nameOf(id)}
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export { CheckCircle2 };
