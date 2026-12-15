"use server";

/**
 * The only two things a customer can do, each limited to the one quote their
 * token opens. Deliberately no sign-in: holding the link is the permission.
 */

import { revalidatePath, revalidateTag } from "next/cache";
import * as QuoteService from "@/app/services/quoteService";

/** Called from the open page, so link previews and bots don't count as a view. */
export async function markViewed(token: string): Promise<void> {
  try {
    await QuoteService.markQuoteViewed(String(token));
  } catch (err) {
    console.error("[quote] could not record a view:", err);
  }
}

export async function accept(token: string, rawName: string): Promise<{ ok: boolean; error?: string }> {
  const name = String(rawName ?? "").replace(/\s+/g, " ").trim();
  if (name.length < 2) return { ok: false, error: "Please type your full name." };
  if (name.length > 120) return { ok: false, error: "That name is too long." };
  try {
    const outcome = await QuoteService.acceptQuote(String(token), name);
    if (outcome === "accepted") {
      revalidateTag("alerts", { expire: 0 });
      revalidatePath("/dashboard/jobs");
    }
    revalidatePath(`/q/${token}`);
    // Anything other than a fresh acceptance: the page reloads and explains itself.
    return { ok: outcome === "accepted" || outcome === "already_accepted" };
  } catch (err) {
    console.error("[quote] acceptance failed:", err);
    return { ok: false, error: "Something went wrong on our side. Please try again, or reply to us on WhatsApp." };
  }
}
