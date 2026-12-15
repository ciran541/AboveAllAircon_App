"use client";

/**
 * The stage steps — site visit, quotation, confirm, second visit, complete —
 * as side panels beside the board or the job. Names and props are unchanged
 * from the old centred pop-ups, so callers didn't have to change; every
 * field, default and submitted value is exactly what it was.
 */

import { useState } from "react";
import TimePicker from "@/components/TimePicker";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { cn } from "@/components/ui/cn";
import { Select } from "@/components/ui/Field";
import { addDays, todayInBusinessTz } from "@/lib/appointments";
import { withQuoteLink, type QuoteLinkInput, type QuoteLinkState } from "@/lib/onlineQuote";
import { PAY_TO, type PayTo } from "@/lib/paynow";
import { QUOTE_VALID_DAYS, suggestedDeposit } from "@/lib/quoteTerms";

/** Shown when a job has no breakdown yet: the layout to follow, not a real quote. */
const SAMPLE_BREAKDOWN = `Mitsubishi Starmex R32 5Ticks

MXY4H33VG (Outdoor Unit)
MSXYFP24VG (Indoor Unit)
MSXYFP13VG x 1 (Indoor Unit)
MSXYFP10VG x 3 (Indoor Unit)
24k, 12k, 9k, 9k BTU - $4380nett
System 4

A water pump is required - $200nett

1x stainless steel bracket - $150nett

Total: $4730nett`;

const money = (n: number) => "$" + n.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A labelled row of the money summary. */
function SumRow({ label, value, tone, strong }: { label: string; value: string; tone?: "good" | "warn" | "muted"; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between text-[13px]", strong ? "font-semibold text-ink" : "text-ink-soft")}>
      <span>{label}</span>
      <span
        className={cn(
          "tabular-nums",
          strong && "font-semibold",
          tone === "good" && "text-good",
          tone === "warn" && "text-warn",
          tone === "muted" && "text-ink-muted"
        )}
      >
        {value}
      </span>
    </div>
  );
}

/** "Apply SG Climate Voucher" tick box with its amount beside it. */
function VoucherFields({
  id,
  redeemed,
  amount,
  onRedeemed,
  onAmount,
}: {
  id: string;
  redeemed: boolean;
  amount: number;
  onRedeemed: (v: boolean) => void;
  onAmount: (v: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 items-end gap-3">
      <label htmlFor={id} className="flex h-10 cursor-pointer items-center gap-2 text-[13px] font-medium text-ink-soft">
        <input id={id} type="checkbox" checked={redeemed} onChange={(e) => onRedeemed(e.target.checked)} className="size-4 cursor-pointer accent-brand" />
        Apply SG Climate Voucher
      </label>
      {redeemed && (
        <Field label="Voucher amount ($)" htmlFor={`${id}-amount`}>
          <Input id={`${id}-amount`} type="number" step="0.01" value={amount} onChange={(e) => onAmount(parseFloat(e.target.value) || 0)} />
        </Field>
      )}
    </div>
  );
}

// ── SITE VISIT ───────────────────────────────────────────────────────────────
export function SiteVisitModal({
  job,
  onClose,
  onSubmit,
  loading,
}: {
  job: any;
  onClose: () => void;
  onSubmit: (data: any) => void;
  loading: boolean;
}) {
  const [svDate, setSvDate] = useState(job?.visit_date || "");
  const [svTime, setSvTime] = useState(job?.visit_time || "");
  const [svPhone, setSvPhone] = useState(job?.visit_phone || job?.customer_phone || "");
  const [svAddress, setSvAddress] = useState(job?.customer_address || "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!svDate) return;
    onSubmit({
      visit_date: svDate,
      visit_time: svTime || null,
      visit_phone: svPhone || null,
      customer_address: svAddress.trim() || null,
    });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="Book the site visit"
      description={`For ${job?.customer_name || "this customer"}. Phone and address come from the job; change them here if the visit is somewhere else.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="stage-site-visit" variant="primary" loading={loading}>Book visit</Button>
        </>
      }
    >
      <form id="stage-site-visit" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" required htmlFor="sv-date">
            <Input id="sv-date" type="date" required value={svDate} onChange={(e) => setSvDate(e.target.value)} />
          </Field>
          <Field label="Time">
            <TimePicker value={svTime} onChange={(val) => setSvTime(val)} />
          </Field>
        </div>
        <Field label="Contact phone for the visit" htmlFor="sv-phone">
          <Input id="sv-phone" inputMode="tel" placeholder="Customer phone" value={svPhone} onChange={(e) => setSvPhone(e.target.value)} />
        </Field>
        <Field label="Address" htmlFor="sv-address">
          <Input id="sv-address" placeholder="Visit address" value={svAddress} onChange={(e) => setSvAddress(e.target.value)} />
        </Field>
      </form>
    </Sheet>
  );
}

// ── QUOTATION ────────────────────────────────────────────────────────────────
export function QuotationModal({
  job,
  onClose,
  onSubmit,
  loading,
}: {
  job: any;
  onClose: () => void;
  onSubmit: (data: any, whatsappText: string, link: QuoteLinkInput) => void;
  loading: boolean;
}) {
  const [qBrand] = useState(job?.ac_brand || "");
  const [qUnits] = useState(job?.unit_count || 1);
  const [qService] = useState(job?.service_type || "");
  const [qAmount, setQAmount] = useState(job?.quoted_amount || 0);
  const [qNotes, setQNotes] = useState("");
  const [qEngineer, setQEngineer] = useState(job?.engineer_name || "Jackie");
  const [qCustomBreakdown, setQCustomBreakdown] = useState(job?.quotation_breakdown || SAMPLE_BREAKDOWN);

  // ── Online link ──
  const today = todayInBusinessTz();
  const payable = Math.max(0, Number(qAmount || 0) - (job?.cv_redeemed ? Number(job?.cv_amount || 0) : 0));
  const [qDeposit, setQDeposit] = useState<string | null>(null); // null = follow the suggested 40%
  const deposit = qDeposit ?? String(suggestedDeposit(payable));
  const [qExpiry, setQExpiry] = useState<string>(
    job?.expiry_date && job.expiry_date.slice(0, 10) >= today ? job.expiry_date.slice(0, 10) : addDays(today, QUOTE_VALID_DAYS)
  );
  const [qPayTo, setQPayTo] = useState<PayTo>("above_all");
  const [qMaterials, setQMaterials] = useState(job?.quotation_materials || `✔22g copper pipings
✔Keystone cables 3c40/3c70 (local brand)
✔1/2 inch class 0 kflex
✔16mm drainage pipe with insulation
✔DNE TRUNKINGS`);
  const [qWarranty, setQWarranty] = useState(job?.quotation_warranty || `✔ 5 years compressor by Mitsubishi
✔ 1 year fan coil by Mitsubishi
✔ 3 years workmanship for the new pipings work`);

  const buildWhatsAppTemplate = () => {
    const customer = job?.customer_name || "Customer";
    const address = job?.customer_address || "";
    const phone = job?.visit_phone || job?.customer_phone || "";

    return `Hello ${customer}, this is Above All Aircon. My engineer ${qEngineer} had a site survey at your mentioned address - ${address} Hp: ${phone}

${qCustomBreakdown}

Installation with Full Upgraded Materials as below:
${qMaterials}

Warranty
${qWarranty}

Aircons’ goods are subject to stocks availability.

Terms: 30days. To confirm the installation date, deposit details will be forwarded after confirmation

Hope to hear from you the soonest!`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const whatsappText = buildWhatsAppTemplate();
    onSubmit({
      ac_brand: qBrand,
      unit_count: qUnits,
      service_type: qService,
      quoted_amount: qAmount,
      quotation_breakdown: qCustomBreakdown,
      quotation_materials: qMaterials,
      quotation_warranty: qWarranty,
      engineer_name: qEngineer,
      quoted_date: today,
      expiry_date: qExpiry,
      notes: qNotes ? [job?.notes, qNotes].filter(Boolean).join("\n---\n") : job?.notes,
    }, whatsappText, { deposit: Number(deposit) || 0, payTo: qPayTo, expiresOn: qExpiry });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      width="lg"
      title="Send the quotation"
      description="Check the details. We'll write the WhatsApp message for you to send."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="stage-quotation" variant="primary" loading={loading}>Save and write message</Button>
        </>
      }
    >
      <form id="stage-quotation" onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quoted amount ($)" required htmlFor="q-amount">
            <Input id="q-amount" type="number" step="0.01" required className="font-semibold" value={qAmount} onChange={(e) => setQAmount(parseFloat(e.target.value) || 0)} />
          </Field>
          <Field label="Engineer" htmlFor="q-engineer">
            <Input id="q-engineer" placeholder="Jackie" value={qEngineer} onChange={(e) => setQEngineer(e.target.value)} />
          </Field>
        </div>
        <Field
          label="Breakdown"
          htmlFor="q-breakdown"
          hint={qCustomBreakdown.trim() === SAMPLE_BREAKDOWN ? <span className="font-medium text-warn">This is still the sample. Change the units and prices to match this job.</span> : undefined}
        >
          <Textarea id="q-breakdown" rows={10} className="font-mono text-[13px]" value={qCustomBreakdown} onChange={(e) => setQCustomBreakdown(e.target.value)} />
        </Field>
        <Field label="Upgraded materials" htmlFor="q-materials">
          <Textarea id="q-materials" rows={5} value={qMaterials} onChange={(e) => setQMaterials(e.target.value)} />
        </Field>
        <Field label="Warranty" htmlFor="q-warranty">
          <Textarea id="q-warranty" rows={3} value={qWarranty} onChange={(e) => setQWarranty(e.target.value)} />
        </Field>
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-canvas p-4">
          <div>
            <h3 className="text-sm font-semibold text-ink">Online link</h3>
            <p className="mt-0.5 text-[13px] text-ink-muted">Added to the message. The customer can read the quote, accept it and pay the deposit by PayNow.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Deposit to ask for ($)" htmlFor="q-deposit" hint={qDeposit === null ? "40% of the total" : "Put 0 to skip the deposit"}>
              <Input id="q-deposit" type="number" step="0.01" min={0} max={payable || undefined} value={deposit} onChange={(e) => setQDeposit(e.target.value)} />
            </Field>
            <Field label="Valid until" required htmlFor="q-expiry">
              <Input id="q-expiry" type="date" required min={today} value={qExpiry} onChange={(e) => setQExpiry(e.target.value)} />
            </Field>
          </div>
          <Field label="Deposit goes to" htmlFor="q-payto">
            <Select id="q-payto" value={qPayTo} onChange={(e) => setQPayTo(e.target.value as PayTo)}>
              {Object.entries(PAY_TO).map(([key, c]) => <option key={key} value={key}>{c.label} ({c.uen})</option>)}
            </Select>
          </Field>
        </section>
        <Field label="Private note" htmlFor="q-notes" hint="Added to the job's notes, not the message.">
          <Textarea id="q-notes" rows={2} placeholder="Anything the team should know" value={qNotes} onChange={(e) => setQNotes(e.target.value)} />
        </Field>
      </form>
    </Sheet>
  );
}

// ── QUOTATION MESSAGE (after saving the quotation) ───────────────────────────
export function WhatsAppTemplateModal({
  whatsappText,
  link,
  onClose,
}: {
  whatsappText: string;
  /** The online quote link, which is made once the quotation has saved. */
  link?: QuoteLinkState | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const text = link?.state === "ready" ? withQuoteLink(whatsappText, link.url) : whatsappText;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      width="lg"
      title="Quotation saved"
      description="The job is now at Quotation Sent. Copy the message and paste it into the customer's WhatsApp chat."
      footer={
        <>
          <Button onClick={onClose}>Done</Button>
          <Button variant="primary" onClick={copyToClipboard} loading={link?.state === "loading"} className={cn(copied && "bg-good hover:bg-good")}>
            {link?.state === "loading" ? "Adding the link…" : copied ? "Copied" : "Copy message"}
          </Button>
        </>
      }
    >
      {link?.state === "failed" && (
        <div role="alert" className="mb-4 rounded-xl border border-warn/25 bg-warn-soft px-4 py-3 text-[13px] text-warn">
          The quotation is saved, but without an online link: {link.error} You can still send this message.
        </div>
      )}
      <div className="rounded-xl border border-good/20 bg-good-soft p-4 text-[13px] leading-relaxed whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">
        {text}
      </div>
    </Sheet>
  );
}

// ── CONFIRM JOB ──────────────────────────────────────────────────────────────
export function ConfirmJobModal({
  job,
  onClose,
  onSubmit,
  loading,
}: {
  job: any;
  onClose: () => void;
  onSubmit: (data: any) => void;
  loading: boolean;
}) {
  const [cjDate, setCjDate] = useState(job?.job_date || "");
  const [cjTime, setCjTime] = useState(job?.job_time || "10:00");
  const [cjCollected, setCjCollected] = useState(job?.deposit_collected || 0);
  const [cvRedeemed, setCvRedeemed] = useState(Boolean(job?.cv_redeemed));
  const [cvAmount, setCvAmount] = useState(Number(job?.cv_amount || 0));

  const quoted = Number(job?.quoted_amount || 0);
  const balance = Math.max(0, quoted - cjCollected - (cvRedeemed ? cvAmount : 0));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cjDate) return;
    onSubmit({
      job_date: cjDate,
      job_time: cjTime || null,
      deposit_collected: cjCollected,
      cv_redeemed: cvRedeemed,
      cv_amount: cvAmount,
    });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="Confirm the job"
      description="When is the installation, and what deposit came in?"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="stage-confirm" variant="primary" loading={loading}>Confirm and schedule</Button>
        </>
      }
    >
      <form id="stage-confirm" onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Installation date" required htmlFor="cj-date">
            <Input id="cj-date" type="date" required value={cjDate} onChange={(e) => setCjDate(e.target.value)} />
          </Field>
          <Field label="Time">
            <TimePicker value={cjTime} onChange={(val) => setCjTime(val)} />
          </Field>
        </div>

        <section className="flex flex-col gap-3 rounded-xl border border-line bg-canvas p-4">
          <h3 className="text-sm font-semibold text-ink">Deposit</h3>
          <Field label="Deposit collected ($)" htmlFor="cj-deposit">
            <Input id="cj-deposit" type="number" step="0.01" value={cjCollected} onChange={(e) => setCjCollected(parseFloat(e.target.value) || 0)} />
          </Field>
          <VoucherFields id="cj-cv" redeemed={cvRedeemed} amount={cvAmount} onRedeemed={setCvRedeemed} onAmount={setCvAmount} />
          <div className="mt-1 flex flex-col gap-1.5 border-t border-line pt-3">
            <SumRow label="Quoted" value={money(quoted)} />
            {cvRedeemed && <SumRow label="Climate voucher" value={`−${money(cvAmount)}`} tone="good" />}
            <SumRow label="Still to pay" value={money(balance)} tone="warn" strong />
          </div>
        </section>
      </form>
    </Sheet>
  );
}

// ── SECOND VISIT ─────────────────────────────────────────────────────────────
export function SecondVisitModal({
  job,
  onClose,
  onSubmit,
  loading,
}: {
  job: any;
  onClose: () => void;
  onSubmit: (data: any) => void;
  loading: boolean;
}) {
  const [svDate, setSvDate] = useState(job?.second_visit_date || "");
  const [svTime, setSvTime] = useState(job?.second_visit_time || "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!svDate) return;
    onSubmit({
      second_visit_date: svDate,
      second_visit_time: svTime || null,
    });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="Book the second visit"
      description="When is the team going back?"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="stage-second-visit" variant="primary" loading={loading}>Book second visit</Button>
        </>
      }
    >
      <form id="stage-second-visit" onSubmit={handleSubmit} className="grid grid-cols-2 gap-3">
        <Field label="Date" required htmlFor="sv2-date">
          <Input id="sv2-date" type="date" required value={svDate} onChange={(e) => setSvDate(e.target.value)} />
        </Field>
        <Field label="Time">
          <TimePicker value={svTime} onChange={(val) => setSvTime(val)} />
        </Field>
      </form>
    </Sheet>
  );
}

// ── COMPLETE JOB / FINAL PAYMENT ─────────────────────────────────────────────
export function CompleteJobModal({
  job,
  onClose,
  onSubmit,
  loading,
  targetStage,
}: {
  job: any;
  onClose: () => void;
  onSubmit: (data: any) => void;
  loading: boolean;
  targetStage?: string;
}) {
  const isFinalCompletion = targetStage === "Completed";
  const quotedAmount = Number(job?.quoted_amount || 0);
  const depositCollected = Number(job?.deposit_collected || 0);
  const [cvAmount, setCvAmount] = useState<number>(Number(job?.cv_amount || 0));
  const [cvRedeemed, setCvRedeemed] = useState<boolean>(Boolean(job?.cv_redeemed));

  const outstandingBalance = Math.max(0, quotedAmount - depositCollected - (cvRedeemed ? cvAmount : 0));
  const prevBalanceCollected = Number(job?.final_payment_collected || 0);

  // Default new collection to the remaining balance if final completion, otherwise 0
  const [newCollection, setNewCollection] = useState<number>(
    isFinalCompletion ? Math.max(0, outstandingBalance - prevBalanceCollected) : 0
  );

  const totalBalanceCollected = prevBalanceCollected + newCollection;
  const remaining = Math.max(0, outstandingBalance - totalBalanceCollected);

  const [paymentStatus, setPaymentStatus] = useState<string>(
    remaining <= 0 ? "Paid" : "Pending"
  );

  const handleNewCollectionChange = (val: number) => {
    setNewCollection(val);
    if (prevBalanceCollected + val >= outstandingBalance) {
      setPaymentStatus("Paid");
    } else {
      setPaymentStatus("Pending");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updates: any = {
      final_payment_collected: totalBalanceCollected,
      payment_status: paymentStatus,
      cv_redeemed: cvRedeemed,
      cv_amount: cvAmount,
    };
    if (paymentStatus === "Paid" && job?.payment_status !== "Paid") {
      updates.payment_collected_at = new Date().toISOString();
    }
    onSubmit(updates);
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={isFinalCompletion ? "Record the final payment" : "Mark the job done"}
      description={
        isFinalCompletion
          ? "Once everything is paid, the job is complete."
          : "Record anything collected today. If it's all paid, the job goes straight to Completed."
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="stage-complete" variant="primary" loading={loading}>
            {isFinalCompletion ? "Complete job" : "Mark job done"}
          </Button>
        </>
      }
    >
      <form id="stage-complete" onSubmit={handleSubmit} className="flex flex-col gap-5">
        <section className="flex flex-col gap-2 rounded-xl border border-line bg-canvas p-4">
          <h3 className="mb-1 text-sm font-semibold text-ink">So far</h3>
          <SumRow label="Quoted" value={money(quotedAmount)} />
          <VoucherFields id="cp-cv" redeemed={cvRedeemed} amount={cvAmount} onRedeemed={setCvRedeemed} onAmount={setCvAmount} />
          {cvRedeemed && cvAmount > 0 && <SumRow label="Climate voucher" value={`−${money(cvAmount)}`} tone="good" />}
          <SumRow label="Deposit collected" value={`−${money(depositCollected)}`} tone="muted" />
          {prevBalanceCollected > 0 && <SumRow label="Paid since" value={`−${money(prevBalanceCollected)}`} tone="muted" />}
          <div className="mt-1 border-t border-line pt-2">
            <SumRow label="Outstanding" value={money(Math.max(0, outstandingBalance - prevBalanceCollected))} tone="warn" strong />
          </div>
        </section>

        <Field label={isFinalCompletion ? "Collected now ($)" : "Collected today ($)"} required htmlFor="cp-collect">
          <Input
            id="cp-collect"
            type="number"
            step="0.01"
            min={0}
            required
            className="h-12 text-base font-semibold"
            value={newCollection}
            onChange={(e) => handleNewCollectionChange(parseFloat(e.target.value) || 0)}
          />
        </Field>

        <div
          className={cn(
            "flex items-center justify-between rounded-xl border px-4 py-3",
            remaining === 0 ? "border-good/25 bg-good-soft text-good" : "border-warn/25 bg-warn-soft text-warn"
          )}
        >
          <span className="text-sm font-semibold">{remaining === 0 ? "Fully paid" : "Still to pay"}</span>
          <span className="text-base font-semibold tabular-nums">{money(remaining)}</span>
        </div>
      </form>
    </Sheet>
  );
}
