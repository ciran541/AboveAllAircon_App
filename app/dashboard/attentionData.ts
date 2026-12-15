/**
 * The "needs attention" lists, loaded the same way for the Today page and
 * the Alerts inbox. Server only.
 */

import { createClient } from "@/lib/supabase/server";
import { getCachedStaffProfiles } from "@/lib/staffCache";
import { JOB_ATTENTION_SELECT } from "@/lib/appointments";
import { buildAttentionLists, type AttentionJob, type AttentionLists } from "@/lib/attention";

/** Ceiling on the open-job scan behind the attention lists. */
const OPEN_JOB_LIMIT = 500;

/** Staff id → display name; only a fallback, the real assignee is engineer_name. */
export function staffNameMap(profiles: any[]): Map<string, string> {
  return new Map<string, string>(
    (profiles ?? []).map((profile: any) => [
      profile.id as string,
      (profile.full_name || profile.name || "Assigned staff") as string,
    ])
  );
}

export async function loadAttentionLists(today: string): Promise<AttentionLists> {
  const supabase = await createClient();
  const [openJobsRes, profiles] = await Promise.all([
    // Everything still open, plus completed-but-unpaid, which the receivables
    // rule needs and `status = 'open'` alone would miss.
    supabase
      .from("jobs")
      .select(JOB_ATTENTION_SELECT)
      .or(`status.eq.open,status.is.null,and(stage.eq.Completed,payment_status.eq.Pending)`)
      .order("created_at", { ascending: false })
      .limit(OPEN_JOB_LIMIT),
    getCachedStaffProfiles(),
  ]);
  const openJobs = (openJobsRes.data ?? []) as unknown as AttentionJob[];
  return buildAttentionLists(openJobs, today, staffNameMap(profiles));
}
