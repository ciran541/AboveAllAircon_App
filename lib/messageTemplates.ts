/**
 * lib/messageTemplates.ts — ready-to-send WhatsApp messages for a job.
 *
 * Written the way the office would type them: the customer's name, the actual
 * date, one clear ask. Every one is editable before sending.
 */

import { dateForCustomer } from "@/lib/friendlyDate";
import { getStageDisplay } from "@/lib/constants";
import { todayInBusinessTz } from "@/lib/appointments";

const BUSINESS = "Above All Aircon";

export type TemplateJob = {
  stage: string;
  customer_name?: string | null;
  customer_address?: string | null;
  service_type?: string | null;
  visit_date?: string | null;
  visit_time?: string | null;
  job_date?: string | null;
  job_time?: string | null;
  second_visit_date?: string | null;
  second_visit_time?: string | null;
  expiry_date?: string | null;
  quoted_amount?: number | string | null;
  deposit_collected?: number | string | null;
  final_payment_collected?: number | string | null;
  cv_redeemed?: boolean | null;
  cv_amount?: number | string | null;
};

export type MessageTemplate = {
  id: string;
  label: string;
  /** Stages (display labels) where this is the obvious message to send. */
  suggestedFor: string[];
  build: (job: TemplateJob, today?: string) => string;
};

/**
 * The name to greet. The office prefixes names with where the lead came from
 * ("YME Shah Azmi", "WA Foh Swee Fung"), which a customer must never see. The
 * rest is kept whole: the first word of "Tan Wei Ming" is the surname.
 */
export function greetingName(name: string | null | undefined): string {
  const cleaned = (name ?? "").trim().replace(/^(?:YME|WA|ID|Meta|FB)\b[\s:.\-–]*(?=\S)/i, "").trim();
  return cleaned || "there";
}
const service = (job: TemplateJob) => (job.service_type ? job.service_type.toLowerCase() : "aircon work");
const num = (v: unknown) => Number(v) || 0;

/** What's still owed, matching the job page's own sum. */
export function balanceOf(job: TemplateJob): number {
  return Math.max(
    0,
    num(job.quoted_amount) - num(job.deposit_collected) - (job.cv_redeemed ? num(job.cv_amount) : 0) - num(job.final_payment_collected)
  );
}

const money = (n: number) => "$" + n.toLocaleString("en-SG", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export const MESSAGE_TEMPLATES: MessageTemplate[] = [
  {
    id: "visit-reminder",
    label: "Site visit reminder",
    suggestedFor: ["Site Visit Scheduled"],
    build: (job, today) => {
      const when = dateForCustomer(job.visit_date, job.visit_time, today);
      return [
        `Hi ${greetingName(job.customer_name)}, this is ${BUSINESS}.`,
        `Just a reminder that our engineer will come by for the site visit${when ? ` ${when}` : ""}${job.customer_address ? ` at ${job.customer_address}` : ""}.`,
        `If the timing no longer works, just reply here and we'll find another slot. Thank you!`,
      ].join(" ");
    },
  },
  {
    id: "job-reminder",
    label: "Installation reminder",
    suggestedFor: ["Job Scheduled", "First Visit"],
    build: (job, today) => {
      const when = dateForCustomer(job.job_date, job.job_time, today);
      return [
        `Hi ${greetingName(job.customer_name)}, this is ${BUSINESS}.`,
        `A quick reminder that our team is scheduled for your ${service(job)}${when ? ` ${when}` : ""}${job.customer_address ? ` at ${job.customer_address}` : ""}.`,
        `Please make sure someone is home to let us in. See you then!`,
      ].join(" ");
    },
  },
  {
    id: "second-visit-reminder",
    label: "Second visit reminder",
    suggestedFor: ["Second Visit"],
    build: (job, today) => {
      const when = dateForCustomer(job.second_visit_date, job.second_visit_time, today);
      return [
        `Hi ${greetingName(job.customer_name)}, this is ${BUSINESS}.`,
        `Our team will be back${when ? ` ${when}` : ""} to complete your ${service(job)}.`,
        `Reply here if you need to change the time. Thank you!`,
      ].join(" ");
    },
  },
  {
    id: "quote-follow-up",
    label: "Quote follow-up",
    suggestedFor: ["Quotation Sent"],
    build: (job, today) => {
      // Never tell a customer a quote "is valid until" a day that has passed.
      const expiresOn = job.expiry_date?.slice(0, 10) ?? "";
      const expiry = expiresOn >= (today ?? todayInBusinessTz()) ? dateForCustomer(expiresOn, null, today)?.replace(/^on /, "") : null;
      return [
        `Hi ${greetingName(job.customer_name)}, this is ${BUSINESS}.`,
        `Just checking in on the quotation we sent for your ${service(job)}. Happy to answer any questions or adjust anything.`,
        expiry ? `The quote is valid until ${expiry}.` : "",
        `Let us know when you'd like to go ahead!`,
      ].filter(Boolean).join(" ");
    },
  },
  {
    id: "payment-reminder",
    label: "Payment reminder",
    suggestedFor: ["Job Done (Payment Pending)"],
    build: (job) => {
      const owed = balanceOf(job);
      return [
        `Hi ${greetingName(job.customer_name)}, thank you for choosing ${BUSINESS}.`,
        owed > 0
          ? `A gentle reminder that ${money(owed)} is still outstanding for your ${service(job)}.`
          : `A gentle reminder that payment for your ${service(job)} is still outstanding.`,
        `Please let us know once it's done, or reply here if you have any questions. Thank you!`,
      ].join(" ");
    },
  },
  {
    id: "thank-you",
    label: "Thank you",
    suggestedFor: ["Completed"],
    build: (job) =>
      [
        `Hi ${greetingName(job.customer_name)}, thank you for choosing ${BUSINESS}!`,
        `We hope you're enjoying the cool air. If anything doesn't feel right with your ${service(job)}, just message us here.`,
        `And if you were happy with our work, a quick review would mean a lot to our small team.`,
      ].join(" "),
  },
];

/** Templates for this job, the ones that fit its stage first. */
export function templatesFor(job: TemplateJob): { template: MessageTemplate; suggested: boolean }[] {
  const stage = getStageDisplay(job.stage);
  const list = MESSAGE_TEMPLATES.map((template) => ({ template, suggested: template.suggestedFor.includes(stage) }));
  return [...list.filter((t) => t.suggested), ...list.filter((t) => !t.suggested)];
}
