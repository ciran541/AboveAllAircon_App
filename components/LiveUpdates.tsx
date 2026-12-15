"use client";

/**
 * Keeps job pages current while other people work. Listens to job_activity
 * (one row per change), reloads the page's data in place, and says what
 * happened when it's worth knowing. Nothing typed or open is lost: a refresh
 * only brings new data.
 *
 * If the connection drops, the page still works exactly as before, and
 * catches up when the connection or the tab comes back.
 */

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ui/Toast";
import { affectsPage, describeActivity, isLivePage, type ActivityRow } from "@/lib/liveUpdates";

/** Changes this close together become one refresh and one note. */
const GATHER_MS = 600;
/** Away longer than this, refresh on return: a sleeping tab may have missed changes. */
const STALE_AFTER_MS = 60_000;

export default function LiveUpdates({ userId }: { userId: string }) {
  const router = useRouter();
  const toast = useToast();
  const pathname = usePathname();
  // The subscription outlives page changes, so it reads these when needed.
  const latest = useRef({ router, toast, pathname });
  useEffect(() => {
    latest.current = { router, toast, pathname };
  });

  useEffect(() => {
    const supabase = createClient();
    const names = new Map<string, string | null>();
    let rows: ActivityRow[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let stopped = false;
    let dragging = false;
    let refreshOwed = false;
    let dropped = false;
    let hiddenAt = 0;

    /** Refreshes now, or as soon as it wouldn't pull a card out of someone's hand. */
    const refresh = () => {
      if (!isLivePage(latest.current.pathname)) return;
      if (dragging || document.hidden) {
        refreshOwed = true;
        return;
      }
      refreshOwed = false;
      latest.current.router.refresh();
    };

    const nameOf = async (id: string | null) => {
      if (!id) return null;
      if (!names.has(id)) {
        const { data } = await supabase.from("profiles").select("full_name").eq("id", id).maybeSingle();
        names.set(id, (data as any)?.full_name ?? null);
      }
      return names.get(id) ?? null;
    };

    const flush = async () => {
      timer = null;
      const batch = rows;
      rows = [];
      const { pathname: page, toast: notes } = latest.current;
      if (batch.some((r) => affectsPage(page, r.job_id))) refresh();

      const others = batch.filter((r) => r.actor_id !== userId);
      if (others.length === 0) return;
      const jobNames = new Map<string, string | null>();
      const { data } = await supabase.from("jobs").select("id, customer_name").in("id", [...new Set(others.map((r) => r.job_id))]);
      for (const j of (data ?? []) as any[]) jobNames.set(j.id, j.customer_name);

      const said: { text: string; jobId: string; deleted: boolean }[] = [];
      for (const r of others) {
        const text = describeActivity(r, { me: userId, pathname: page, actorName: await nameOf(r.actor_id), jobName: jobNames.get(r.job_id) ?? null });
        if (text) said.push({ text, jobId: r.job_id, deleted: r.action === "deleted" });
      }
      if (stopped) return;
      if (said.length > 3) {
        notes.info(`${said.length} jobs were just updated by others.`);
        return;
      }
      for (const s of said) {
        const here = latest.current.pathname === `/dashboard/jobs/${s.jobId}`;
        notes.info(s.text, s.deleted || here ? undefined : { action: { label: "Open", onClick: () => latest.current.router.push(`/dashboard/jobs/${s.jobId}`) } });
      }
    };

    const onRow = (row: ActivityRow) => {
      rows.push(row);
      timer ??= setTimeout(() => void flush(), GATHER_MS);
    };

    (async () => {
      // Row-level security applies to the feed, so it needs the signed-in
      // session before it subscribes; without it nothing would ever arrive.
      await supabase.realtime.setAuth();
      if (stopped) return;
      channel = supabase
        .channel("job-activity")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "job_activity" }, (p) => onRow(p.new as ActivityRow))
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            if (dropped) refresh(); // whatever happened while we weren't listening
            dropped = false;
          } else if (!stopped) {
            dropped = true;
          }
        });
    })().catch((err) => console.error("[live] could not start:", err));

    const onDragStart = () => { dragging = true; };
    const onDragStop = () => {
      dragging = false;
      if (refreshOwed) refresh();
    };
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
      } else if (refreshOwed || Date.now() - hiddenAt > STALE_AFTER_MS) {
        refresh();
      }
    };
    window.addEventListener("dragstart", onDragStart);
    window.addEventListener("dragend", onDragStop);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (channel) void supabase.removeChannel(channel);
      window.removeEventListener("dragstart", onDragStart);
      window.removeEventListener("dragend", onDragStop);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [userId]);

  return null;
}
