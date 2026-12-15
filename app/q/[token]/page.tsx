import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadPublicQuote } from "@/app/services/quoteService";
import { QuoteView } from "./QuoteView";

export const dynamic = "force-dynamic";

// Nothing personal here: WhatsApp shows this in its link preview.
export const metadata: Metadata = {
  title: "Your quotation — Above All Aircon",
  description: "View and accept your aircon quotation.",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function QuotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await loadPublicQuote(token);
  if (!result) notFound();
  return <QuoteView {...result} />;
}
