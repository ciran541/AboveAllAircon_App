import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCachedStaffProfiles } from "@/lib/staffCache";
import {
  JOB_APPOINTMENT_SELECT,
  addDays,
  expandJobsToAppointments,
  todayInBusinessTz,
  type AppointmentJob,
} from "@/lib/appointments";
import { loadAttentionLists, staffNameMap } from "../attentionData";
import { greetingFor } from "@/lib/friendlyDate";
import OverviewClient from "./OverviewClient";

export const dynamic = "force-dynamic";

/** Days of schedule loaded up front, so the day strip needs no refetch. */
const STRIP_DAYS = 7;

export default async function OverviewPage() {
  const user = await requireAdmin();

  // Resolved here, in the business timezone, so the server and the browser
  // agree on "morning" and the page never flickers on hydration.
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Singapore" }).format(new Date())
  );
  const firstName = (user.fullName || "").trim().split(/\s+/)[0] || null;
  const greeting = firstName ? `${greetingFor(hour)}, ${firstName}` : greetingFor(hour);

  const supabase = await createClient();

  // "Today" must be resolved in the business timezone, not the server's UTC —
  // see todayInBusinessTz() for why.
  const today = todayInBusinessTz();
  const stripEnd = addDays(today, STRIP_DAYS - 1);

  const [scheduleRes, attention, profiles] = await Promise.all([
    // Appointments across the visible strip. A job lands here if *any* of its
    // three slot dates falls in range — the same cross-column OR the Jobs page
    // uses for its date filter.
    supabase
      .from("jobs")
      .select(JOB_APPOINTMENT_SELECT)
      .or(
        `and(visit_date.gte.${today},visit_date.lte.${stripEnd}),` +
          `and(job_date.gte.${today},job_date.lte.${stripEnd}),` +
          `and(second_visit_date.gte.${today},second_visit_date.lte.${stripEnd})`
      )
      .limit(400),

    // Shared with the Alerts inbox.
    loadAttentionLists(today),

    getCachedStaffProfiles(),
  ]);

  const scheduleJobs = (scheduleRes.data ?? []) as unknown as AppointmentJob[];

  // Only a fallback for the (currently unused) assigned_to link — the real
  // assignee lives in engineer_name. See resolveAssignee().
  const staffNames = staffNameMap(profiles);

  const appointments = expandJobsToAppointments(scheduleJobs, staffNames).filter(
    (appointment) => appointment.date >= today && appointment.date <= stripEnd
  );

  return (
    <OverviewClient
      greeting={greeting}
      today={today}
      stripDays={STRIP_DAYS}
      appointments={appointments}
      attention={attention}
    />
  );
}
