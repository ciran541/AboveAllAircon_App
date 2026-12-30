"use client";

import React, { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { cn } from '@/components/ui/cn';
import { useToast } from '@/components/ui/Toast';
import { DocumentPreview, buildPdf } from './DocumentPreview';
import type { InvoiceData } from './InvoicePDF';
import { saveJob } from '@/app/actions/jobActions';
import { useRouter } from 'next/navigation';
import { depositStatus, depositToAsk, invoiceMoney, sgd } from '@/lib/depositInvoice';
import type { PayTo } from '@/lib/paynow';
import { DEPOSIT_TERMS, INSTALLATION_TERMS, suggestedDeposit } from '@/lib/quoteTerms';

interface InvoicePreviewModalProps {
  job: any;
  onClose: () => void;
  documentType?: 'invoice' | 'quotation' | 'receipt';
  /** Deposit asked for on the job's online quote, when there is one. */
  quoteDeposit?: number | null;
  /** Which company that quote's deposit goes to, so the document matches. */
  quotePayTo?: PayTo;
  onUpdateJob?: (updates: any) => void;
}

// Helper to join array fields for textarea editing
const arrToText = (arr: string[]) => arr.join('\n');
// Space-sensitive: preserve every line exactly as typed — leading/indent spaces AND
// blank lines (rendered as a one-line vertical gap by the PDF).
const textToArr = (text: string) => text.split('\n');

export default function InvoicePreviewModal({ job, onClose, documentType = 'invoice', quoteDeposit = null, quotePayTo, onUpdateJob }: InvoicePreviewModalProps) {
  const [mounted, setMounted] = useState(false);
  const router = useRouter();
  const toast = useToast();

  const isQuotation = documentType === 'quotation';
  const isReceipt = documentType === 'receipt';
  const defaultQuoted = Number(job?.quoted_amount || 0);
  const existingDeposit = Number(job?.deposit_collected || 0);
  const existingFinalPayment = Number(job?.final_payment_collected || 0);
  const defaultDeposit = (isQuotation && existingDeposit === 0) ? (quoteDeposit ?? suggestedDeposit(defaultQuoted)) : existingDeposit;
  // Letswork collects deposits; once that's in, the next invoice is the balance,
  // which comes from Above All Aircon.
  const startWithLetswork = quotePayTo === 'letswork' && (isQuotation || (!isReceipt && existingDeposit < Number(quoteDeposit || 0)));
  // For receipt: balance = 0 (fully paid). For invoice: compute remaining.
  const defaultBalance = isReceipt
    ? 0
    : defaultQuoted - defaultDeposit - (job?.cv_redeemed ? Number(job?.cv_amount || 0) : 0);

  // ── Structured PDF data ──────────────────────────────────────────────────
  const [data, setData] = useState<InvoiceData>({
    invoiceNo: (() => {
      const now = new Date();
      const day = now.getDate().toString().padStart(2, '0');
      const month = (now.getMonth() + 1).toString().padStart(2, '0');
      const min = now.getMinutes().toString().padStart(2, '0');
      return `AA${day}${month}${min}`;
    })(),
    dateStr: job?.created_at ? new Date(job.created_at).toLocaleDateString('en-GB') : '',
    attnBy: job?.engineer_name || job?.assigned_staff?.full_name || job?.assigned_staff?.name || 'Jackie',
    customerName: job?.customer_name || '',
    customerAddress: job?.customer_address || '-',
    customerPhone: job?.customer_phone || '-',

    units: job?.quotation_breakdown
      ? textToArr(job.quotation_breakdown)
      : [
          'MXY4H33VG (Outdoor Unit)',
          'MSXYFP24VG (Indoor Unit)',
          'MSXYFP13VG (Indoor Unit)',
          'MSXYFP10VG x 2 (Indoor Unit)',
          '24k, 12k, 9k, 9k BTU',
        ],

    materials: job?.quotation_materials
      ? textToArr(job.quotation_materials)
      : [
          '22swg copper pipings',
          'Keystone cables 3c40/3c70 (local brand)',
          '1/2 inch class 0 kflex',
          '16mm drainage pipe with insulation',
          'DNE TRUNKINGS',
        ],
    warranty: job?.quotation_warranty
      ? textToArr(job.quotation_warranty)
      : [
          '5 years compressor by Mitsubishi',
          '1 year fan coil by Mitsubishi',
          '3 years workmanship for the new pippings work',
        ],

    quotedAmount: defaultQuoted,
    depositCollected: defaultDeposit,
    balance: defaultBalance,
    jobDateStr: job?.job_date ? new Date(job.job_date).toLocaleDateString('en-GB') : '',
    isQuotation,
    cvRedeemed: Boolean(job?.cv_redeemed),
    cvAmount: Number(job?.cv_amount || 300),
    paymentCompany: startWithLetswork ? 'Letswork' : 'Above All Aircon',
    logoCompany: startWithLetswork && !isQuotation ? 'Letswork' : 'Above All Aircon',
    depositOnly: startWithLetswork && !isQuotation,
    hideJobPrices: true,
    hideMaterialsHeading: false,
    hideWarranty: false,
    fullyPaid: isReceipt,
    finalPaymentCollected: existingFinalPayment,
    disclaimerText: INSTALLATION_TERMS,
    depositTermsText: DEPOSIT_TERMS,
    balancePaymentTermsText: `In the event the Client fails to remit payment within seven (7) calendar days of the invoice date, Above All Aircon Pte Ltd reserves the right to exercise any or all of the following remedies:

• Suspension of Services: Above All Aircon may immediately pause all active project workflows, production, and deliveries without liability for any resulting delays. Services will resume only upon receipt of the outstanding balance in cleared funds.

• Late Payment Interest: Overdue balances will accrue interest at a rate of 1.5% per month (or the maximum rate permitted by law), calculated daily from the original due date until fully paid.

• Collection Costs: The Client agrees to indemnify Above All Aircon for all reasonable costs incurred in recovering overdue amounts, including legal fees and third-party collection agency expenses.`,
  });

  // ── Textarea mirror state (arrays → editable text) ───────────────────────
  const [unitsText, setUnitsText] = useState(() => arrToText(data.units));
  const [materialsText, setMaterialsText] = useState(() => arrToText(data.materials));
  const [warrantyText, setWarrantyText] = useState(() => arrToText(data.warranty));

  const [standardBalanceTerms] = useState(data.balancePaymentTermsText);

  useEffect(() => { setMounted(true); }, []);

  // Generic scalar field handler
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const target = e.target as HTMLInputElement;
    const { name, value, type, checked } = target;
    setData(prev => {
      const next = { ...prev, [name]: type === 'checkbox' ? checked : value } as any;
      if (name === 'quotedAmount' || name === 'depositCollected' || name === 'cvAmount' || name === 'cvRedeemed') {
        const q = parseFloat(next.quotedAmount) || 0;
        const d = parseFloat(next.depositCollected) || 0;
        const c = parseFloat(next.cvAmount) || 0;
        const r = !!next.cvRedeemed;
        next.quotedAmount = q;
        next.depositCollected = d;
        next.cvAmount = c;
        next.balance = q - d - (r ? c : 0);
      }
      return next as InvoiceData;
    });
  };

  // Array field handlers — keep textarea text in sync, push parsed array to data
  const handleUnitsChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setUnitsText(e.target.value);
    setData(prev => ({ ...prev, units: textToArr(e.target.value) }));
  };
  const handleMaterialsChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMaterialsText(e.target.value);
    setData(prev => ({ ...prev, materials: textToArr(e.target.value) }));
  };
  const handleWarrantyChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setWarrantyText(e.target.value);
    setData(prev => ({ ...prev, warranty: textToArr(e.target.value) }));
  };
  const handleDisclaimerChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setData(prev => ({ ...prev, disclaimerText: e.target.value }));
  };
  const handleDepositTermsChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setData(prev => ({ ...prev, depositTermsText: e.target.value }));
  };
  const handleBalancePaymentTermsChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setData(prev => ({ ...prev, balancePaymentTermsText: e.target.value }));
  };

  // ── Deposit-only invoice ──────────────────────────────────────────────────
  const canBeDepositOnly = !isQuotation && !isReceipt;
  const depositOnly = canBeDepositOnly && !!data.depositOnly;
  const setCompany = (paymentCompany: 'Above All Aircon' | 'Letswork') =>
    setData(prev => ({ ...prev, paymentCompany, depositOnly: canBeDepositOnly && paymentCompany === 'Letswork' }));
  // As it was on opening: `job` follows the typing here, and recording a part
  // payment must not shrink the deposit being asked for.
  const [collectedOnOpening] = useState(existingDeposit);
  const [agreedOnOpening] = useState(Number(quoteDeposit) || Number(job?.deposit_amount) || 0);
  const payable = data.quotedAmount - (data.cvRedeemed ? data.cvAmount || 0 : 0);
  /** null = not typed here: what was agreed before, or on a deposit invoice the usual 40%. */
  const [typedDepositDue, setTypedDepositDue] = useState<string | null>(null);
  const agreedDeposit = typedDepositDue !== null ? Number(typedDepositDue) || 0 : agreedOnOpening;
  const depositDue = typedDepositDue !== null
    ? agreedDeposit
    : depositToAsk({ agreed: agreedOnOpening, collected: collectedOnOpening, payable });
  const deposit = depositStatus(depositDue, data.depositCollected);
  /** Paid after the deposit; kept as typed so that decimals can be entered. */
  const [balanceReceivedText, setBalanceReceivedText] = useState(existingFinalPayment ? String(existingFinalPayment) : '');
  const balanceReceived = Number(balanceReceivedText) || 0;
  const { stillToPay } = invoiceMoney({ payable, agreed: agreedDeposit, depositReceived: data.depositCollected, balanceReceived });
  /** What the customer owes once this document's amounts are paid. */
  const owed = canBeDepositOnly ? stillToPay : data.balance;
  const pdfData: InvoiceData = { ...data, depositOnly, depositDue: depositOnly ? depositDue : agreedDeposit, finalPaymentCollected: balanceReceived };
  const markDepositReceived = () =>
    setData(prev => ({ ...prev, depositCollected: depositDue, balance: prev.quotedAmount - depositDue - (prev.cvRedeemed ? prev.cvAmount || 0 : 0) }));

  // ── Saving ────────────────────────────────────────────────────────────────
  // Only the boxes someone changed here are written back. This used to save 1.5s
  // after opening, untouched: a quotation recorded its *suggested* deposit as
  // money already collected, and jobs without a quote got the sample text.
  const toSave = {
    quoted_amount: data.quotedAmount,
    // On a quotation this box is the deposit being asked for, not received.
    ...(isQuotation ? {} : { deposit_collected: data.depositCollected }),
    ...(canBeDepositOnly ? { final_payment_collected: balanceReceived } : {}),
    // Without the agreed deposit, a part payment would look like the whole of it
    // next time. An online quote already has it.
    ...(canBeDepositOnly && !quoteDeposit && (typedDepositDue !== null || (depositOnly && data.depositCollected !== collectedOnOpening))
      ? { deposit_amount: depositDue }
      : {}),
    cv_redeemed: Boolean(data.cvRedeemed),
    ...(data.cvRedeemed ? { cv_amount: data.cvAmount } : {}),
    quotation_breakdown: arrToText(data.units),
    quotation_materials: arrToText(data.materials),
    quotation_warranty: arrToText(data.warranty),
    engineer_name: data.attnBy,
  };
  const key = JSON.stringify(toSave);
  const [openedWith] = useState(key);
  const lastSaved = useRef(key);
  /** What the job holds now, for the "Saved" note. */
  const [savedKey, setSavedKey] = useState(key);
  const [saveFailed, setSaveFailed] = useState(false);
  const changed = useRef(new Set<string>());
  /** The boxes changed since opening (including any changed back). */
  const changedOnly = () => {
    const now = JSON.parse(key);
    const opened = JSON.parse(openedWith);
    for (const f of Object.keys(now)) if (now[f] !== opened[f]) changed.current.add(f);
    return Object.fromEntries(Object.entries(now).filter(([f]) => changed.current.has(f)));
  };

  useEffect(() => {
    const updates = changedOnly();
    if (changed.current.size === 0 || key === lastSaved.current) return;
    const timer = setTimeout(async () => {
      lastSaved.current = key;
      // With the save, not on every letter: this redraws the whole job page.
      onUpdateJob?.(updates);
      const result = await saveJob({ id: job.id, ...updates }).catch((err) => ({ error: String(err) }));
      setSaveFailed(!!result?.error);
      if (result?.error) console.error("Auto-save error:", result.error);
      else setSavedKey(key);
    }, 1500);
    return () => clearTimeout(timer);
    // onUpdateJob is a new function every render; only the contents matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, openedWith, job.id]);

  const handleClose = () => {
    // Don't lose the last second of typing, or a save that failed.
    if (key !== lastSaved.current || saveFailed) {
      lastSaved.current = key;
      const updates = changedOnly();
      onUpdateJob?.(updates);
      saveJob({ id: job.id, ...updates })
        .catch((err) => ({ error: String(err) }))
        .then((result) => {
          if (result?.error) toast.error("Your changes to this job weren't saved. Please open it and try again.");
          router.refresh();
        });
    } else if (changed.current.size > 0) {
      router.refresh();
    }
    onClose();
  };

  const fileName = `${isReceipt ? 'Receipt' : isQuotation ? 'Quotation' : depositOnly ? 'Deposit_Invoice' : 'Invoice'}_${data.invoiceNo}.pdf`;
  const [downloading, setDownloading] = useState(false);
  /** Built from what's in the form now, so it can't be behind the typing. */
  const download = async () => {
    setDownloading(true);
    try {
      const url = URL.createObjectURL(await buildPdf(pdfData));
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      console.error('PDF download failed:', err);
      toast.error("The PDF couldn't be made. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  if (!mounted) return null;

  const saveNote = saveFailed ? 'Not saved to the job yet' : key !== savedKey ? 'Saving…' : key !== openedWith ? 'Saved to the job' : '';

  const name = isReceipt ? 'Receipt' : isQuotation ? 'Quotation' : 'Invoice';
  const lines = (list: string[]) => list.filter(l => l.trim()).length;
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const termsChanged = data.disclaimerText !== INSTALLATION_TERMS || data.depositTermsText !== DEPOSIT_TERMS || data.balancePaymentTermsText !== standardBalanceTerms;

  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-ink/60 p-5 backdrop-blur-[3px]">
      <div role="dialog" aria-modal="true" aria-labelledby="document-title" className="flex h-[92vh] w-full max-w-[1400px] flex-col overflow-hidden rounded-2xl bg-surface shadow-lift">

        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <h2 id="document-title" className="truncate text-lg font-semibold tracking-tight text-ink">{name} for {data.customerName || 'this job'}</h2>
            <p className="mt-0.5 text-[13px] text-ink-muted">Check it on the right, then download.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span role="status" className={cn('mr-2 text-[13px]', saveFailed ? 'text-bad' : 'text-ink-muted')}>{saveNote}</span>
            <Button onClick={handleClose}>Close</Button>
            <Button variant="primary" onClick={download} loading={downloading}>Download PDF</Button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1">
          <div className="scroll-quiet w-[40%] min-w-[360px] overflow-y-auto border-r border-line">
            <div className="flex flex-col gap-6 p-6">

              {canBeDepositOnly && (
                <Choice
                  label="What is this invoice for?"
                  name="depositOnly"
                  value={depositOnly ? 'deposit' : 'full'}
                  options={[['deposit', 'Deposit only'], ['full', 'Full price and balance']]}
                  onChange={v => setData(prev => ({ ...prev, depositOnly: v === 'deposit' }))}
                />
              )}

              <section className="flex flex-col gap-4">
                <h3 className="text-sm font-semibold text-ink">Amounts</h3>
                <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                  <Field label={depositOnly ? 'Job total ($)' : 'Total ($)'} htmlFor="doc-total" hint={depositOnly ? 'The customer doesn’t see this.' : undefined}>
                    <Input id="doc-total" name="quotedAmount" type="number" value={data.quotedAmount} onChange={handleChange} />
                  </Field>
                  {depositOnly && (
                    <>
                      <Field label="Deposit to ask for ($)" htmlFor="deposit-due">
                        <Input id="deposit-due" type="number" min={0} step="0.01" value={typedDepositDue ?? depositDue} onChange={e => setTypedDepositDue(e.target.value)} />
                      </Field>
                      <Field label="Received so far ($)" htmlFor="deposit-received">
                        <Input id="deposit-received" name="depositCollected" type="number" min={0} step="0.01" value={data.depositCollected} onChange={handleChange} />
                      </Field>
                    </>
                  )}
                  {canBeDepositOnly && !depositOnly && (
                    <Field label="Deposit agreed ($)" htmlFor="deposit-agreed">
                      <Input id="deposit-agreed" type="number" min={0} step="0.01" value={typedDepositDue ?? (agreedOnOpening || '')} onChange={e => setTypedDepositDue(e.target.value)} placeholder="Same as received" />
                    </Field>
                  )}
                  {!depositOnly && (
                    <Field label={isQuotation ? 'Deposit to ask for ($)' : 'Deposit received ($)'} htmlFor="deposit-collected">
                      <Input id="deposit-collected" name="depositCollected" type="number" value={data.depositCollected} onChange={handleChange} />
                    </Field>
                  )}
                  {canBeDepositOnly && !depositOnly && (
                    <Field label="Balance received ($)" htmlFor="balance-received">
                      <Input id="balance-received" type="number" min={0} step="0.01" value={balanceReceivedText} onChange={e => setBalanceReceivedText(e.target.value)} placeholder="0" />
                    </Field>
                  )}
                </div>

                <div className="flex flex-col gap-3">
                  <Check name="cvRedeemed" checked={!!data.cvRedeemed} onChange={handleChange}>SG Climate Voucher used</Check>
                  {data.cvRedeemed && (
                    <Field label="Voucher amount ($)" htmlFor="doc-voucher" className="w-1/2 pr-1.5">
                      <Input id="doc-voucher" name="cvAmount" type="number" value={data.cvAmount} onChange={handleChange} />
                    </Field>
                  )}
                </div>

                {depositOnly ? (
                  <div className={cn('flex min-h-14 items-center justify-between gap-3 rounded-xl px-4 py-2.5', deposit.state === 'paid' ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn')}>
                    <p role="status" className="text-sm font-semibold">
                      {deposit.state === 'paid' ? 'Deposit paid' : deposit.state === 'part' ? `Part paid, ${sgd(deposit.stillToPay)} to go` : 'Deposit pending'}
                    </p>
                    {deposit.state !== 'paid' && depositDue > 0 && <Button size="sm" onClick={markDepositReceived}>Mark as received</Button>}
                  </div>
                ) : (
                  <div className={cn('flex min-h-14 items-center justify-between rounded-xl px-4 py-2.5', owed > 0 ? 'bg-warn-soft text-warn' : 'bg-good-soft text-good')}>
                    <span className="text-sm font-semibold">{canBeDepositOnly ? 'Still to pay' : isQuotation ? 'Balance after deposit' : 'Balance'}</span>
                    <output id="still-to-pay" className="text-lg font-semibold tabular-nums">{sgd(owed)}</output>
                  </div>
                )}
              </section>

              <section className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold text-ink">Company</h3>
                <Choice inline label="Logo at the top" name="logoCompany" value={data.logoCompany!} options={COMPANIES} onChange={v => setData(prev => ({ ...prev, logoCompany: v }))} />
                {/* A receipt asks for no payment, so there's nobody to pay. */}
                {!isReceipt && <Choice inline label="Customer pays to" name="paymentCompany" value={data.paymentCompany!} options={COMPANIES} onChange={setCompany} />}
              </section>

              <Field label={<span className="text-sm font-semibold text-ink">Units and description</span>} htmlFor="doc-units" hint="One per line. Leave a line empty for a gap.">
                <Textarea id="doc-units" value={unitsText} onChange={handleUnitsChange} rows={6} />
              </Field>
              {depositOnly && <Check name="hideJobPrices" checked={!!data.hideJobPrices} onChange={handleChange}>Hide prices in the description</Check>}
            </div>

            <div className="border-t border-line">
              <Fold title="Customer" summary={[data.customerName, data.customerPhone, data.customerAddress].filter(v => v && v !== '-').join(' · ') || 'No details yet'}>
                <Field label="Name" htmlFor="doc-name"><Input id="doc-name" name="customerName" value={data.customerName} onChange={handleChange} /></Field>
                <Field label="Phone" htmlFor="doc-phone"><Input id="doc-phone" name="customerPhone" value={data.customerPhone} onChange={handleChange} /></Field>
                <Field label="Address" htmlFor="doc-address"><Input id="doc-address" name="customerAddress" value={data.customerAddress} onChange={handleChange} /></Field>
              </Fold>

              <Fold
                title={isQuotation ? 'Number, date and staff' : 'Number, dates and staff'}
                summary={[data.invoiceNo, data.dateStr, data.attnBy, ...(canBeDepositOnly ? [data.jobDateStr.trim() ? `Installation ${data.jobDateStr}` : 'No installation date'] : [])].filter(Boolean).join(' · ')}
              >
                <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                  <Field label={isQuotation ? 'Quotation no.' : 'Invoice no.'} htmlFor="doc-no"><Input id="doc-no" name="invoiceNo" value={data.invoiceNo} onChange={handleChange} /></Field>
                  <Field label="Date" htmlFor="doc-date"><Input id="doc-date" name="dateStr" value={data.dateStr} onChange={handleChange} /></Field>
                  <Field label="Staff (Attn by)" htmlFor="doc-staff"><Input id="doc-staff" name="attnBy" value={data.attnBy} onChange={handleChange} /></Field>
                  {canBeDepositOnly && (
                    <Field label="Installation date" htmlFor="invoice-job-date" hint="Leave it empty to keep it off the invoice.">
                      <Input id="invoice-job-date" name="jobDateStr" value={data.jobDateStr} onChange={handleChange} />
                    </Field>
                  )}
                </div>
              </Fold>

              <Fold title="Materials and warranty" summary={`${count(lines(data.materials), 'material')} · ${data.hideWarranty ? 'warranty hidden' : count(lines(data.warranty), 'warranty line')}`}>
                <Field label="Materials" htmlFor="doc-materials" hint="One per line, shown as bullet points."><Textarea id="doc-materials" value={materialsText} onChange={handleMaterialsChange} rows={5} /></Field>
                <Check name="hideMaterialsHeading" checked={!!data.hideMaterialsHeading} onChange={handleChange}>Hide the line “Installation with Full Upgraded Materials as below:”</Check>
                <Field label="Warranty" htmlFor="doc-warranty" hint="One per line, shown as bullet points."><Textarea id="doc-warranty" value={warrantyText} onChange={handleWarrantyChange} rows={4} /></Field>
                <Check name="hideWarranty" checked={!!data.hideWarranty} onChange={handleChange}>Hide the warranty section</Check>
              </Fold>

              <Fold title="Terms and conditions" summary={termsChanged ? 'Changed for this document' : 'Standard terms'}>
                <Field label="Deposit and validity" htmlFor="doc-deposit-terms" hint="Left column."><Textarea id="doc-deposit-terms" value={data.depositTermsText || ''} onChange={handleDepositTermsChange} rows={5} className="text-[13px]" /></Field>
                <Field label="Installation notice" htmlFor="doc-notice" hint="Right column."><Textarea id="doc-notice" value={data.disclaimerText || ''} onChange={handleDisclaimerChange} rows={10} className="text-[13px]" /></Field>
                {canBeDepositOnly && !depositOnly && (
                  <Field label="Balance payment terms" htmlFor="doc-balance-terms" hint="Only shows when Deposit and validity is empty, and always in the standard wording."><Textarea id="doc-balance-terms" value={data.balancePaymentTermsText || ''} onChange={handleBalancePaymentTermsChange} rows={8} className="text-[13px]" /></Field>
                )}
              </Fold>
            </div>

            <p className="px-6 py-5 text-xs leading-relaxed text-ink-muted">
              Amounts, description, materials, warranty and staff save to the job by themselves{isQuotation ? ', except the deposit' : ''}. Everything else is for this PDF only.
            </p>
          </div>

          <div className="min-w-0 flex-1 bg-surface-muted">
            <DocumentPreview data={pdfData} title={`${name} preview`} />
          </div>
        </div>
      </div>
    </div>
  );
}

const COMPANIES = [['Above All Aircon', 'Above All Aircon'], ['Letswork', 'Letswork']] as const;

/** Two or three options side by side; one is always picked. */
function Choice<T extends string>({ label, name, value, options, onChange, inline }: { inline?: boolean; label: string; name: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className={inline ? 'flex items-center gap-3' : 'flex flex-col gap-1.5'}>
      <span className={cn('text-[13px] font-medium text-ink-soft', inline && 'w-32 shrink-0')}>{label}</span>
      <div className="flex min-w-0 flex-1 rounded-[10px] bg-surface-muted p-1">
        {options.map(([v, text]) => (
          <label key={v} className="flex-1 cursor-pointer">
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} className="peer sr-only" />
            <span className="block rounded-lg px-3 py-1.5 text-center text-[13px] font-medium text-ink-soft transition-colors peer-checked:bg-surface peer-checked:font-semibold peer-checked:text-ink peer-checked:shadow-card peer-focus-visible:outline-2 peer-focus-visible:outline-brand">{text}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function Check({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-[13px] text-ink-soft">
      <input type="checkbox" name={name} checked={checked} onChange={onChange} className="mt-0.5 size-4 shrink-0 cursor-pointer accent-brand" />
      <span>{children}</span>
    </label>
  );
}

/** Details that are usually right already: one line to read, open to change. */
function Fold({ title, summary, children }: { title: string; summary: string; children: React.ReactNode }) {
  return (
    <details className="group border-b border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-3.5 hover:bg-canvas [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink">{title}</span>
          <span className="block truncate text-[13px] text-ink-muted group-open:hidden">{summary}</span>
        </span>
        <span className="shrink-0 text-[13px] font-medium text-brand"><span className="group-open:hidden">Change</span><span className="hidden group-open:inline">Hide</span></span>
      </summary>
      <div className="flex flex-col gap-4 px-6 pt-1 pb-5">{children}</div>
    </details>
  );
}
