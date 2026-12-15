"use client";

import { useEffect, useState } from "react";
import { cn } from "@/components/ui/cn";

type Address = { label: string; postal: string };

/**
 * Type a 6-digit postal code, pick the address. The unit number (#08-123)
 * isn't in OneMap, so the picked address goes into the address field for the
 * user to add it.
 */
export default function PostalLookup({ onPick, className }: { onPick: (address: string) => void; className?: string }) {
  const [postal, setPostal] = useState("");
  // The answer for one particular code; anything else in the box is "not looked up yet".
  const [answer, setAnswer] = useState<{ for: string; addresses?: Address[]; error?: string } | null>(null);

  const complete = /^\d{6}$/.test(postal);
  const current = answer && answer.for === postal ? answer : null;
  const loading = complete && !current;
  const results = current?.addresses ?? null;

  useEffect(() => {
    if (!complete) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/address?postal=${postal}`);
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setAnswer({ for: postal, error: body.error || "Lookup failed. Type the address instead." });
          return;
        }
        const addresses = (body.addresses ?? []) as Address[];
        if (addresses.length === 1) onPick(addresses[0].label);
        setAnswer({ for: postal, addresses });
      } catch {
        if (!cancelled) setAnswer({ for: postal, error: "Couldn't reach the lookup. Type the address instead." });
      }
    })();
    return () => {
      cancelled = true;
    };
    // onPick is a fresh closure each render; the lookup should only re-run for a new code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postal, complete]);

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center gap-2">
        <input
          value={postal}
          onChange={(e) => setPostal(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          placeholder="Postal code"
          aria-label="Postal code — fills in the address"
          className="h-9 w-32 rounded-[10px] border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:ring-3 focus:ring-brand/15 focus:outline-none"
        />
        <span className="text-xs text-ink-muted">
          {loading
            ? "Looking up…"
            : current?.error
              ? current.error
              : results && results.length === 1
                ? "Filled in. Add the unit number."
                : results && results.length === 0
                  ? "No address found for that code."
                  : "Type a postal code to fill the address."}
        </span>
      </div>
      {results && results.length > 1 && (
        <div className="flex flex-col gap-1">
          {results.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => onPick(a.label)}
              className="rounded-lg border border-line bg-surface px-3 py-1.5 text-left text-[13px] text-ink-soft hover:border-brand/40 hover:bg-brand-soft hover:text-ink"
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
