"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getStageDisplay } from "@/lib/constants";
import { cn } from "@/components/ui/cn";

type Result =
  | { kind: "action"; id: string; label: string; hint?: string; href: string }
  | { kind: "job"; id: string; label: string; hint: string; href: string };

const PAGES: { label: string; href: string; keywords: string }[] = [
  { label: "Today", href: "/dashboard/overview", keywords: "dashboard home overview" },
  { label: "Jobs", href: "/dashboard/jobs", keywords: "pipeline board" },
  { label: "Calendar", href: "/dashboard/calendar", keywords: "schedule week" },
  { label: "Alerts", href: "/dashboard/alerts", keywords: "inbox problems sync log" },
  { label: "Inventory", href: "/dashboard/inventory", keywords: "stock materials" },
  { label: "Salary", href: "/dashboard/salary", keywords: "payslips workers ot bonus" },
  { label: "Analytics", href: "/dashboard/analytics", keywords: "reports revenue" },
  { label: "Team accounts", href: "/dashboard/users", keywords: "users logins staff admin members" },
];

/** Characters that are syntax inside a PostgREST or() filter. */
const cleanTerm = (value: string) => value.replace(/[,()%*\\]/g, " ").replace(/\s+/g, " ").trim();

/**
 * Ctrl+K (⌘K on a Mac) from anywhere: find a job by name, phone or address,
 * or jump to a page. Arrow keys move, Enter opens, Esc closes.
 */
export default function CommandPalette({ isAdmin }: { isAdmin: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [jobs, setJobs] = useState<Result[]>([]);
  const [searching, setSearching] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global shortcut. Also listens for a custom event so a button can open it.
  // Opening always starts fresh.
  useEffect(() => {
    const openFresh = () => {
      setQuery("");
      setJobs([]);
      setActive(0);
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => {
          if (!v) {
            setQuery("");
            setJobs([]);
            setActive(0);
          }
          return !v;
        });
      }
    };
    const onOpen = openFresh;
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-command-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-command-palette", onOpen);
    };
  }, []);


  // Job search, debounced.
  const term = cleanTerm(query);
  useEffect(() => {
    if (!open || !isAdmin || term.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      const { data } = await createClient()
        .from("jobs")
        .select("id, customer_name, customer_phone, customer_address, stage, service_type")
        .or(["customer_name", "customer_phone", "customer_address"].map((c) => `${c}.ilike.%${term}%`).join(","))
        .order("created_at", { ascending: false })
        .limit(8);
      if (cancelled) return;
      setSearching(false);
      setJobs(
        ((data ?? []) as any[]).map((j) => ({
          kind: "job" as const,
          id: j.id,
          label: j.customer_name || "No name yet",
          hint: [getStageDisplay(j.stage), j.customer_phone, j.customer_address].filter(Boolean).join(" · "),
          href: `/dashboard/jobs/${j.id}`,
        }))
      );
      setActive(0);
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term, open, isAdmin]);

  const results = useMemo<Result[]>(() => {
    const lower = query.trim().toLowerCase();
    const actions: Result[] = [
      ...(isAdmin ? [{ kind: "action" as const, id: "new-job", label: "New job", hint: "N", href: "/dashboard/jobs?new=1" }] : []),
      ...PAGES.filter((p) => isAdmin || p.href === "/dashboard/salary").map((p) => ({
        kind: "action" as const,
        id: p.href,
        label: `Go to ${p.label}`,
        href: p.href,
        keywords: p.keywords,
      })),
    ].filter((a: any) => !lower || a.label.toLowerCase().includes(lower) || a.keywords?.includes(lower));
    // Jobs first when searching: that's almost always what's wanted.
    return term.length >= 2 ? [...jobs, ...actions] : actions;
  }, [query, term, jobs, isAdmin]);

  const go = (result: Result | undefined) => {
    if (!result) return;
    setOpen(false);
    router.push(result.href);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1500] flex items-start justify-center bg-ink/30 px-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div role="dialog" aria-modal="true" aria-label="Search and jump" className="w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-lift">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" className="shrink-0 text-ink-muted" aria-hidden="true">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input
            ref={inputRef}
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              else if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); go(results[active]); }
            }}
            placeholder={isAdmin ? "Find a job by name, phone or address…" : "Go to…"}
            aria-label="Search"
            className="h-14 flex-1 bg-transparent text-[15px] text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[11px] text-ink-muted">Esc</kbd>
        </div>

        <ul className="scroll-quiet max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {results.map((r, i) => (
            <li key={`${r.kind}-${r.id}`} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => go(r)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left",
                  i === active ? "bg-surface-muted" : "hover:bg-surface-muted/60"
                )}
              >
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-lg text-xs",
                    r.kind === "job" ? "bg-brand-soft text-brand" : "bg-surface-muted text-ink-muted"
                  )}
                  aria-hidden="true"
                >
                  {r.kind === "job" ? "J" : "→"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{r.label}</span>
                  {r.hint && r.kind === "job" && <span className="block truncate text-xs text-ink-muted">{r.hint}</span>}
                </span>
                {r.kind === "action" && r.hint && (
                  <kbd className="rounded-md border border-line px-1.5 py-0.5 text-[11px] text-ink-muted">{r.hint}</kbd>
                )}
              </button>
            </li>
          ))}
          {results.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-ink-muted">
              {searching ? "Searching…" : term.length >= 2 ? `No jobs match “${query.trim()}”.` : "Nothing matches."}
            </li>
          )}
        </ul>

        <div className="flex items-center gap-4 border-t border-line bg-canvas/60 px-4 py-2 text-[11px] text-ink-muted">
          <span><kbd className="font-sans">↑↓</kbd> move</span>
          <span><kbd className="font-sans">Enter</kbd> open</span>
          {isAdmin && <span className="ml-auto">On the Jobs page: <kbd className="font-sans">N</kbd> new job · <kbd className="font-sans">/</kbd> search</span>}
        </div>
      </div>
    </div>
  );
}
