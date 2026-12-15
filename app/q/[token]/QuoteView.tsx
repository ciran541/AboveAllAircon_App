import Image from "next/image";
import QRCode from "qrcode";
import type { QuoteLink, QuoteStatus } from "@/lib/onlineQuote";
import { PAY_TO, payNowPayload, paymentReference } from "@/lib/paynow";
import { AcceptForm, CopyButton, ViewMarker } from "./QuoteActions";

const money = (n: number) => "$" + n.toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const longDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00+08:00` : iso).toLocaleDateString("en-SG", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Singapore" });

const NOTICE: Record<Exclude<QuoteStatus, "open" | "accepted">, { title: string; body: string }> = {
  changed: { title: "This quote has been updated", body: "Please use the newest link we sent you. If you don't have one yet, reply to us on WhatsApp and we'll send it." },
  expired: { title: "This quote has expired", body: "Prices may have changed since we sent it. Reply to us on WhatsApp and we'll refresh it for you." },
  closed: { title: "This quote is no longer open", body: "If you'd still like to go ahead, reply to us on WhatsApp and we'll pick it up from there." },
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-canvas px-4 py-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <Image src="/logo.png" alt="Above All Aircon" width={140} height={90} priority className="h-auto self-center object-contain" />
        {children}
        <p className="pb-6 text-center text-[13px] text-ink-muted">Questions? Just reply to us in our WhatsApp chat.</p>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="mb-2 text-[15px] font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

const Text = ({ children }: { children: string }) => (
  <p className="text-sm leading-relaxed whitespace-pre-line text-ink-soft [overflow-wrap:anywhere]">{children.trim()}</p>
);

async function DepositCard({ quote }: { quote: QuoteLink }) {
  const company = PAY_TO[quote.pay_to];
  const reference = paymentReference(quote.job_id);
  const qr = await QRCode.toDataURL(payNowPayload({ payTo: quote.pay_to, amount: quote.deposit, reference }), {
    width: 560,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#1f1b16", light: "#ffffff" },
  });
  return (
    <Section title={`Pay the ${money(quote.deposit)} deposit`}>
      <p className="text-sm leading-relaxed text-ink-soft">
        Scan this with your bank app. On this phone, save the picture, then choose it from your gallery inside the app&apos;s PayNow scanner.
      </p>
      {/* A data: image made on the spot; next/image has nothing to optimise. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt={`PayNow QR code for ${money(quote.deposit)} to ${company.label}`} className="mx-auto mt-3 w-60 rounded-xl border border-line" />
      <a href={qr} download={`PayNow-${reference}.png`} className="mx-auto mt-3 flex h-11 w-60 items-center justify-center rounded-[10px] border border-line text-sm font-semibold text-ink hover:bg-surface-muted">
        Save QR picture
      </a>
      <dl className="mt-4 divide-y divide-line/70 border-t border-line text-sm">
        {[
          { label: "Pay to", value: company.label },
          { label: "UEN", value: company.uen, copy: true },
          { label: "Reference", value: reference, copy: true },
        ].map((row) => (
          <div key={row.label} className="flex min-h-12 items-center justify-between gap-3 py-2">
            <dt className="text-ink-muted">{row.label}</dt>
            <dd className="flex items-center gap-2 text-right font-medium text-ink">
              {row.value}
              {row.copy && <CopyButton text={row.value} label={row.label} />}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
        Before you confirm, check that your bank app shows <strong className="font-semibold text-ink">{company.label}</strong>. We&apos;ll message you once we&apos;ve received it.
      </p>
    </Section>
  );
}

export function QuoteView({ quote, status }: { quote: QuoteLink; status: QuoteStatus }) {
  const { snapshot } = quote;

  if (status !== "open" && status !== "accepted") {
    return (
      <Shell>
        <section className="rounded-2xl border border-line bg-surface px-6 py-10 text-center">
          <h1 className="text-lg font-semibold text-ink">{NOTICE[status].title}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-soft">{NOTICE[status].body}</p>
        </section>
      </Shell>
    );
  }

  return (
    <Shell>
      {status === "open" && <ViewMarker token={quote.token} />}

      {status === "accepted" ? (
        <section className="rounded-2xl border border-good/25 bg-good-soft p-5">
          <h1 className="text-lg font-semibold text-good">Thank you, {quote.accepted_name}</h1>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">
            You accepted this quote on {longDate(quote.accepted_at!)}. We&apos;ll be in touch to set your installation date.
          </p>
        </section>
      ) : (
        <header className="px-1 text-center">
          <h1 className="text-xl font-semibold tracking-tight text-ink">Hi {snapshot.customer_name}, here&apos;s your quotation</h1>
          <p className="mt-1 text-sm text-ink-muted">Valid until {longDate(quote.expires_on)}</p>
        </header>
      )}

      {status === "accepted" && quote.deposit > 0 && <DepositCard quote={quote} />}

      <section className="rounded-2xl border border-line bg-surface p-5">
        <dl className="flex flex-col gap-1.5 text-sm">
          {snapshot.voucher > 0 && (
            <>
              <div className="flex justify-between text-ink-soft"><dt>Quoted</dt><dd className="tabular-nums">{money(snapshot.quoted)}</dd></div>
              <div className="flex justify-between text-good"><dt>SG Climate Voucher</dt><dd className="tabular-nums">−{money(snapshot.voucher)}</dd></div>
            </>
          )}
          <div className="flex items-baseline justify-between"><dt className="font-medium text-ink">Total</dt><dd className="text-2xl font-semibold text-ink tabular-nums">{money(quote.amount)}</dd></div>
          {quote.deposit > 0 && (
            <div className="flex justify-between border-t border-line pt-2.5 text-ink-soft"><dt>Deposit to confirm</dt><dd className="font-medium text-ink tabular-nums">{money(quote.deposit)}</dd></div>
          )}
        </dl>
      </section>

      <Section title="What you're getting"><Text>{snapshot.breakdown}</Text></Section>
      {snapshot.materials.trim() && <Section title="Materials"><Text>{snapshot.materials}</Text></Section>}
      {snapshot.warranty.trim() && <Section title="Warranty"><Text>{snapshot.warranty}</Text></Section>}
      {snapshot.address && <Section title="Installation address"><Text>{snapshot.address}</Text></Section>}
      <Section title="Terms">
        <Text>{snapshot.deposit_terms}</Text>
        <div className="mt-4"><Text>{snapshot.installation_terms}</Text></div>
      </Section>

      {status === "open" && (
        <section className="rounded-2xl border border-brand/25 bg-surface p-5 shadow-card">
          <h2 className="mb-3 text-[15px] font-semibold text-ink">Happy to go ahead?</h2>
          <AcceptForm token={quote.token} total={money(quote.amount)} />
        </section>
      )}
    </Shell>
  );
}
