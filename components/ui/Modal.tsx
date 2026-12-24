"use client";

import { useEffect, useEffectEvent, useId, useRef, type ReactNode } from "react";
import { cn } from "./cn";

/**
 * A centred dialog. Closes on Escape and on a click outside the panel, and
 * returns focus to whatever was focused before it opened.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  footer,
  size = "md",
  tone = "default",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** "danger" tints the header for destructive confirmations. */
  tone?: "default" | "danger";
  children?: ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  // Callers pass a new onClose on every render. If the effect below followed it,
  // each letter typed in a form would move focus out of the box being typed in.
  const close = useEffectEvent(() => onClose());

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    // Leaves a field with autoFocus alone.
    if (!panelRef.current?.contains(previouslyFocused)) panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-ink/40 p-5 backdrop-blur-[3px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-surface shadow-lift outline-none",
          size === "sm" && "max-w-md",
          size === "md" && "max-w-xl",
          size === "lg" && "max-w-3xl"
        )}
      >
        <div className={cn("flex items-start justify-between gap-4 border-b border-line px-6 py-5", tone === "danger" && "bg-bad-soft/60")}>
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold tracking-tight text-ink">
              {title}
            </h2>
            {description && <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 grid size-8 shrink-0 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        {children && <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>}
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-canvas/60 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}
