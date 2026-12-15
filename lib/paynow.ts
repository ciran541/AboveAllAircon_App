/**
 * lib/paynow.ts — the text inside a PayNow QR code (SGQR / EMVCo format).
 *
 * The QR carries the company UEN, a fixed amount and a reference, so the
 * customer can't mistype any of them. It is one-way: a bank never tells this
 * app that a PayNow arrived, so deposits are still marked received by hand.
 */

export const PAY_TO = {
  above_all: { label: "Above All Aircon Pte Ltd", uen: "202538280D" },
  letswork: { label: "Letswork Pte Ltd", uen: "202213844N" },
} as const;

export type PayTo = keyof typeof PAY_TO;

export const isPayTo = (value: unknown): value is PayTo => typeof value === "string" && Object.hasOwn(PAY_TO, value);

/** Each field is id + two-digit length + value. */
function field(id: string, value: string): string {
  if (value.length > 99) throw new Error(`PayNow field ${id} is too long.`);
  return id + String(value.length).padStart(2, "0") + value;
}

/** CRC-16/CCITT-FALSE, the checksum every EMVCo QR ends with. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function payNowPayload({ payTo, amount, reference }: { payTo: PayTo; amount: number; reference: string }): string {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("A PayNow QR needs an amount above zero.");
  const { label, uen } = PAY_TO[payTo];
  const body =
    field("00", "01") +
    field("01", "12") + // one-time: this amount, this quote
    field("26", field("00", "SG.PAYNOW") + field("01", "2") + field("02", uen) + field("03", "0")) + // 2 = UEN, 0 = amount locked
    field("52", "0000") +
    field("53", "702") + // SGD
    field("54", amount.toFixed(2)) +
    field("58", "SG") +
    field("59", label.slice(0, 25)) +
    field("60", "Singapore") +
    field("62", field("01", reference.replace(/[^A-Za-z0-9]/g, "").slice(0, 25))) +
    "6304";
  return body + crc16(body);
}

/** "AA1A2B3C4D" — short enough to read off a bank statement and find the job. */
export const paymentReference = (jobId: string) => `AA${jobId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
