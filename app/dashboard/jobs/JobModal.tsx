"use client";

import { useState, useEffect } from "react";
import TimePicker from "@/components/TimePicker";
import { Job, STAGES } from "./JobsClient";
import { saveJob } from "@/app/actions/jobActions";
import { createClient } from "@/lib/supabase/client";
import { JOB_STAGES, UNIT_TYPES, LEAD_SOURCES, getSourceDisplay } from "@/lib/constants";
import { formatForStorage, phoneMatchKey } from "@/lib/phone";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/components/ui/cn";
import PostalLookup from "@/components/PostalLookup";

/** Earlier jobs found for the number being typed — a hint, not a record. */
type EarlierJobs = { count: number; latestId: string; latestService: string | null; latestAt: string };

export default function JobModal({
  job,
  onClose,
  onSave,
  userId,
  role,
  staffProfiles,
}: {
  job: Job | null;
  onClose: () => void;
  onSave: (job: Job) => void;
  userId: string;
  role: "admin" | "staff";
  staffProfiles: { id: string; role: string; full_name?: string; email?: string }[];
}) {
  const isNew = !job;

  const [formData, setFormData] = useState<Partial<Job>>(
    job || {
      stage: "Quotation Sent",
      customer_name: "",
      customer_phone: "",
      customer_address: "",
      customer_unit_type: "",
      service_type: "Installation",
      ac_brand: "",
      unit_count: 1,
      visit_date: "",
      job_date: "",
      job_time: "",
      payment_status: "Pending",
      notes: "",
      assigned_to: "",
      quoted_amount: 0,
      priority: "Medium",
      source: "Meta",
      status: "open",
      visit_time: "",
    }
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Not every job starts with a site visit — a direct installation skips
  // straight to quoting. For an existing job we infer it from the job
  // already having no visit on record.
  const [skipVisit, setSkipVisit] = useState(isNew ? true : !job!.visit_date);

  const toggleSkipVisit = (skip: boolean) => {
    setSkipVisit(skip);
    setFormData((prev) => ({
      ...prev,
      ...(skip
        ? { visit_date: "", visit_time: "", ...(isNew ? { stage: "Quotation Sent" } : {}) }
        : { job_date: "", job_time: "", ...(isNew ? { stage: "Site Visit Scheduled" } : {}) }),
    }));
  };

  // Every job is its own customer, but it still helps to know someone has
  // called before. Looked up from earlier jobs once a full number is typed.
  const phoneKey = phoneMatchKey(formData.customer_phone || "");
  const [lookup, setLookup] = useState<{ key: string; result: EarlierJobs | null } | null>(null);
  // Only show a result for the number currently in the box.
  const earlierJobs = phoneKey && lookup?.key === phoneKey ? lookup.result : null;

  useEffect(() => {
    if (!phoneKey) return;
    const key = phoneKey;
    let cancelled = false;
    const timer = setTimeout(async () => {
      // Stored numbers can contain spaces ("8590 5930"), so match loosely on
      // the last four digits, then confirm on the normalised number.
      let query = createClient()
        .from("jobs")
        .select("id, created_at, service_type, customer_phone")
        .ilike("customer_phone", `%${key.slice(-4)}%`)
        .order("created_at", { ascending: false })
        .limit(25);
      if (job?.id) query = query.neq("id", job.id);
      const { data } = await query;
      if (cancelled) return;
      const matches = (data ?? []).filter((row: any) => phoneMatchKey(row.customer_phone) === key);
      setLookup({
        key,
        result: matches.length
          ? {
              count: matches.length,
              latestId: matches[0].id,
              latestService: matches[0].service_type,
              latestAt: matches[0].created_at,
            }
          : null,
      });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phoneKey, job?.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const name = (formData.customer_name || "").trim();
    if (!name) {
      setError("Please add the customer's name.");
      setLoading(false);
      return;
    }

    const dataToSave: any = {
      ...formData,
      customer_name: name,
      // Same storage format the booking assistant uses (local 8 digits for
      // SG numbers), so search and the "called before" hint line up.
      customer_phone: formatForStorage(formData.customer_phone) ?? ((formData.customer_phone || "").trim() || null),
      customer_address: (formData.customer_address || "").trim() || null,
      customer_unit_type: formData.customer_unit_type || null,
    };

    if (!dataToSave.visit_date) dataToSave.visit_date = null;
    if (!dataToSave.job_date) dataToSave.job_date = null;
    if (!dataToSave.visit_time) dataToSave.visit_time = null;
    if (!dataToSave.job_time) dataToSave.job_time = null;
    if (!dataToSave.assigned_to) dataToSave.assigned_to = null;
    if (!dataToSave.unit_count) dataToSave.unit_count = 1;
    if (!dataToSave.quoted_amount) dataToSave.quoted_amount = 0;

    if (isNew) {
      dataToSave.created_by = userId;
    }

    const response = await saveJob(dataToSave);

    if (response.error) {
      setError(response.error);
    } else if (response.savedJob) {
      // Calendar sync runs in the background so saving stays fast. A failure
      // shows on the job's own banner and the Sync Health page rather than
      // holding this modal open waiting on Google.
      onSave(response.savedJob);
    }

    setLoading(false);
  };


  const segment = (active: boolean) =>
    cn(
      "h-8 rounded-lg px-3 text-[13px] font-medium transition-colors",
      active ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink"
    );

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title={isNew ? "New job" : "Edit job"}
      description={isNew ? "Just the basics for now. You can add the rest from the job page later." : undefined}
      footer={
        <>
          <Button onClick={onClose} disabled={loading}>Cancel</Button>
          <Button type="submit" form="job-form" variant="primary" loading={loading}>
            {isNew ? "Create job" : "Save changes"}
          </Button>
        </>
      }
    >
      <form id="job-form" onSubmit={handleSave} className="flex flex-col gap-6">
        {error && (
          <div role="alert" className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-[13px] text-bad">
            {error}
          </div>
        )}

        {/* ── Customer ── */}
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink">Who it&apos;s for</h3>
          <Field label="Name" required htmlFor="job-customer-name">
            <Input
              id="job-customer-name"
              required
              autoFocus={isNew}
              placeholder="e.g. Tan Wei Ming"
              value={formData.customer_name || ""}
              onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone" htmlFor="job-customer-phone">
              <Input
                id="job-customer-phone"
                inputMode="tel"
                placeholder="9123 4567"
                value={formData.customer_phone || ""}
                onChange={(e) => setFormData({ ...formData, customer_phone: e.target.value })}
              />
            </Field>
            <Field label="Unit type" htmlFor="job-customer-unit">
              <Select
                id="job-customer-unit"
                value={formData.customer_unit_type || ""}
                onChange={(e) => setFormData({ ...formData, customer_unit_type: e.target.value })}
              >
                <option value="">Not sure yet</option>
                {UNIT_TYPES.map((ut) => <option key={ut} value={ut}>{ut}</option>)}
              </Select>
            </Field>
          </div>
          {earlierJobs && (
            <div className="rounded-xl border border-warn/25 bg-warn-soft px-3.5 py-2.5 text-[13px] leading-relaxed text-warn">
              This number has called before: {earlierJobs.count} earlier job{earlierJobs.count === 1 ? "" : "s"}, most recently{" "}
              {earlierJobs.latestService ? `${earlierJobs.latestService.toLowerCase()} on ` : ""}
              {new Date(earlierJobs.latestAt).toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" })}.{" "}
              <a href={`/dashboard/jobs/${earlierJobs.latestId}`} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
                Open it
              </a>
            </div>
          )}
          <Field label="Address" htmlFor="job-customer-address">
            <Input
              id="job-customer-address"
              placeholder="Block, street, unit number"
              value={formData.customer_address || ""}
              onChange={(e) => setFormData({ ...formData, customer_address: e.target.value })}
            />
          </Field>
          <PostalLookup onPick={(address) => setFormData((prev) => ({ ...prev, customer_address: address }))} />
        </section>

        {/* ── Job ── */}
        <section className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold text-ink">The job</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Service" htmlFor="job-service">
              <Select id="job-service" value={formData.service_type || "Installation"} onChange={(e) => setFormData({ ...formData, service_type: e.target.value })}>
                <option value="Installation">Installation</option>
                <option value="Servicing">Servicing</option>
              </Select>
            </Field>
            <Field label="How they found us" htmlFor="job-source">
              <Select id="job-source" value={formData.source || "Meta"} onChange={(e) => setFormData({ ...formData, source: e.target.value })}>
                {LEAD_SOURCES.map((s) => <option key={s} value={s}>{getSourceDisplay(s)}</option>)}
              </Select>
            </Field>
          </div>
        </section>

        {/* ── When ── */}
        <section className="flex flex-col gap-3 rounded-2xl border border-line bg-canvas p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-ink">{skipVisit ? "Installation" : "Site visit"}</h3>
            <div className="inline-flex rounded-[10px] bg-surface-muted p-1">
              <button type="button" className={segment(!skipVisit)} onClick={() => toggleSkipVisit(false)}>Book a site visit</button>
              <button type="button" className={segment(skipVisit)} onClick={() => toggleSkipVisit(true)}>Go straight to install</button>
            </div>
          </div>

          {skipVisit ? (
            <>
              <p className="text-[13px] leading-relaxed text-ink-muted">
                No site visit for this job.{isNew ? " It starts at Quotation Sent so you can quote straight away." : ""}{" "}Leave the date blank if it isn&apos;t confirmed yet.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Installation date" htmlFor="job-date">
                  <Input id="job-date" type="date" value={formData.job_date || ""} onChange={(e) => setFormData({ ...formData, job_date: e.target.value })} />
                </Field>
                <Field label="Time">
                  <TimePicker value={formData.job_time || ""} onChange={(val) => setFormData({ ...formData, job_time: val })} />
                </Field>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Visit date" required htmlFor="job-visit-date">
                <Input id="job-visit-date" type="date" required value={formData.visit_date || ""} onChange={(e) => setFormData({ ...formData, visit_date: e.target.value })} />
              </Field>
              <Field label="Time" required>
                <TimePicker value={formData.visit_time || ""} onChange={(val) => setFormData({ ...formData, visit_time: val })} />
              </Field>
            </div>
          )}
        </section>

        {/* ── Notes ── */}
        <Field label="Notes" htmlFor="job-notes" hint="Anything the engineer should know before going.">
          <Textarea
            id="job-notes"
            rows={3}
            placeholder="e.g. Low ceiling in the master bedroom"
            value={formData.notes || ""}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          />
        </Field>
      </form>
    </Modal>
  );
}
