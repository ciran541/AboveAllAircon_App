/**
 * lib/depositInvoice.ts — an invoice that asks for the deposit and nothing else.
 *
 * Deposits can go to Letswork while Above All Aircon invoices the balance, so
 * this one must not show the job's full price next to the deposit. Pure.
 */

import { suggestedDeposit } from "@/lib/quoteTerms";

const cents = (n: unknown) => Math.round((Number(n) || 0) * 100);

/** The deposit to ask for: what was agreed (online quote or typed in), else what came in, else the usual 40%. */
export function depositToAsk({ agreed, collected, payable }: { agreed?: number | null; collected: number; payable: number }): number {
  return Number(agreed) || collected || suggestedDeposit(payable);
}

/**
 * The amounts on a full invoice. A deposit that has only partly come in shows
 * the agreed amount with what was received under it; otherwise the deposit is
 * simply what was collected. `payable` is the total less any voucher.
 */
export function invoiceMoney({ payable, agreed, depositReceived, balanceReceived }: { payable: number; agreed?: number | null; depositReceived: number; balanceReceived: number }) {
  const [total, asked, first, later] = [payable, agreed, depositReceived, balanceReceived].map(cents);
  const partDeposit = first > 0 && Math.min(asked, total) > first;
  const deposit = partDeposit ? Math.min(asked, total) : first;
  return {
    deposit: deposit / 100,
    partDeposit,
    balance: Math.max(0, total - deposit) / 100,
    partBalance: later > 0,
    stillToPay: Math.max(0, total - first - later) / 100,
  };
}

export type DepositStatus = { state: "pending" | "part" | "paid"; label: string; stillToPay: number };

export function depositStatus(due: number, received: number): DepositStatus {
  const left = Math.max(0, cents(due) - cents(received)) / 100;
  if (cents(received) <= 0) return { state: "pending", label: "PENDING", stillToPay: left };
  return left > 0 ? { state: "part", label: "PART PAID", stillToPay: left } : { state: "paid", label: "PAID", stillToPay: 0 };
}

/** S$1672, or S$1672.40 when there are cents. */
export const sgd = (n: number) => `S$${(Number(n) || 0).toFixed(cents(n) % 100 === 0 ? 0 : 2)}`;

const TOTAL_LINE = /^\W*(grand |sub ?)?total\b.*\d/i;
const PRICE = /[\s\-–—:=@+(]*(?:S?\$|SGD)\s*\d[\d,]*(?:\.\d+)?\s*(?:nett?|only|each)?\)?/gi;

/** The job's description with the prices taken out; a line that was only a price goes too. */
export function withoutPrices(lines: string[]): string[] {
  const kept: string[] = [];
  for (const line of lines) {
    if (TOTAL_LINE.test(line)) continue;
    const text = line.replace(PRICE, "").trimEnd();
    if (line.trim() && !/[\p{L}\p{N}]/u.test(text)) continue;
    // Removing a line can leave two gaps in a row.
    if (!text.trim() && !kept.at(-1)?.trim()) continue;
    kept.push(text);
  }
  while (kept.length && !kept.at(-1)!.trim()) kept.pop();
  return kept;
}
