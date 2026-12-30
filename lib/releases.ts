/**
 * lib/releases.ts — the "What's new" guide people see after an update.
 *
 * To announce an update: add an entry at the TOP of RELEASES. Everyone gets
 * that guide once, the next time they open the app; someone who missed earlier
 * ones gets them together. Skip it for small fixes.
 *
 * Writing steps: one idea each, what to do rather than how it was built, at
 * most about seven. `target` is the CSS selector of the thing to point at
 * (prefer a data-tour attribute, which survives restyling). A step whose
 * target isn't on screen still shows, in the middle of the page.
 */

import type { UserRole } from "@/lib/auth";

export type TourStep = {
  title: string;
  body: string;
  /** Page to open for this step; leave out to stay where you are. */
  page?: string;
  target?: string;
};

export type Release = {
  /** Never reuse or change an id: it's how we know who has seen it. */
  id: string;
  title: string;
  intro: string;
  /** Staff only see the Salary page, so most guides are for admins. */
  roles: UserRole[];
  steps: TourStep[];
};

export const RELEASES: Release[] = [
  {
    id: "2026-12-30-simpler-documents",
    title: "Simpler quotations, invoices and receipts",
    intro: "Same documents and same rules, on a tidier screen. The things you check most are at the top.",
    roles: ["admin"],
    steps: [
      {
        title: "Simpler quotations, invoices and receipts",
        body: "Open a job and click Quotation, Invoice or Receipt. Check the amounts and company at the top. For customer details, numbers and dates, materials or terms, click Change on that line.",
      },
    ],
  },
  {
    id: "2026-12-30-part-payments",
    title: "New: part payments on invoices",
    intro: "Invoices now show how much of the deposit or balance has come in, and what's still to pay.",
    roles: ["admin"],
    steps: [
      {
        title: "New: part payments on invoices",
        body: "Open a job and click Invoice. Under Amounts, fill in the deposit agreed, the deposit received and the balance received. The invoice then shows what came in and what's still to pay.",
      },
    ],
  },
  {
    id: "2026-12-29-invoice-no-date",
    title: "New: invoices without an installation date",
    intro: "You can now make an invoice before the installation date is set.",
    roles: ["admin"],
    steps: [
      {
        title: "New: invoices without an installation date",
        body: "Open a job and click Invoice, even if no date is set yet. The date line is left off. If the job has a date you don't want to show, click Change next to Number, dates and staff, and clear it.",
      },
    ],
  },
  {
    id: "2026-12-25-payroll",
    title: "Salary has been redesigned",
    intro: "One place to log time and one place to pay everyone. Pay is calculated the same way as before. Want a quick look?",
    roles: ["admin"],
    steps: [
      {
        title: "Supervisor: Time & leave",
        body: "Overtime, leave and MC are now on one calendar. Click any day to fill it in, or click a date to do the whole team. This computer remembers the tab you used last.",
        page: "/dashboard/salary",
        target: "[data-tour=salary-time]",
      },
      {
        title: "Admin: Payroll",
        body: "Everyone's pay for the month on one line each. It updates by itself, so there's nothing to recalculate. Click a worker to see how the amount is worked out.",
        page: "/dashboard/salary",
        target: "[data-tour=salary-payroll]",
      },
      {
        title: "Approve, pay, sign",
        body: "Approve when the amounts are right, mark as paid after the bank transfer, then the worker signs. Approved pay is locked. If something was wrong, open the worker and click Reopen.",
        page: "/dashboard/salary",
        target: "[data-tour=payroll-actions]",
      },
      {
        title: "Pay rises start from a month",
        body: "When you change someone's basic pay in Workers, choose the month it starts. Earlier months keep the old pay.",
        page: "/dashboard/salary",
        target: "[data-tour=salary-workers]",
      },
    ],
  },
  {
    id: "2026-12-24-leave-mc",
    title: "New: leave and MC days",
    intro: "On the Salary page, open Time & leave and click \"Add leave days\" or \"Add MC days\". The pay is worked out for you.",
    roles: ["admin", "staff"],
    steps: [
      {
        title: "New: leave and MC days",
        body: "On the Salary page, open Time & leave and click \"Add leave days\" or \"Add MC days\". The pay is worked out for you.",
        page: "/dashboard/salary",
      },
    ],
  },
  {
    id: "2026-12-17-deposit-invoice",
    title: "New: deposit-only invoices",
    intro: "Open a job, click Invoice and choose Letswork next to \"Customer pays to\". It asks for the deposit only and says Pending. When the money arrives, click \"Mark as received\".",
    roles: ["admin"],
    steps: [
      {
        title: "New: deposit-only invoices",
        body: "Open a job, click Invoice and choose Letswork next to \"Customer pays to\". It asks for the deposit only and says Pending. When the money arrives, click \"Mark as received\".",
      },
    ],
  },
  {
    id: "2026-12-16-letswork",
    title: "New: Letswork logo",
    intro: "Open a job and click Quotation, Invoice or Receipt. Pick the logo next to \"Logo at the top\" and the UEN next to \"Customer pays to\". You can mix them.",
    roles: ["admin"],
    steps: [
      {
        title: "New: Letswork logo",
        body: "Open a job and click Quotation, Invoice or Receipt. Pick the logo next to \"Logo at the top\" and the UEN next to \"Customer pays to\". You can mix them.",
      },
    ],
  },
  {
    id: "2026-12-15-revamp",
    title: "The app has been updated",
    intro: "It looks different, but your jobs are all here and the stages are the same. Want a quick look at what changed? It takes about a minute.",
    roles: ["admin"],
    steps: [
      {
        title: "Find any job quickly",
        body: "Click here or press Ctrl+K on any page, then type a name, phone number or address.",
        target: "[data-tour=search]",
      },
      {
        title: "Start with what's urgent",
        body: "Click one to see only those jobs, like the ones that are overdue or waiting for payment. Click it again to see everything.",
        page: "/dashboard/jobs",
        target: "[data-tour=quick-filters]",
      },
      {
        title: "Click a job to open it",
        body: "Name, phone and address are now on the job itself, so there's no Customers page. Inside, click any detail to change it. If you move a job by mistake, use Undo in the corner.",
        page: "/dashboard/jobs",
        target: ".job-card-v2",
      },
      {
        title: "Customer didn't go ahead?",
        body: "Don't delete the job. Switch to List, tick it and choose \"Mark as lost\". You can tick several at once.",
        page: "/dashboard/jobs",
        target: "[data-tour=view-switch]",
      },
      {
        title: "Customers can accept quotes online",
        body: "When you save a quotation, the WhatsApp message includes a link. The customer accepts on their phone and gets a PayNow QR for the deposit. The app can't see payments, so always check the bank first.",
      },
      {
        title: "Check Alerts every morning",
        body: "This replaces Sync Log. It shows accepted quotes, calendar problems and payments to follow up.",
        target: "[data-tour=alerts]",
      },
      {
        title: "That's it",
        body: "You can open this guide again from here at any time.",
        target: "[data-tour=whats-new]",
      },
    ],
  },
];

/** Guides for this role, newest first. */
export const releasesFor = (role: UserRole, releases: Release[] = RELEASES) =>
  releases.filter((r) => r.roles.includes(role) && r.steps.length > 0);

/** Longer than this and nobody finishes it. */
export const MAX_STEPS = 9;

/**
 * One guide made of everything after `seen` (the id last seen; "" for never),
 * newest first, introduced by the oldest. With nothing new, it's the recent
 * ones again, for people who reopen it.
 */
export function guideSince(seen: string, releases: Release[]): Release | null {
  const at = releases.findIndex((r) => r.id === seen);
  const wanted = at > 0 ? releases.slice(0, at) : releases;
  const parts: Release[] = [];
  let steps = 0;
  for (const r of wanted) {
    if (parts.length && steps + r.steps.length > MAX_STEPS) break;
    parts.push(r);
    steps += r.steps.length;
  }
  const oldest = parts.at(-1);
  return oldest ? { ...oldest, id: parts[0].id, steps: parts.flatMap((r) => r.steps) } : null;
}
