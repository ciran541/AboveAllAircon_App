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
    id: "2026-12-24-leave-mc",
    title: "New: leave and MC days",
    intro: "On the Salary page, open Overtime & leave and click \"Add leave days\" or \"Add MC days\". Pay is worked out for you, and payslips that aren't signed yet update on their own.",
    roles: ["admin", "staff"],
    steps: [
      {
        title: "New: leave and MC days",
        body: "On the Salary page, open Overtime & leave and click \"Add leave days\" or \"Add MC days\". Pay is worked out for you, and payslips that aren't signed yet update on their own.",
        page: "/dashboard/salary",
      },
    ],
  },
  {
    id: "2026-12-17-deposit-invoice",
    title: "New: deposit-only invoices",
    intro: "Open a job, click Invoice and choose Letswork under Payment Company Selection. It asks for the deposit only and says Pending. When the money arrives, click \"Mark as received\".",
    roles: ["admin"],
    steps: [
      {
        title: "New: deposit-only invoices",
        body: "Open a job, click Invoice and choose Letswork under Payment Company Selection. It asks for the deposit only and says Pending. When the money arrives, click \"Mark as received\".",
      },
    ],
  },
  {
    id: "2026-12-16-letswork",
    title: "New: Letswork logo",
    intro: "Open a job and click Quotation, Invoice or Receipt. Use Logo Selection to switch the logo, and Payment Company Selection to switch the UEN. You can mix them.",
    roles: ["admin"],
    steps: [
      {
        title: "New: Letswork logo",
        body: "Open a job and click Quotation, Invoice or Receipt. Use Logo Selection to switch the logo, and Payment Company Selection to switch the UEN. You can mix them.",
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
