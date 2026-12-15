"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "./cn";

type ToastTone = "success" | "error" | "info";

/** A button on the note, e.g. Undo. Clicking it runs onClick and closes the note. */
export type ToastAction = { label: string; onClick: () => void };
export type ToastOptions = {
  action?: ToastAction;
  /** Milliseconds before it closes on its own. */
  duration?: number;
  /** Runs when the note closes without its action being clicked. */
  onExpire?: () => void;
};

type Toast = { id: number; tone: ToastTone; message: ReactNode; action?: ToastAction };

type ToastApi = {
  success: (message: ReactNode, options?: ToastOptions) => void;
  error: (message: ReactNode, options?: ToastOptions) => void;
  info: (message: ReactNode, options?: ToastOptions) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

/**
 * Small notes in the corner instead of browser alert() boxes: they don't
 * block the page, and they go away on their own.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  // Expiry callbacks live outside state so closing a note never re-renders twice.
  const expiries = useRef(new Map<number, { timer: ReturnType<typeof setTimeout>; onExpire?: () => void }>());

  const close = useCallback((id: number, runExpire: boolean) => {
    const entry = expiries.current.get(id);
    if (entry) {
      clearTimeout(entry.timer);
      expiries.current.delete(id);
      if (runExpire) entry.onExpire?.();
    }
    setToasts((all) => all.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (tone: ToastTone, message: ReactNode, options: ToastOptions = {}) => {
      const id = nextId.current++;
      setToasts((all) => {
        // Only four on screen; an older note pushed off still counts as expired.
        const kept = all.slice(-3);
        for (const dropped of all.slice(0, Math.max(0, all.length - 3))) {
          const entry = expiries.current.get(dropped.id);
          if (entry) {
            clearTimeout(entry.timer);
            expiries.current.delete(dropped.id);
            queueMicrotask(() => entry.onExpire?.());
          }
        }
        return [...kept, { id, tone, message, action: options.action }];
      });
      // Errors and undoable notes stay longer: they usually need reading or acting on.
      const duration = options.duration ?? (tone === "error" || options.action ? 7000 : 3500);
      const timer = setTimeout(() => close(id, true), duration);
      expiries.current.set(id, { timer, onExpire: options.onExpire });
    },
    [close]
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (m, o) => push("success", m, o),
      error: (m, o) => push("error", m, o),
      info: (m, o) => push("info", m, o),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed right-5 bottom-5 z-[2000] flex w-[min(380px,calc(100vw-40px))] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={cn(
              "pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface px-4 py-3 text-sm text-ink shadow-lift",
              "animate-[toast-in_180ms_ease-out]",
              t.tone === "success" && "border-good/25",
              t.tone === "error" && "border-bad/30",
              t.tone === "info" && "border-line"
            )}
          >
            <span
              className={cn(
                "mt-1.5 size-2 shrink-0 rounded-full",
                t.tone === "success" && "bg-good",
                t.tone === "error" && "bg-bad",
                t.tone === "info" && "bg-brand"
              )}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 leading-snug">{t.message}</div>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action!.onClick();
                  close(t.id, false);
                }}
                className="-my-0.5 shrink-0 rounded-md px-2 py-0.5 text-[13px] font-semibold text-brand transition-colors hover:bg-brand-soft"
              >
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => close(t.id, true)}
              aria-label="Dismiss"
              className="-mr-1 text-ink-muted transition-colors hover:text-ink"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Falls back to alert() outside a provider, so a missing provider never swallows an error. */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (api) return api;
  const show = (m: ReactNode) => window.alert(typeof m === "string" ? m : "Done");
  return { success: show, error: show, info: show };
}
