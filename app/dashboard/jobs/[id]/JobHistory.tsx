"use client";

import { useState } from "react";
import { cn } from "@/components/ui/cn";
import {
  fieldLabel,
  formatValue,
  isNamedField,
  CALENDAR_SLOT_LABELS,
  CALENDAR_OP_LABELS,
} from "@/lib/activityLabels";

export type TimelineEntry =
  | {
      kind: "activity";
      id: string;
      at: string;
      actorName: string | null;
      action: string;
      changes: { field: string; from: unknown; to: unknown }[];
    }
  | {
      kind: "calendar";
      id: string;
      at: string;
      eventType: string | null;
      operation: string;
      success: boolean;
      error: string | null;
    };

const PREVIEW = 6;

function when(at: string) {
  return new Date(at).toLocaleString("en-SG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function Dot({ tone }: { tone: "brand" | "good" | "bad" | "muted" }) {
  return (
    <span
      className={cn(
        "mt-1.5 size-2 shrink-0 rounded-full",
        tone === "brand" && "bg-brand",
        tone === "good" && "bg-good",
        tone === "bad" && "bg-bad",
        tone === "muted" && "bg-line-strong"
      )}
      aria-hidden="true"
    />
  );
}

/** One entry: what a person changed, or what we told Google Calendar. */
function Row({ entry }: { entry: TimelineEntry }) {
  if (entry.kind === "calendar") {
    const slot = entry.eventType ? CALENDAR_SLOT_LABELS[entry.eventType] ?? entry.eventType : null;
    const label = CALENDAR_OP_LABELS[entry.operation] ?? entry.operation;
    return (
      <li className="flex gap-3 py-2.5">
        <Dot tone={entry.success ? "muted" : "bad"} />
        <div className="min-w-0 flex-1">
          <p className={cn("text-[13px]", entry.success ? "text-ink-soft" : "font-medium text-bad")}>
            {label}
            {slot ? ` (${slot.toLowerCase()})` : ""}
            {!entry.success && ", failed"}
          </p>
          {entry.error && (
            <p className="mt-0.5 text-xs break-words text-bad">
              {entry.error.length > 200 ? `${entry.error.slice(0, 200)}…` : entry.error}
            </p>
          )}
          <p className="mt-0.5 text-xs text-ink-muted">{when(entry.at)}</p>
        </div>
      </li>
    );
  }

  const named = entry.changes.filter((c) => isNamedField(c.field));
  const otherCount = entry.changes.length - named.length;
  const title =
    entry.action === "created" ? "Job created" : entry.action === "deleted" ? "Job deleted" : "Updated";

  return (
    <li className="flex gap-3 py-2.5">
      <Dot tone={entry.action === "created" ? "good" : entry.action === "deleted" ? "bad" : "brand"} />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-ink">
          {title}
          {entry.actorName ? <span className="font-normal text-ink-muted"> by {entry.actorName}</span> : null}
        </p>
        {named.map((c) => (
          <p key={c.field} className="mt-0.5 text-xs text-ink-soft [overflow-wrap:anywhere]">
            {fieldLabel(c.field)}:{" "}
            {c.from === null || c.from === undefined || c.from === "" ? (
              <span className="font-medium text-ink">{formatValue(c.field, c.to)}</span>
            ) : (
              <>
                <span className="text-ink-muted line-through decoration-ink-muted/40">{formatValue(c.field, c.from)}</span>
                {" → "}
                <span className="font-medium text-ink">{formatValue(c.field, c.to)}</span>
              </>
            )}
          </p>
        ))}
        {otherCount > 0 && (
          <p className="mt-0.5 text-xs text-ink-muted">and {otherCount} other field{otherCount === 1 ? "" : "s"}</p>
        )}
        <p className="mt-0.5 text-xs text-ink-muted">{when(entry.at)}</p>
      </div>
    </li>
  );
}

export default function JobHistory({ entries }: { entries: TimelineEntry[] }) {
  const [all, setAll] = useState(false);
  if (entries.length === 0) {
    return <p className="px-5 pb-5 text-[13px] text-ink-muted">Nothing recorded yet. Changes will show up here.</p>;
  }
  const visible = all ? entries : entries.slice(0, PREVIEW);
  return (
    <div className="px-5 pb-4">
      <ul className="divide-y divide-line/70">
        {visible.map((entry) => <Row key={`${entry.kind}-${entry.id}`} entry={entry} />)}
      </ul>
      {entries.length > PREVIEW && (
        <button type="button" onClick={() => setAll(!all)} className="mt-1 text-[13px] font-medium text-brand hover:text-brand-hover">
          {all ? "Show less" : `Show all ${entries.length}`}
        </button>
      )}
    </div>
  );
}
