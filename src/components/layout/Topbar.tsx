"use client";

import { Bell, Command, Download, Moon, Search, Sun, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/format";

export function Topbar({
  search,
  onSearchChange,
  periodLabel,
  onExport,
  onImport,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  periodLabel: string;
  onExport?: () => void;
  onImport?: (file: File) => void;
}) {
  const [dark, setDark] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ⌘K / Ctrl-K focuses search — the hint in the field is not decorative.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const stored =
      typeof window !== "undefined" ? localStorage.getItem("pt-theme") : null;
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const next = stored ? stored === "dark" : prefersDark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
  }, []);

  function toggleTheme() {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem("pt-theme", next ? "dark" : "light");
      } catch {
        /* storage unavailable — theme still applies for this session */
      }
      return next;
    });
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-surface-border bg-surface-raised/85 px-4 backdrop-blur-md sm:px-6">
      <div className="relative flex-1 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
        <input
          ref={searchRef}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search KPIs, teams, owners…"
          aria-label="Search KPIs"
          className="focus-ring h-10 w-full rounded-xl border border-surface-border bg-surface-sunken pl-9 pr-16 text-sm text-ink placeholder:text-ink-faint"
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-md border border-surface-border bg-surface-raised px-1.5 py-0.5 text-[10px] font-medium text-ink-faint sm:flex">
          <Command className="h-3 w-3" />K
        </kbd>
      </div>

      <span className="hidden rounded-lg border border-surface-border bg-surface-sunken px-2.5 py-1.5 text-xs font-medium text-ink-muted md:inline-flex">
        {periodLabel}
      </span>

      <div className="ml-auto flex items-center gap-1.5">
        <IconButton
          label="Import report"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="h-[18px] w-[18px]" />
        </IconButton>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          aria-label="Upload performance report CSV"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImport?.(file);
            e.target.value = "";
          }}
        />
        <IconButton label="Export report" onClick={onExport}>
          <Download className="h-[18px] w-[18px]" />
        </IconButton>
        <IconButton label="Notifications">
          <Bell className="h-[18px] w-[18px]" />
          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-under ring-2 ring-surface-raised" />
        </IconButton>
        <IconButton
          label={dark ? "Switch to light mode" : "Switch to dark mode"}
          onClick={toggleTheme}
        >
          {dark ? (
            <Sun className="h-[18px] w-[18px]" />
          ) : (
            <Moon className="h-[18px] w-[18px]" />
          )}
        </IconButton>
        <div className="ml-1.5 flex items-center gap-2.5 border-l border-surface-border pl-3">
          <div className="hidden text-right sm:block">
            <p className="text-xs font-semibold leading-tight">Adaeze Okafor</p>
            <p className="text-[11px] leading-tight text-ink-faint">
              Head of Sales
            </p>
          </div>
          <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500 text-xs font-semibold text-white">
            AO
          </div>
        </div>
      </div>
    </header>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "focus-ring relative grid h-9 w-9 place-items-center rounded-xl text-ink-muted transition",
        "hover:bg-surface-sunken hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
