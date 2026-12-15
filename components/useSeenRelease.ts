"use client";

import { useCallback, useSyncExternalStore } from "react";

const CHANGED = "whats-new-seen";
const keyFor = (userId: string) => `whats-new:${userId}`;

/**
 * The last guide seen on this browser by this account. Kept in the browser
 * rather than on the account because some logins are shared: on a second
 * person's computer the guide should still appear.
 */
export function useSeenRelease(userId: string) {
  const seen = useSyncExternalStore(
    (notify) => {
      window.addEventListener(CHANGED, notify);
      window.addEventListener("storage", notify);
      return () => {
        window.removeEventListener(CHANGED, notify);
        window.removeEventListener("storage", notify);
      };
    },
    () => {
      try {
        return localStorage.getItem(keyFor(userId)) ?? "";
      } catch {
        return null; // storage blocked: never nag on every page load
      }
    },
    () => null // the server can't know, so it assumes nothing is new
  );
  const markSeen = useCallback(
    (releaseId: string) => {
      try {
        localStorage.setItem(keyFor(userId), releaseId);
      } catch {}
      window.dispatchEvent(new Event(CHANGED));
    },
    [userId]
  );
  /** null = unknown; treat as seen. */
  return { seen, markSeen };
}
