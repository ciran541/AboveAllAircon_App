"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";
import { Spinner } from "@/components/ui/Button";
import TimePicker from "@/components/TimePicker";
import { dateForCustomer, friendlyDateTime } from "@/lib/friendlyDate";

type Kind = "text" | "textarea" | "number" | "money" | "select";

const CONTROL =
  "w-full rounded-[10px] border border-brand bg-surface px-3 text-sm text-ink ring-3 ring-brand/15 focus:outline-none";

/** "Saving…" → "Saved ✓" beside a label, so every autosave is visible. */
function SaveState({ state }: { state: "idle" | "saving" | "saved" }) {
  if (state === "saving") return <span className="flex items-center gap-1 text-xs text-ink-muted"><Spinner className="size-3" /> Saving…</span>;
  if (state === "saved") return <span className="text-xs font-medium text-good">Saved ✓</span>;
  return null;
}

function useSaveState() {
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const run = async (save: () => Promise<boolean>) => {
    setState("saving");
    const ok = await save();
    setState(ok ? "saved" : "idle");
    if (ok) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), 1600);
    }
    return ok;
  };
  return [state, run] as const;
}

/**
 * A value you click to change. Text saves on Enter or when you click away;
 * Escape puts it back. Long text and addresses get explicit Save / Cancel.
 */
export function EditableField({
  label,
  value,
  display,
  placeholder = "Add",
  kind = "text",
  options,
  explicit = kind === "textarea",
  inputProps,
  extras,
  onSave,
  className,
}: {
  label: string;
  /** The raw value as text, for editing. */
  value: string;
  /** How it reads when not editing (defaults to the value itself). */
  display?: ReactNode;
  /** Shown, muted, when there is no value. */
  placeholder?: string;
  kind?: Kind;
  options?: { value: string; label: string }[];
  /** Show Save / Cancel instead of saving on blur. */
  explicit?: boolean;
  inputProps?: Record<string, unknown>;
  /** Extra controls under the editor, given a way to set the draft (e.g. postal lookup). */
  extras?: (setDraft: (v: string) => void) => ReactNode;
  /** Return true when saved; on false the editor stays open. */
  onSave: (next: string) => Promise<boolean>;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [state, run] = useSaveState();
  const empty = value.trim() === "";

  const start = () => {
    setDraft(value);
    setEditing(true);
  };
  const cancel = () => {
    setDraft(value);
    setEditing(false);
  };
  const commit = async (next = draft) => {
    // Enter starts a save; clicking away before it finishes must not start a second.
    if (state === "saving") return;
    if (next === value) {
      setEditing(false);
      return;
    }
    const ok = await run(() => onSave(next));
    if (ok) setEditing(false);
  };

  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    } else if (e.key === "Enter" && kind !== "textarea") {
      e.preventDefault();
      void commit();
    } else if (e.key === "Enter" && kind === "textarea" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void commit();
    }
  };

  const blur = explicit ? undefined : () => void commit();

  return (
    <div className={cn("group flex flex-col gap-1", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        <SaveState state={state} />
      </div>

      {editing ? (
        <div className="flex flex-col gap-2">
          {kind === "select" ? (
            <select
              autoFocus
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                void commit(e.target.value);
              }}
              onBlur={() => setEditing(false)}
              onKeyDown={keys}
              className={cn(CONTROL, "h-10 cursor-pointer")}
            >
              {options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : kind === "textarea" ? (
            <textarea
              autoFocus
              rows={4}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={blur}
              onKeyDown={keys}
              className={cn(CONTROL, "py-2 leading-relaxed")}
              {...inputProps}
            />
          ) : (
            <input
              autoFocus
              type={kind === "money" || kind === "number" ? "number" : "text"}
              step={kind === "money" ? "0.01" : undefined}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={blur}
              onKeyDown={keys}
              className={cn(CONTROL, "h-10", (kind === "money" || kind === "number") && "tabular-nums")}
              {...inputProps}
            />
          )}
          {extras?.(setDraft)}
          {explicit && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void commit()}
                disabled={state === "saving"}
                className="h-8 rounded-lg bg-brand px-3 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                Save
              </button>
              <button type="button" onClick={cancel} className="h-8 rounded-lg px-3 text-[13px] font-medium text-ink-soft hover:bg-surface-muted">
                Cancel
              </button>
              {kind === "textarea" && <span className="ml-auto text-[11px] text-ink-muted">Ctrl+Enter to save</span>}
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={start}
          title={`Change ${label.toLowerCase()}`}
          className={cn(
            "-mx-2 flex min-h-9 items-start justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface-muted",
            kind === "textarea" && "whitespace-pre-wrap",
            empty ? "text-ink-muted" : "text-ink"
          )}
        >
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{empty ? placeholder : display ?? value}</span>
          <PencilIcon />
        </button>
      )}
    </div>
  );
}

/**
 * A date + time pair (site visit, installation, second visit). Shown the way
 * people say it ("Tomorrow, 2pm"); edited with explicit Save so changing the
 * date doesn't save before the time is set.
 */
export function SlotField({
  label,
  date,
  time,
  accent,
  emptyText = "Not booked",
  onSave,
}: {
  label: string;
  date: string | null;
  time: string | null;
  accent: string;
  emptyText?: string;
  onSave: (next: { date: string | null; time: string | null }) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [d, setD] = useState(date ?? "");
  const [t, setT] = useState(time ?? "");
  const [state, run] = useSaveState();

  const save = async (next: { date: string | null; time: string | null }) => {
    const ok = await run(() => onSave(next));
    if (ok) setEditing(false);
  };

  const spoken = friendlyDateTime(date, time);

  return (
    <div className="flex flex-col gap-1 border-l-[3px] pl-3" style={{ borderColor: accent }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        <SaveState state={state} />
      </div>
      {editing ? (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <input
              autoFocus
              type="date"
              value={d}
              onChange={(e) => setD(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
              aria-label={`${label} date`}
              className={cn(CONTROL, "h-10")}
            />
            <TimePicker value={t} onChange={setT} />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void save({ date: d || null, time: d ? t || null : null })}
              disabled={state === "saving"}
              className="h-8 rounded-lg bg-brand px-3 text-[13px] font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className="h-8 rounded-lg px-3 text-[13px] font-medium text-ink-soft hover:bg-surface-muted">
              Cancel
            </button>
            {date && (
              <button
                type="button"
                onClick={() => void save({ date: null, time: null })}
                className="ml-auto h-8 rounded-lg px-3 text-[13px] font-medium text-bad hover:bg-bad-soft"
              >
                Remove date
              </button>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setD(date ?? "");
            setT(time ?? "");
            setEditing(true);
          }}
          title={`Change ${label.toLowerCase()}`}
          className="group -mx-2 flex min-h-9 items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-surface-muted"
        >
          <span className="min-w-0">
            <span className={cn("block text-sm", spoken ? "font-medium text-ink" : "text-ink-muted")}>{spoken ?? emptyText}</span>
            {/* "Tomorrow" and "Fri" get their actual date underneath; "Wed 9 Dec" already has it. */}
            {spoken && !/\d{1,2} [A-Z]/.test(spoken) && (
              <span className="block text-xs text-ink-muted">{dateForCustomer(date)?.replace(/^on |^\w+ \(|\)$/g, "")}</span>
            )}
          </span>
          <PencilIcon />
        </button>
      )}
    </div>
  );
}

function PencilIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="mt-0.5 shrink-0 text-ink-muted opacity-0 transition-opacity group-hover:opacity-100"
    >
      <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}
