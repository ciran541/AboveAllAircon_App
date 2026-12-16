"use client";

/**
 * The guide after an update: offers itself once, then walks through the
 * changes pointing at the real buttons. Content lives in lib/releases.ts.
 */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/components/ui/cn";
import { useSeenRelease } from "@/components/useSeenRelease";
import { guideSince, type Release } from "@/lib/releases";

/** Let the page settle first, so the offer doesn't land mid-click. */
const OFFER_AFTER_MS = 1200;
/** How long to wait for a step's target after opening its page. */
const FIND_FOR_MS = 4000;
const CARD_W = 340;
const GAP = 14;
const EDGE = 16;

type Box = { top: number; left: number; width: number; height: number };

function findTarget(selector: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const r = el.getBoundingClientRect();
    // Skips hidden elements and the closed sidebar parked off a small screen.
    if (r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth) return el;
  }
  return null;
}

/** Beside the target when there's room, else below or above; always on screen. */
function placeCard(box: Box, cardH: number): { top: number; left: number } {
  const { innerWidth: W, innerHeight: H } = window;
  const clamp = (v: number, max: number) => Math.max(EDGE, Math.min(v, max - EDGE));
  const right = box.left + box.width + GAP;
  if (box.width < W / 3 && right + CARD_W <= W - EDGE) return { top: clamp(box.top, H - cardH), left: right };
  const left = clamp(box.left, W - CARD_W);
  const below = box.top + box.height + GAP;
  if (below + cardH <= H - EDGE) return { top: below, left };
  return { top: clamp(box.top - cardH - GAP, H - cardH), left };
}

export default function WhatsNew({ userId, releases }: { userId: string; releases: Release[] }) {
  const { seen, markSeen } = useSeenRelease(userId);
  const release = guideSince(seen ?? "", releases)!;
  const [offering, setOffering] = useState(false);
  // Holds its own guide: another tab finishing it must not change this one halfway.
  const [tour, setTour] = useState<{ guide: Release; step: number } | null>(null);

  // Offer once, unless something else already has the person's attention.
  useEffect(() => {
    if (seen === null || seen === release.id) return;
    const timer = setTimeout(() => {
      if (!document.querySelector("[role=dialog]")) setOffering(true);
    }, OFFER_AFTER_MS);
    return () => clearTimeout(timer);
  }, [seen, release.id]);

  useEffect(() => {
    const open = () => {
      setOffering(false);
      setTour({ guide: guideSince(seen ?? "", releases)!, step: 0 });
    };
    window.addEventListener("open-whats-new", open);
    return () => window.removeEventListener("open-whats-new", open);
  }, [seen, releases]);

  // Answering either way counts as seen; the sidebar keeps it within reach.
  const decline = useCallback(() => {
    setOffering(false);
    markSeen(release.id);
  }, [markSeen, release.id]);
  const finish = useCallback(() => {
    setTour(null);
    markSeen(release.id);
  }, [markSeen, release.id]);

  if (tour) return <Tour release={tour.guide} index={tour.step} onMove={(step) => setTour({ ...tour, step })} onClose={finish} />;
  // A single change is said in full right here, with nothing to walk through.
  const short = release.steps.length === 1;

  return (
    <Modal
      open={offering}
      onClose={decline}
      size="sm"
      title={release.title}
      description={release.intro}
      footer={
        short ? <Button variant="primary" onClick={decline}>Got it</Button> : <>
          <Button onClick={decline}>Not now</Button>
          <Button variant="primary" onClick={() => { setOffering(false); setTour({ guide: release, step: 0 }); }}>Show me</Button>
        </>
      }
    />
  );
}

function Tour({ release, index, onMove, onClose }: { release: Release; index: number; onMove: (i: number) => void; onClose: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const titleId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const step = release.steps[index];
  const last = index === release.steps.length - 1;
  // Where the target is, for one particular step; null box = show in the middle.
  const [found, setFound] = useState<{ index: number; box: Box | null; cardH: number } | null>(null);
  const here = found?.index === index ? found : null;
  const ready = here !== null;
  const onPage = !step.page || pathname === step.page;

  useEffect(() => {
    if (!onPage) router.push(step.page!);
  }, [onPage, step.page, router]);

  // Find the target, keep the highlight on it as things move.
  useEffect(() => {
    if (!onPage) return;
    let frame = 0;
    let scrolled = false;
    const started = Date.now();
    const track = () => {
      const el = step.target ? findTarget(step.target) : null;
      if (el && !scrolled) {
        scrolled = true;
        el.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      const r = el?.getBoundingClientRect();
      const box = r ? { top: r.top, left: r.left, width: r.width, height: Math.min(r.height, window.innerHeight - r.top - EDGE) } : null;
      if (box || !step.target || Date.now() - started > FIND_FOR_MS) {
        const next = { index, box, cardH: cardRef.current?.offsetHeight ?? 220 };
        setFound((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      }
      if (step.target) frame = requestAnimationFrame(track);
    };
    frame = requestAnimationFrame(track);
    return () => cancelAnimationFrame(frame);
  }, [index, onPage, step.target]);

  useEffect(() => {
    if (ready) cardRef.current?.focus({ preventScroll: true });
  }, [ready, index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && !last) onMove(index + 1);
      else if (e.key === "ArrowLeft" && index > 0) onMove(index - 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, last, onMove, onClose]);

  const box = here?.box ?? null;
  const position = box ? placeCard(box, here!.cardH) : null;

  return (
    // Covers the page so a stray click can't move a job mid-guide.
    <div className={cn("fixed inset-0 z-[1800]", !box && "grid place-items-center bg-ink/45 p-4")}>
      {box && (
        <div
          aria-hidden="true"
          className="absolute rounded-xl ring-2 ring-brand transition-all duration-200 motion-reduce:transition-none"
          style={{ top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12, boxShadow: "0 0 0 9999px rgb(31 27 22 / 0.45)" }}
        />
      )}
      {here && (
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={cn("w-[340px] max-w-[calc(100vw-32px)] rounded-2xl bg-surface p-5 shadow-lift outline-none", box && "absolute")}
          style={position ?? undefined}
        >
          <p className="text-xs text-ink-muted">{index + 1} of {release.steps.length}</p>
          <h2 id={titleId} className="mt-1 text-base font-semibold text-ink">{step.title}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{step.body}</p>
          <div className="mt-4 flex items-center gap-2">
            {!last && <Button size="sm" variant="ghost" onClick={onClose} className="-ml-3">Skip</Button>}
            <span className="flex-1" />
            {index > 0 && <Button size="sm" onClick={() => onMove(index - 1)}>Back</Button>}
            <Button size="sm" variant="primary" onClick={() => (last ? onClose() : onMove(index + 1))}>{last ? "Done" : "Next"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
