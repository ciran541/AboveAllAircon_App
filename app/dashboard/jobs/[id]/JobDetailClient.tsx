"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { Field, Input, Select } from "@/components/ui/Field";
import { cn } from "@/components/ui/cn";
import { SiteVisitModal, QuotationModal, WhatsAppTemplateModal, ConfirmJobModal, SecondVisitModal, CompleteJobModal } from "@/components/StageModals";
import {
  updateJobFields,
  deleteJob as deleteJobAction,
  updateJobStage,
  retrySync,
  getJobSyncStatus,
  resolveCalendarRemoval,
  closeJobsAsLost,
} from "@/app/actions/jobActions";
import { logJobMaterial, removeJobMaterial } from "@/app/actions/inventoryActions";
import { formatForStorage } from "@/lib/phone";
import { AC_BRANDS } from "@/lib/brands";
import { dateForCustomer, friendlyDateTime, friendlyDay } from "@/lib/friendlyDate";
import { todayInBusinessTz } from "@/lib/appointments";
import { balanceOf } from "@/lib/messageTemplates";
import { JOB_STAGES as STAGES, getStageDisplay, getStageDB, UNIT_TYPES, LEAD_SOURCES, LOSS_REASONS, getSourceDisplay } from "@/lib/constants";
import { CALENDAR_SLOT_LABELS } from "@/lib/activityLabels";
import PostalLookup from "@/components/PostalLookup";
import WhatsAppComposer from "@/components/WhatsAppComposer";
import { STAGE_DOT, formatMoney } from "../jobDates";
import { createQuoteLink } from "@/app/actions/quoteActions";
import { quoteUrl, type QuoteLinkInput, type QuoteLinkState } from "@/lib/onlineQuote";
import type { QuoteSummary } from "@/app/services/quoteService";
import { EditableField, SlotField } from "./EditableField";
import JobHistory, { type TimelineEntry } from "./JobHistory";

// The invoice preview carries the whole PDF renderer (~1.5 MB). It loads on
// first open instead of with every job page.
const InvoicePreviewModal = dynamic(() => import("@/components/InvoicePreviewModal"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-[1200] grid place-items-center bg-ink/40 font-medium text-white">Preparing document…</div>
  ),
});

const SYNC_LABELS: Record<string, string> = {
  calendar: "Google Calendar",
  sheets: "Sheets backup",
  meta_lead: "Ad agency leads sheet",
};

/**
 * A slot that is off the calendar on purpose: someone deleted its event in
 * Google Calendar, and the app took that as the decision rather than putting it
 * back. Only shown while it still applies to the slot's current date.
 */
type CalendarRemoval = {
  eventType: "site_visit" | "job" | "second_visit";
  slotDate: string;
  detectedAt: string;
};

const MATERIAL_STAGES = ["Job Scheduled", "First Visit", "Completed"];

export default function JobDetailClient({
  initialJob,
  initialMaterials,
  initialSyncIssues,
  initialTimeline = [],
  initialCalendarRemovals = [],
  initialQuote = null,
}: {
  initialJob: any;
  initialMaterials: any[];
  staffProfiles?: any[];
  initialSyncIssues: { id: string; integration: string; status: string; last_error: string | null }[];
  initialTimeline?: TimelineEntry[];
  initialCalendarRemovals?: CalendarRemoval[];
  /** The live online quote link, if one was sent. */
  initialQuote?: QuoteSummary | null;
}) {
  const [job, setJob] = useState(initialJob);
  const toast = useToast();
  const router = useRouter();

  const [materials, setMaterials] = useState(initialMaterials);
  const [loading, setLoading] = useState(false);
  const [syncIssues, setSyncIssues] = useState(initialSyncIssues);
  const [retryingSync, setRetryingSync] = useState<string | null>(null);
  const [calendarPending, setCalendarPending] = useState(false);
  const [calendarRemovals, setCalendarRemovals] = useState(initialCalendarRemovals);
  const [restoringSlot, setRestoringSlot] = useState<string | null>(null);

  // Fresh data from the server (a refresh, or someone else's change) replaces
  // what this page is showing. Anything half-typed lives in its own field.
  const [shownFrom, setShownFrom] = useState(initialJob);
  if (shownFrom !== initialJob) {
    setShownFrom(initialJob);
    setJob(initialJob);
    setMaterials(initialMaterials);
    setSyncIssues(initialSyncIssues);
    setCalendarRemovals(initialCalendarRemovals);
  }

  // Panels and dialogs
  const [showWhatsAppComposer, setShowWhatsAppComposer] = useState(false);
  const [showSiteVisitModal, setShowSiteVisitModal] = useState(false);
  const [showQuotationModal, setShowQuotationModal] = useState(false);
  const [showConfirmJobModal, setShowConfirmJobModal] = useState(false);
  const [showWhatsAppTemplate, setShowWhatsAppTemplate] = useState(false);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [documentMode, setDocumentMode] = useState<"invoice" | "quotation" | "receipt">("invoice");
  const [showSecondVisitModal, setShowSecondVisitModal] = useState(false);
  const [showCompleteJobModal, setShowCompleteJobModal] = useState(false);
  const [targetStage, setTargetStage] = useState<string>("");
  const [whatsappText, setWhatsappText] = useState("");
  const [quoteLink, setQuoteLink] = useState<QuoteLinkState | null>(null);
  // The server's copy; refreshed with the page after anything changes it.
  const quote = initialQuote;
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showLost, setShowLost] = useState(false);
  const [lostReason, setLostReason] = useState<string>(LOSS_REASONS[0]);
  const [lostOther, setLostOther] = useState("");
  const [closing, setClosing] = useState(false);

  // Materials
  const [inventory, setInventory] = useState<any[]>([]);
  const [selectedItem, setSelectedItem] = useState("");
  const [useQty, setUseQty] = useState("");
  const [matLoading, setMatLoading] = useState(false);

  const normalizedStage = getStageDisplay(job.stage);
  const stageIndex = STAGES.indexOf(normalizedStage as any);
  const isClosed = !!job.status && job.status !== "open";
  const canLogMaterials = MATERIAL_STAGES.includes(normalizedStage);

  useEffect(() => {
    if (!canLogMaterials) return;
    createClient()
      .from("inventory_items")
      .select("id, name, unit, stock_quantity, unit_cost, unit_price")
      .order("name")
      .then(({ data }) => { if (data) setInventory(data); });
  }, [canLogMaterials]);

  /**
   * Folds the calendar result a save just returned into the same banner that
   * shows server-detected issues, so there's one place to look. A clean result
   * also clears a stale calendar banner; a pending one is checked once more.
   */
  const applySyncOutcome = (result: { calendarError?: string; calendarPending?: boolean }) => {
    setCalendarPending(Boolean(result.calendarPending));
    setSyncIssues((prev) => {
      const others = prev.filter((i) => i.integration !== "calendar");
      if (result.calendarError) {
        return [...others, { id: "live-calendar", integration: "calendar", status: "failed", last_error: result.calendarError }];
      }
      return result.calendarPending ? prev : others;
    });

    if (result.calendarPending) {
      window.setTimeout(async () => {
        try {
          const status = await getJobSyncStatus(job.id);
          if (status.pending) return;
          setCalendarPending(false);
          setSyncIssues((prev) => {
            const others = prev.filter((i) => i.integration !== "calendar");
            return status.calendarError
              ? [...others, { id: "live-calendar", integration: "calendar", status: "failed", last_error: status.calendarError }]
              : others;
          });
        } catch {
          setCalendarPending(false);
        }
      }, 3500);
    }
  };

  /** Saves some fields (the click-to-edit path). True when it worked. */
  const saveFields = async (updates: Record<string, any>): Promise<boolean> => {
    const result = await updateJobFields(job.id, updates);
    if (result.error || !result.data) {
      toast.error(`Couldn't save: ${result.error ?? "unknown error"}`);
      return false;
    }
    setJob((prev: any) => ({ ...prev, ...result.data }));
    applySyncOutcome(result);
    // A new price makes a sent quote link out of date; show that straight away.
    if (quote && ["quoted_amount", "cv_redeemed", "cv_amount"].some((f) => f in updates)) router.refresh();
    return true;
  };

  const handleRestoreSlot = async (removal: CalendarRemoval) => {
    setRestoringSlot(removal.eventType);
    const result = await resolveCalendarRemoval(job.id, removal.eventType, "restore");
    setRestoringSlot(null);
    if (result?.error) {
      toast.error(`Couldn't put it back on the calendar: ${result.error}`);
      return;
    }
    setCalendarRemovals((prev) => prev.filter((r) => r.eventType !== removal.eventType));
    router.refresh();
  };

  const handleRetrySync = async (integration: string) => {
    setRetryingSync(integration);
    const result = await retrySync(job.id, integration as any);
    if (result.error) {
      setSyncIssues((prev) => prev.map((issue) => (issue.integration === integration ? { ...issue, last_error: result.error! } : issue)));
      toast.error(`${SYNC_LABELS[integration] ?? integration} is still failing: ${result.error}`);
    } else {
      setSyncIssues((prev) => prev.filter((issue) => issue.integration !== integration));
      toast.success(`${SYNC_LABELS[integration] ?? integration} is up to date again.`);
    }
    setRetryingSync(null);
  };

  // ── Stage changes (with Undo) ───────────────────────────────────────────────
  const advanceStage = async (newStage: string, extraFields?: Record<string, any>) => {
    const dbStage = getStageDB(newStage);
    const updates = { stage: dbStage, ...extraFields };
    const oldJob = { ...job };
    const revert = Object.fromEntries(Object.keys(updates).map((k) => [k, oldJob[k] ?? null]));

    setJob((prev: any) => ({ ...prev, ...updates }));
    setLoading(true);
    const result = await updateJobFields(job.id, updates);
    setLoading(false);

    if (result.error) {
      toast.error(`Couldn't save the stage change: ${result.error}`);
      setJob(oldJob);
      return;
    }
    if (result.data) setJob((prev: any) => ({ ...prev, ...result.data }));
    applySyncOutcome(result);
    if (oldJob.stage !== dbStage) {
      toast.success(`Moved to ${getStageDisplay(dbStage)}.`, {
        action: {
          label: "Undo",
          onClick: async () => {
            if (await saveFields(revert)) toast.info(`Back to ${getStageDisplay(oldJob.stage)}.`);
          },
        },
      });
    }
  };

  const handleSiteVisitSubmit = async (updates: any) => {
    await advanceStage("Site Visit Scheduled", updates);
    setShowSiteVisitModal(false);
  };

  const handleQuotationSubmit = async (updates: any, wpText: string, link: QuoteLinkInput) => {
    const oldJob = { ...job };
    const finalUpdates = { stage: "Quotation Sent", ...updates };

    // Show the message straight away; the save finishes behind it.
    setJob((prev: any) => ({ ...prev, ...finalUpdates }));
    setWhatsappText(wpText);
    setQuoteLink({ state: "loading" });
    setShowQuotationModal(false);
    setShowWhatsAppTemplate(true);

    setLoading(true);
    const result = await updateJobStage(job.id, "Quotation Sent", updates);
    if (result.error) {
      toast.error(`Couldn't save the quotation: ${result.error}`);
      setJob(oldJob);
      setShowWhatsAppTemplate(false);
      setShowQuotationModal(true);
    } else {
      applySyncOutcome(result);
      // The link copies what's saved on the job, so it comes after the save.
      const created = await createQuoteLink(job.id, link).catch(() => null);
      setQuoteLink(created?.quote
        ? { state: "ready", url: quoteUrl(created.quote.token, window.location.origin) }
        : { state: "failed", error: created?.error ?? "The online link couldn't be created." });
      router.refresh();
    }
    setLoading(false);
  };

  const handleConfirmJobSubmit = async (updates: any) => {
    // Advance to "Job Scheduled" from an earlier stage, otherwise just update.
    const currentIdx = STAGES.indexOf(normalizedStage as any);
    const targetIdx = STAGES.indexOf("Job Scheduled");
    await advanceStage(currentIdx < targetIdx ? "Job Scheduled" : normalizedStage, updates);
    setShowConfirmJobModal(false);
  };

  const handleSecondVisitSubmit = async (updates: any) => {
    await advanceStage("Second Visit", updates);
    setShowSecondVisitModal(false);
  };

  const handleCompleteJobSubmit = async (updates: any) => {
    // Marked fully paid → straight to Completed.
    await advanceStage(updates.payment_status === "Paid" ? "Completed" : "Job Done (Payment Pending)", updates);
    setShowCompleteJobModal(false);
  };

  const copyQuoteLink = async () => {
    if (!quote) return;
    try {
      await navigator.clipboard.writeText(quoteUrl(quote.token, window.location.origin));
      toast.success("Link copied. Paste it into the customer's chat.");
    } catch {
      toast.error("Couldn't copy the link.");
    }
  };

  const openComplete = (stage: string) => {
    setTargetStage(stage);
    setShowCompleteJobModal(true);
  };

  // ── Lost / reopen / delete ─────────────────────────────────────────────────
  const markLost = async () => {
    const reason = lostReason === "Other" ? lostOther.trim() : lostReason;
    if (!reason) {
      toast.error("Please say why it didn't go ahead.");
      return;
    }
    setClosing(true);
    const result = await closeJobsAsLost([job.id], reason);
    setClosing(false);
    if (result.error || result.failed.length) {
      toast.error(result.error ?? result.failed[0]?.error ?? "Couldn't mark it as lost.");
      return;
    }
    setShowLost(false);
    toast.success("Marked as lost.");
    router.refresh();
  };

  const reopen = async () => {
    if (await saveFields({ status: "open", loss_reason: null, closed_at: null })) {
      toast.success("Job reopened. Add new dates if it's going ahead.");
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    const result = await deleteJobAction(job.id);
    setDeleting(false);
    if (result.error) {
      toast.error(`Couldn't delete the job: ${result.error}`);
      return;
    }
    toast.success(`Deleted the job for ${job.customer_name || "this customer"}.`);
    router.push("/dashboard/jobs");
  };

  // ── Materials (remove has Undo) ─────────────────────────────────────────────
  const handleAddMaterial = async () => {
    if (!selectedItem || !useQty) return;
    const qty = parseInt(useQty);
    if (isNaN(qty) || qty <= 0) return;
    const item = inventory.find((i) => i.id === selectedItem);
    if (!item) return;
    if (item.stock_quantity < qty) {
      toast.error(`Not enough stock: only ${item.stock_quantity} ${item.unit} left.`);
      return;
    }
    setMatLoading(true);
    const result = await logJobMaterial(job.id, item.id, qty, {
      created_by: job.created_by,
      cost_at_time: item.unit_cost || 0,
      price_at_time: item.unit_price || 0,
    });
    if (result.success && result.data) {
      setMaterials((prev: any[]) => [...prev, result.data]);
      setInventory((prev) => prev.map((i) => (i.id === selectedItem ? { ...i, stock_quantity: i.stock_quantity - qty } : i)));
      setSelectedItem("");
      setUseQty("");
    } else {
      toast.error(`Couldn't add the material: ${result.error || "unknown error"}`);
    }
    setMatLoading(false);
  };

  const handleRemoveMaterial = async (m: any) => {
    const result = await removeJobMaterial(m.id, m.item_id, m.quantity_used);
    if (!result.success) {
      toast.error(`Couldn't remove the material: ${result.error || "unknown error"}`);
      return;
    }
    setMaterials((prev: any[]) => prev.filter((x) => x.id !== m.id));
    setInventory((prev) => prev.map((i) => (i.id === m.item_id ? { ...i, stock_quantity: i.stock_quantity + m.quantity_used } : i)));
    toast.success(`Removed ${m.inventory_items?.name ?? "material"}; stock returned.`, {
      action: {
        label: "Undo",
        onClick: async () => {
          const again = await logJobMaterial(job.id, m.item_id, m.quantity_used, {
            created_by: job.created_by,
            cost_at_time: m.cost_at_time || 0,
            price_at_time: m.price_at_time || 0,
          });
          if (again.success && again.data) {
            setMaterials((prev: any[]) => [...prev, again.data]);
            setInventory((prev) => prev.map((i) => (i.id === m.item_id ? { ...i, stock_quantity: i.stock_quantity - m.quantity_used } : i)));
          } else {
            toast.error(`Couldn't put it back: ${again.error || "unknown error"}`);
          }
        },
      },
    });
  };

  // ── Derived ─────────────────────────────────────────────────────────────────
  const remaining = balanceOf(job);
  const createdDay = friendlyDay(String(job.created_at).slice(0, 10));
  const summaryLine = [
    job.service_type,
    job.unit_count ? `${job.unit_count} unit${job.unit_count === 1 ? "" : "s"}` : null,
    job.ac_brand,
  ].filter(Boolean).join(" · ");

  const num = (v: string) => (v.trim() === "" ? 0 : Number(v));
  const moneyField = (field: string) => async (v: string) => {
    if (Number.isNaN(num(v)) || num(v) < 0) {
      toast.error("Please enter an amount.");
      return false;
    }
    return saveFields({ [field]: num(v) });
  };

  // ── Next step ───────────────────────────────────────────────────────────────
  type Action = { label: string; onClick: () => void; primary?: boolean };
  const next: { sentence: string; actions: Action[] } = (() => {
    if (isClosed) {
      return {
        sentence: `Marked as lost${job.loss_reason ? `: ${job.loss_reason}` : ""}.`,
        actions: [{ label: "Reopen job", onClick: reopen, primary: true }],
      };
    }
    switch (normalizedStage) {
      case "Site Visit Scheduled": {
        const at = friendlyDateTime(job.visit_date, job.visit_time);
        return {
          sentence: `${at ? `Site visit ${at.replace(/^(Today|Tomorrow|Yesterday)/, (m) => m.toLowerCase())}.` : "Site visit not booked yet."} Afterwards, send the quotation.`,
          actions: [
            { label: job.visit_date ? "Change visit" : "Book visit", onClick: () => setShowSiteVisitModal(true) },
            { label: "Send quotation", onClick: () => setShowQuotationModal(true), primary: true },
          ],
        };
      }
      case "Quotation Sent": {
        const updateQuote: Action = { label: "Update quotation", onClick: () => setShowQuotationModal(true) };
        const confirmJob: Action = { label: "Confirm job", onClick: () => setShowConfirmJobModal(true), primary: true };
        if (quote?.status === "accepted") {
          const at = new Date(quote.acceptedAt!);
          const when = `${at.toLocaleDateString("en-SG", { day: "numeric", month: "short", timeZone: "Asia/Singapore" })}, ${at.toLocaleTimeString("en-SG", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Singapore" })}`;
          return {
            sentence: quote.changedSinceAccepted
              ? `${quote.acceptedName} accepted ${formatMoney(quote.amount)} on ${when}, but the quote has been changed since. Send the new one for them to accept.`
              : `${quote.acceptedName} accepted ${formatMoney(quote.amount)} on ${when}.${quote.deposit > 0 && !Number(job.deposit_collected) ? ` Check the bank for the ${formatMoney(quote.deposit)} deposit, then set` : " Set"} the installation date.`,
            actions: quote.changedSinceAccepted ? [{ ...confirmJob, primary: false }, { ...updateQuote, label: "Send new quote", primary: true }] : [updateQuote, confirmJob],
          };
        }
        if (quote?.status === "changed") {
          return {
            sentence: "The quote was changed after the link was sent, so the customer can't accept it. Send the new one.",
            actions: [{ ...confirmJob, primary: false }, { ...updateQuote, label: "Send new quote", primary: true }],
          };
        }
        if (quote?.status === "open") {
          const until = dateForCustomer(quote.expiresOn)?.replace(/^on /, "");
          return {
            sentence: `${quote.viewedAt ? `The customer opened the quote ${(friendlyDay(new Date(new Date(quote.viewedAt).getTime() + 8 * 3600_000).toISOString().slice(0, 10)) ?? "").replace(/^(Today|Yesterday)$/, (m) => m.toLowerCase())}` : "The customer hasn't opened the quote link yet"}. It's valid until ${until}.`,
            actions: [{ label: "Copy quote link", onClick: copyQuoteLink }, updateQuote, confirmJob],
          };
        }
        const expired = !!job.expiry_date && job.expiry_date.slice(0, 10) < todayInBusinessTz();
        const expiry = dateForCustomer(job.expiry_date)?.replace(/^on /, "");
        return {
          sentence: `Quote sent${expiry ? (expired ? `, but it expired ${expiry}` : `, valid until ${expiry}`) : ""}. Once they say yes, confirm the job.`,
          actions: [
            { label: "Update quotation", onClick: () => setShowQuotationModal(true) },
            { label: "Confirm job", onClick: () => setShowConfirmJobModal(true), primary: true },
          ],
        };
      }
      case "Job Scheduled": {
        const at = friendlyDateTime(job.job_date, job.job_time);
        return {
          sentence: `Installation ${at ? at.replace(/^(Today|Tomorrow|Yesterday)/, (m) => m.toLowerCase()) : "date not set"}. Mark the first visit done once the team has been.`,
          actions: [{ label: "First visit done", onClick: () => advanceStage("First Visit"), primary: true }],
        };
      }
      case "First Visit":
        return {
          sentence: "First visit done. Book a second visit if needed, or mark the job done.",
          actions: [
            { label: "Book second visit", onClick: () => setShowSecondVisitModal(true) },
            { label: "Mark job done", onClick: () => openComplete("Job Done (Payment Pending)"), primary: true },
          ],
        };
      case "Second Visit": {
        const at = friendlyDateTime(job.second_visit_date, job.second_visit_time);
        return {
          sentence: `Second visit ${at ? at.replace(/^(Today|Tomorrow|Yesterday)/, (m) => m.toLowerCase()) : "date not set"}. Mark the job done when it's finished.`,
          actions: [{ label: "Mark job done", onClick: () => openComplete("Job Done (Payment Pending)"), primary: true }],
        };
      }
      case "Job Done (Payment Pending)":
        return {
          sentence: remaining > 0 ? `Work finished. ${formatMoney(remaining)} still to collect.` : "Work finished. Record the final payment to close it off.",
          actions: [{ label: "Record payment", onClick: () => openComplete("Completed"), primary: true }],
        };
      case "Completed":
        return { sentence: "All done and paid in full.", actions: [] };
      default:
        return {
          sentence: "Book a site visit to see the place.",
          actions: [{ label: "Book visit", onClick: () => setShowSiteVisitModal(true), primary: true }],
        };
    }
  })();

  return (
    <>
      <div className="page-fade-in flex flex-col gap-5">
        {/* ── Header ── */}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-muted">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 font-medium text-ink-soft shadow-card">
                <span className="size-2 rounded-full" style={{ background: STAGE_DOT[normalizedStage] ?? "#9c9488" }} />
                {normalizedStage}
              </span>
              {isClosed && <Badge tone="neutral">Lost</Badge>}
              <span>Job {String(job.id).slice(0, 8)}</span>
              {createdDay && <span>· Added {createdDay.replace(/^(Today|Yesterday)/, (m) => m.toLowerCase())}</span>}
              {job.source && <span>· via {getSourceDisplay(job.source)}</span>}
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink">{job.customer_name || "Unnamed job"}</h1>
            {(summaryLine || job.customer_address) && (
              <p className="mt-1 text-sm text-ink-soft">
                {[summaryLine, job.customer_address].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => setShowWhatsAppComposer(true)}
              className="border-good/25 bg-good-soft text-good hover:bg-good-soft/70"
              icon={
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 11.5a8.4 8.4 0 0 1-12.6 7.3L3 20l1.3-5.1A8.4 8.4 0 1 1 21 11.5Z" />
                </svg>
              }
            >
              WhatsApp
            </Button>
            {stageIndex >= STAGES.indexOf("Quotation Sent") && (
              <>
                <Button onClick={() => { setDocumentMode("quotation"); setShowInvoiceModal(true); }}>Quotation</Button>
                <Button
                  onClick={() => {
                    if (!job.job_date) {
                      toast.info("Set the installation date first. It goes on the invoice.");
                      setShowConfirmJobModal(true);
                      return;
                    }
                    setDocumentMode("invoice");
                    setShowInvoiceModal(true);
                  }}
                >
                  Invoice
                </Button>
                {(normalizedStage === "Completed" || job.payment_status === "Paid") && (
                  <Button onClick={() => { setDocumentMode("receipt"); setShowInvoiceModal(true); }}>Receipt</Button>
                )}
              </>
            )}
            {!isClosed && normalizedStage !== "Completed" && (
              <Button variant="ghost" onClick={() => setShowLost(true)}>Mark as lost</Button>
            )}
            <Button variant="ghost" onClick={() => setShowDelete(true)} className="text-bad hover:bg-bad-soft hover:text-bad">Delete</Button>
          </div>
        </header>

        {/* ── Things that need attention on this job ── */}
        {syncIssues.map((issue) => (
          <div key={issue.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-bad/25 bg-bad-soft px-5 py-3.5">
            <div>
              <p className="text-sm font-semibold text-bad">{SYNC_LABELS[issue.integration] ?? issue.integration} didn&apos;t update for this job</p>
              {issue.last_error && <p className="mt-0.5 text-xs text-bad/80">{issue.last_error}</p>}
            </div>
            <Button size="sm" variant="danger" onClick={() => handleRetrySync(issue.integration)} loading={retryingSync === issue.integration}>
              Retry
            </Button>
          </div>
        ))}

        {/* Someone deleted the event in Google Calendar, so the app left it off.
            Nothing else surfaces this, but the job still has a date, so without
            this the job would look scheduled while nobody has it on their calendar. */}
        {calendarRemovals.map((removal) => (
          <div key={removal.eventType} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface px-5 py-3.5">
            <div>
              <p className="text-sm font-semibold text-ink">
                {CALENDAR_SLOT_LABELS[removal.eventType] ?? removal.eventType} isn&apos;t on Google Calendar
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Someone deleted it there on {new Date(removal.detectedAt).toLocaleDateString("en-SG", { dateStyle: "medium" })}, so
                the app left it off. Here it&apos;s still booked for {friendlyDay(removal.slotDate) ?? removal.slotDate}.
              </p>
            </div>
            <Button size="sm" onClick={() => handleRestoreSlot(removal)} loading={restoringSlot === removal.eventType}>
              Put it back
            </Button>
          </div>
        ))}

        {calendarPending && (
          <div className="rounded-xl border border-warn/25 bg-warn-soft px-5 py-3 text-[13px] text-warn">
            <strong className="font-semibold">Google Calendar is still updating.</strong> It runs in the background; refresh in a moment to confirm.
          </div>
        )}

        {/* ── Progress and the next step ── */}
        <Card className="p-5">
          <ol className="grid grid-cols-7 gap-1.5" aria-label="Job progress">
            {STAGES.map((s, idx) => {
              const done = idx < stageIndex || (normalizedStage === "Completed" && idx === stageIndex);
              const current = idx === stageIndex && normalizedStage !== "Completed";
              return (
                <li key={s} className="flex min-w-0 flex-col gap-1.5" aria-current={current ? "step" : undefined}>
                  <span className={cn("h-1.5 rounded-full", done ? "bg-good" : current ? "bg-brand" : "bg-surface-muted")} />
                  <span className={cn("truncate text-[11px]", current ? "font-semibold text-ink" : done ? "text-ink-soft" : "text-ink-muted")} title={s}>
                    {s}
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-ink-muted">{normalizedStage === "Completed" && !isClosed ? "Done" : "Next step"}</p>
              <p className="mt-0.5 text-[15px] text-ink">{next.sentence}</p>
            </div>
            {next.actions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {next.actions.map((a) => (
                  <Button key={a.label} variant={a.primary ? "primary" : "secondary"} onClick={a.onClick} disabled={loading}>
                    {a.label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* ── Details ── */}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex min-w-0 flex-col gap-5">
            <Card>
              <CardHeader title="Customer" subtitle="Click anything to change it." />
              <div className="grid gap-x-6 gap-y-3 px-5 pb-5 sm:grid-cols-2">
                <EditableField
                  label="Name"
                  value={job.customer_name ?? ""}
                  placeholder="Add a name"
                  onSave={async (v) => {
                    if (!v.trim()) {
                      toast.error("A job needs a name.");
                      return false;
                    }
                    return saveFields({ customer_name: v.trim() });
                  }}
                />
                <EditableField
                  label="Phone"
                  value={job.customer_phone ?? ""}
                  placeholder="Add a phone number"
                  inputProps={{ inputMode: "tel" }}
                  onSave={(v) => {
                    const raw = v.trim();
                    return saveFields({ customer_phone: formatForStorage(raw) ?? (raw || null) });
                  }}
                />
                <EditableField
                  className="sm:col-span-2"
                  label="Address"
                  value={job.customer_address ?? ""}
                  placeholder="Add an address"
                  kind="textarea"
                  inputProps={{ rows: 2 }}
                  extras={(setDraft) => <PostalLookup onPick={setDraft} />}
                  onSave={(v) => saveFields({ customer_address: v.trim() || null })}
                />
                <EditableField
                  label="Unit type"
                  value={job.customer_unit_type ?? ""}
                  placeholder="Not sure yet"
                  kind="select"
                  options={[{ value: "", label: "Not sure yet" }, ...UNIT_TYPES.map((u) => ({ value: u, label: u }))]}
                  onSave={(v) => saveFields({ customer_unit_type: v || null })}
                />
                <EditableField
                  label="Contact on the day"
                  value={job.visit_phone ?? ""}
                  placeholder="Same as above"
                  inputProps={{ inputMode: "tel" }}
                  onSave={(v) => saveFields({ visit_phone: v.trim() || null })}
                />
              </div>
            </Card>

            <Card>
              <CardHeader title="The job" />
              <div className="grid gap-x-6 gap-y-3 px-5 pb-5 sm:grid-cols-2">
                <EditableField
                  label="Service"
                  value={job.service_type ?? ""}
                  kind="select"
                  options={[{ value: "Installation", label: "Installation" }, { value: "Servicing", label: "Servicing" }]}
                  onSave={(v) => saveFields({ service_type: v })}
                />
                <EditableField
                  label="Brand"
                  value={job.ac_brand ?? ""}
                  placeholder="Add a brand"
                  inputProps={{ list: "ac-brands", autoComplete: "off" }}
                  onSave={(v) => saveFields({ ac_brand: v })}
                />
                <EditableField
                  label="Units"
                  value={String(job.unit_count ?? "")}
                  kind="number"
                  inputProps={{ min: 1 }}
                  onSave={(v) => saveFields({ unit_count: parseInt(v) || 1 })}
                />
                <EditableField
                  label="Engineer"
                  value={job.engineer_name ?? ""}
                  placeholder="Who's going?"
                  onSave={(v) => saveFields({ engineer_name: v.trim() || null })}
                />
                <EditableField
                  label="How they found us"
                  value={job.source ?? ""}
                  display={getSourceDisplay(job.source ?? "")}
                  kind="select"
                  options={LEAD_SOURCES.map((s) => ({ value: s, label: getSourceDisplay(s) }))}
                  onSave={(v) => saveFields({ source: v })}
                />
                <EditableField
                  label="Service report no."
                  value={job.service_report_no ?? ""}
                  placeholder="Not filed yet"
                  onSave={(v) => saveFields({ service_report_no: v.trim() || null })}
                />
              </div>
              <datalist id="ac-brands">
                {AC_BRANDS.map((b) => <option key={b} value={b} />)}
              </datalist>
            </Card>

            <Card>
              <CardHeader title="Schedule" subtitle="Changes go to Google Calendar automatically." />
              <div className="grid gap-4 px-5 pb-5 sm:grid-cols-3">
                <SlotField
                  label="Site visit"
                  accent="#8b5cf6"
                  date={job.visit_date}
                  time={job.visit_time}
                  onSave={(n) => saveFields({ visit_date: n.date, visit_time: n.time })}
                />
                <SlotField
                  label="Installation"
                  accent="#3b82f6"
                  date={job.job_date}
                  time={job.job_time}
                  onSave={(n) => saveFields({ job_date: n.date, job_time: n.time })}
                />
                <SlotField
                  label="Second visit"
                  accent="#a855f7"
                  date={job.second_visit_date}
                  time={job.second_visit_time}
                  emptyText="Not needed yet"
                  onSave={(n) => saveFields({ second_visit_date: n.date, second_visit_time: n.time })}
                />
              </div>
            </Card>

            <Card>
              <CardHeader title="Notes" />
              <div className="grid gap-x-6 gap-y-3 px-5 pb-5 sm:grid-cols-2">
                <EditableField
                  label="For the engineer"
                  value={job.notes ?? ""}
                  placeholder="Anything the team should know on site"
                  kind="textarea"
                  onSave={(v) => saveFields({ notes: v })}
                />
                <EditableField
                  label="Office only"
                  value={job.internal_notes ?? ""}
                  placeholder="Private notes"
                  kind="textarea"
                  onSave={(v) => saveFields({ internal_notes: v || null })}
                />
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Materials used"
                subtitle={canLogMaterials ? "Stock is taken from inventory as you log it." : "Log materials once the job is scheduled."}
              />
              {canLogMaterials && (
                <div className="flex flex-col gap-2 px-5 pb-5">
                  {materials.length === 0 ? (
                    <p className="text-[13px] text-ink-muted">Nothing logged yet.</p>
                  ) : (
                    <ul className="divide-y divide-line rounded-xl border border-line">
                      {materials.map((m: any) => (
                        <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{m.inventory_items?.name}</p>
                            <p className="text-xs text-ink-muted">{m.quantity_used} {m.inventory_items?.unit}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm text-ink-soft tabular-nums">{formatMoney(Number(m.price_at_time) * Number(m.quantity_used))}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveMaterial(m)}
                              aria-label={`Remove ${m.inventory_items?.name ?? "material"}`}
                              className="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-bad-soft hover:text-bad"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" /></svg>
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex gap-2 pt-1">
                    <Select aria-label="Inventory item" value={selectedItem} onChange={(e) => setSelectedItem(e.target.value)} className="flex-1">
                      <option value="">Add an item from inventory…</option>
                      {inventory.map((inv) => (
                        <option key={inv.id} value={inv.id} disabled={inv.stock_quantity <= 0}>
                          {inv.name} ({inv.stock_quantity} {inv.unit} left)
                        </option>
                      ))}
                    </Select>
                    <Input type="number" aria-label="Quantity" placeholder="Qty" min={1} value={useQty} onChange={(e) => setUseQty(e.target.value)} className="w-20" />
                    <Button onClick={handleAddMaterial} disabled={!selectedItem || !useQty} loading={matLoading}>Log</Button>
                  </div>
                </div>
              )}
            </Card>
          </div>

          {/* ── Money + history ── */}
          <div className="flex min-w-0 flex-col gap-5">
            <Card>
              <CardHeader
                title="Money"
                actions={
                  <Badge tone={job.payment_status === "Paid" ? "good" : "warn"}>
                    {job.payment_status === "Paid" ? "Paid" : "Payment pending"}
                  </Badge>
                }
              />
              <div className="flex flex-col gap-2 px-5 pb-5">
                <EditableField label="Quoted" kind="money" value={String(job.quoted_amount ?? 0)} display={formatMoney(Number(job.quoted_amount || 0))} onSave={moneyField("quoted_amount")} />
                <EditableField label="Deposit collected" kind="money" value={String(job.deposit_collected ?? 0)} display={formatMoney(Number(job.deposit_collected || 0))} onSave={moneyField("deposit_collected")} />
                <div className="flex flex-col gap-1 pb-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-ink-muted">
                    <input
                      type="checkbox"
                      checked={!!job.cv_redeemed}
                      onChange={(e) => void saveFields({ cv_redeemed: e.target.checked })}
                      className="size-3.5 cursor-pointer accent-brand"
                    />
                    SG Climate Voucher used
                  </label>
                  {job.cv_redeemed && (
                    <EditableField label="Voucher amount" kind="money" value={String(job.cv_amount ?? 0)} display={`−${formatMoney(Number(job.cv_amount || 0))}`} onSave={moneyField("cv_amount")} />
                  )}
                </div>
                <EditableField label="Paid after the deposit" kind="money" value={String(job.final_payment_collected ?? 0)} display={formatMoney(Number(job.final_payment_collected || 0))} onSave={moneyField("final_payment_collected")} />
                <div className={cn("mt-1 flex items-center justify-between rounded-xl px-4 py-3", remaining > 0 ? "bg-warn-soft text-warn" : "bg-good-soft text-good")}>
                  <span className="text-sm font-semibold">{remaining > 0 ? "Still to collect" : "Nothing owed"}</span>
                  <span className="text-lg font-semibold tabular-nums">{formatMoney(remaining)}</span>
                </div>
                <EditableField
                  label="Payment status"
                  kind="select"
                  value={job.payment_status || "Pending"}
                  options={[{ value: "Pending", label: "Pending" }, { value: "Paid", label: "Paid" }]}
                  onSave={(v) =>
                    saveFields({
                      payment_status: v,
                      ...(v === "Paid" && job.payment_status !== "Paid" ? { payment_collected_at: new Date().toISOString() } : {}),
                      ...(v === "Pending" && job.payment_status === "Paid" ? { payment_collected_at: null } : {}),
                    })
                  }
                />
              </div>
            </Card>

            <Card>
              <CardHeader title="History" subtitle="What changed, and what we told Google Calendar." />
              <JobHistory entries={initialTimeline} />
            </Card>
          </div>
        </div>
      </div>

      {/* ── Step panels ── */}
      {showSiteVisitModal && <SiteVisitModal job={job} loading={loading} onClose={() => setShowSiteVisitModal(false)} onSubmit={handleSiteVisitSubmit} />}
      {showQuotationModal && <QuotationModal job={job} loading={loading} onClose={() => setShowQuotationModal(false)} onSubmit={handleQuotationSubmit} />}
      {showWhatsAppTemplate && <WhatsAppTemplateModal whatsappText={whatsappText} link={quoteLink} onClose={() => setShowWhatsAppTemplate(false)} />}
      {showConfirmJobModal && <ConfirmJobModal job={job} loading={loading} onClose={() => setShowConfirmJobModal(false)} onSubmit={handleConfirmJobSubmit} />}
      {showSecondVisitModal && <SecondVisitModal job={job} loading={loading} onClose={() => setShowSecondVisitModal(false)} onSubmit={handleSecondVisitSubmit} />}
      {showCompleteJobModal && <CompleteJobModal job={job} loading={loading} targetStage={targetStage} onClose={() => setShowCompleteJobModal(false)} onSubmit={handleCompleteJobSubmit} />}
      {showWhatsAppComposer && <WhatsAppComposer job={job} open onClose={() => setShowWhatsAppComposer(false)} />}
      {showInvoiceModal && (
        <InvoicePreviewModal job={job} onClose={() => setShowInvoiceModal(false)} documentType={documentMode} quoteDeposit={quote?.deposit} quotePayTo={quote?.payTo} onUpdateJob={(updates) => setJob((prev: any) => ({ ...prev, ...updates }))} />
      )}

      <Modal
        open={showLost}
        onClose={() => setShowLost(false)}
        size="sm"
        title="Mark this job as lost?"
        description="It leaves the board and its calendar events are removed. What was scheduled stays in the office notes, and you can reopen it later."
        footer={
          <>
            <Button onClick={() => setShowLost(false)} disabled={closing}>Cancel</Button>
            <Button variant="primary" onClick={markLost} loading={closing}>Mark as lost</Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Why didn't it go ahead?" htmlFor="lost-reason">
            <Select id="lost-reason" value={lostReason} onChange={(e) => setLostReason(e.target.value)}>
              {LOSS_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>
          </Field>
          {lostReason === "Other" && (
            <Field label="Reason" htmlFor="lost-other">
              <Input id="lost-other" autoFocus maxLength={200} value={lostOther} onChange={(e) => setLostOther(e.target.value)} />
            </Field>
          )}
        </div>
      </Modal>

      <Modal
        open={showDelete}
        onClose={() => setShowDelete(false)}
        size="sm"
        tone="danger"
        title="Delete this job for good?"
        description="The job and its Google Calendar events are removed and can't be brought back. If it just didn't go ahead, mark it as lost instead."
        footer={
          <>
            <Button onClick={() => setShowDelete(false)} disabled={deleting}>Keep it</Button>
            <Button variant="danger" onClick={confirmDelete} loading={deleting}>Delete job</Button>
          </>
        }
      />
    </>
  );
}
