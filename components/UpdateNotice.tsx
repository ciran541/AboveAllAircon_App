"use client";

/**
 * "The app was updated" for tabs left open across a deploy. It only offers:
 * reloading by itself could throw away something half-typed.
 */

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";

const CURRENT = process.env.BUILD_ID;
const CHECK_EVERY_MS = 10 * 60_000;

export default function UpdateNotice() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!CURRENT || ready) return;
    let stopped = false;
    const check = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        const { id } = await res.json();
        if (!stopped && id && id !== CURRENT) setReady(true);
      } catch {
        // Offline or mid-deploy: the next check will do.
      }
    };
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [ready]);

  if (!ready) return null;
  return (
    <div role="status" className="fixed top-4 left-1/2 z-[1900] flex -translate-x-1/2 items-center gap-4 rounded-xl border border-line bg-surface py-2 pr-2 pl-4 text-sm text-ink shadow-lift">
      <span>The app was updated. Refresh when you&apos;re ready.</span>
      <Button size="sm" variant="primary" onClick={() => window.location.reload()}>Refresh</Button>
    </div>
  );
}
