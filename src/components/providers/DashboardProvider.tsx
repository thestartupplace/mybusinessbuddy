"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { KpiPatch, Snapshot } from "@/lib/repository";
import {
  DEFAULT_FILTERS,
  filtersFromQuery,
  filtersToQuery,
  selectAllInsights,
  selectFiltered,
  selectSummary,
  selectTrendSeries,
  type Summary,
  type TrendPoint,
} from "@/lib/selectors";
import type { Filters, Kpi, KpiInsight } from "@/lib/types";

/* ---------------- reducer ---------------- */

interface State {
  kpis: Kpi[];
  filters: Filters;
  readAt: string;
}

type Action =
  | { type: "filters/patch"; patch: Partial<Filters> }
  | { type: "filters/reset" }
  | { type: "kpi/replace"; kpi: Kpi }
  | { type: "kpis/set"; kpis: Kpi[]; readAt: string };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "filters/patch": {
      const filters = { ...state.filters, ...action.patch };
      // Changing department invalidates a team selection beneath it.
      if (action.patch.departmentId && !action.patch.teamId) filters.teamId = "all";
      return { ...state, filters };
    }
    case "filters/reset":
      return { ...state, filters: { ...DEFAULT_FILTERS } };
    case "kpi/replace":
      return {
        ...state,
        kpis: state.kpis.map((k) => (k.id === action.kpi.id ? action.kpi : k)),
      };
    case "kpis/set":
      return { ...state, kpis: action.kpis, readAt: action.readAt };
    default:
      return state;
  }
}

/* ---------------- toasts ---------------- */

export interface Toast {
  id: number;
  tone: "success" | "error";
  message: string;
}

/* ---------------- context ---------------- */

interface DashboardValue {
  snapshot: Snapshot;
  filters: Filters;
  all: KpiInsight[];
  visible: KpiInsight[];
  summary: Summary;
  trend: TrendPoint[];
  readAt: string;
  pendingId: string | null;
  toasts: Toast[];
  dismissToast: (id: number) => void;
  setFilters: (patch: Partial<Filters>) => void;
  resetFilters: () => void;
  /** Optimistic write-through to the API; rolls back and toasts on failure. */
  updateKpi: (id: string, patch: KpiPatch) => Promise<boolean>;
  refresh: () => Promise<void>;
}

const DashboardContext = createContext<DashboardValue | null>(null);

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx)
    throw new Error("useDashboard must be used inside <DashboardProvider>");
  return ctx;
}

/* ---------------- provider ---------------- */

export function DashboardProvider({
  snapshot,
  children,
}: {
  snapshot: Snapshot;
  children: ReactNode;
}) {
  const [state, dispatch] = useReducer(reducer, {
    kpis: snapshot.kpis,
    filters: { ...DEFAULT_FILTERS },
    readAt: snapshot.readAt,
  });
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastSeq = useRef(0);
  const hydrated = useRef(false);

  /* Read filters out of the URL once on mount so links are shareable. */
  useEffect(() => {
    const query = window.location.search.slice(1);
    if (query) dispatch({ type: "filters/patch", patch: filtersFromQuery(query) });
    hydrated.current = true;
  }, []);

  /* Mirror filters back into the URL without adding history entries. */
  useEffect(() => {
    if (!hydrated.current) return;
    const query = filtersToQuery(state.filters);
    const url = query ? `${window.location.pathname}?${query}` : window.location.pathname;
    window.history.replaceState(null, "", url);
  }, [state.filters]);

  const pushToast = useCallback((tone: Toast["tone"], message: string) => {
    const id = ++toastSeq.current;
    setToasts((t) => [...t, { id, tone, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const dismissToast = useCallback(
    (id: number) => setToasts((t) => t.filter((x) => x.id !== id)),
    [],
  );

  const setFilters = useCallback(
    (patch: Partial<Filters>) => dispatch({ type: "filters/patch", patch }),
    [],
  );
  const resetFilters = useCallback(() => dispatch({ type: "filters/reset" }), []);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/kpis", { cache: "no-store" });
    if (!res.ok) return;
    const fresh: Snapshot = await res.json();
    dispatch({ type: "kpis/set", kpis: fresh.kpis, readAt: fresh.readAt });
  }, []);

  const updateKpi = useCallback(
    async (id: string, patch: KpiPatch) => {
      const before = state.kpis.find((k) => k.id === id);
      if (!before) return false;

      // Optimistic: apply locally with the same rules the repository uses, so
      // the table and charts move the instant the user hits save.
      const optimistic: Kpi = { ...before, history: [...before.history] };
      if (patch.actual !== undefined) {
        optimistic.actual = patch.actual;
        const last = optimistic.history[optimistic.history.length - 1];
        optimistic.history[optimistic.history.length - 1] = {
          ...last,
          actual: patch.actual,
        };
      }
      if (patch.target !== undefined) {
        optimistic.target = patch.target;
        optimistic.history = optimistic.history.map((p) => ({
          ...p,
          target: patch.target!,
        }));
      }
      if (patch.notes !== undefined) {
        const trimmed = (patch.notes ?? "").trim();
        optimistic.notes = trimmed.length ? trimmed : undefined;
      }
      optimistic.updatedAt = new Date().toISOString();

      dispatch({ type: "kpi/replace", kpi: optimistic });
      setPendingId(id);

      try {
        const res = await fetch(`/api/kpis/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? `Request failed (${res.status})`);
        }
        const saved: Kpi = await res.json();
        dispatch({ type: "kpi/replace", kpi: saved });
        pushToast("success", `${saved.name} updated`);
        return true;
      } catch (error) {
        dispatch({ type: "kpi/replace", kpi: before }); // roll back
        pushToast(
          "error",
          error instanceof Error ? error.message : "Could not save the change",
        );
        return false;
      } finally {
        setPendingId(null);
      }
    },
    [state.kpis, pushToast],
  );

  const all = useMemo(
    () =>
      selectAllInsights(
        { ...snapshot, kpis: state.kpis },
        state.filters.timeframe,
      ),
    [snapshot, state.kpis, state.filters.timeframe],
  );
  const visible = useMemo(
    () => selectFiltered(all, state.filters),
    [all, state.filters],
  );
  const summary = useMemo(() => selectSummary(visible), [visible]);
  const trend = useMemo(
    () => selectTrendSeries(visible, state.filters.periods),
    [visible, state.filters.periods],
  );

  const value = useMemo<DashboardValue>(
    () => ({
      snapshot,
      filters: state.filters,
      all,
      visible,
      summary,
      trend,
      readAt: state.readAt,
      pendingId,
      toasts,
      dismissToast,
      setFilters,
      resetFilters,
      updateKpi,
      refresh,
    }),
    [
      snapshot,
      state.filters,
      state.readAt,
      all,
      visible,
      summary,
      trend,
      pendingId,
      toasts,
      dismissToast,
      setFilters,
      resetFilters,
      updateKpi,
      refresh,
    ],
  );

  return (
    <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>
  );
}
