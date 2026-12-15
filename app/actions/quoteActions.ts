"use server";

import { revalidatePath } from "next/cache";
import { getApiAuthUser } from "@/lib/auth";
import * as QuoteService from "@/app/services/quoteService";

/** Creates (or replaces) the job's online quote link. Admins only. */
export async function createQuoteLink(
  jobId: string,
  input: { deposit: number; payTo: string; expiresOn: string }
): Promise<{ quote?: QuoteService.QuoteSummary; error?: string }> {
  const user = await getApiAuthUser();
  if (user?.role !== "admin") return { error: "Please sign in again." };
  const result = await QuoteService.createQuoteLink(jobId, input, user.id);
  if (result.quote) revalidatePath(`/dashboard/jobs/${jobId}`);
  return result;
}
