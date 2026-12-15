/**
 * lib/alertCount.ts — how many things need a human (failed integrations and
 * quotes accepted online), for the sidebar badge. Cached for a minute: it is shown on every page, and a minute
 * of staleness is fine for a badge (the Alerts page itself is always live).
 */

import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAcceptedQuotes } from "@/app/services/quoteService";

export const getCachedAlertCount = unstable_cache(
  async (): Promise<number> => {
    const [{ count }, accepted] = await Promise.all([
      createAdminClient().from("sync_queue").select("id", { count: "exact", head: true }).not("last_error", "is", null),
      getAcceptedQuotes(),
    ]);
    return (count ?? 0) + accepted.length;
  },
  ["alert-count"],
  { tags: ["alerts"], revalidate: 60 }
);
