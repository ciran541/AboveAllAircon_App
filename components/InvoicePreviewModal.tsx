"use client";

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { Button } from '@/components/ui/Button';
import InvoicePDF, { InvoiceData } from './InvoicePDF';
import { saveJob } from '@/app/actions/jobActions';
import { useRouter } from 'next/navigation';
import { depositStatus, depositToAsk, invoiceMoney, sgd } from '@/lib/depositInvoice';
import type { PayTo } from '@/lib/paynow';
import { DEPOSIT_TERMS, INSTALLATION_TERMS, suggestedDeposit } from '@/lib/quoteTerms';

const PDFViewer = dynamic(
  () => import('@react-pdf/renderer').then(mod => mod.PDFViewer),
  { ssr: false }
);

const PDFDownloadLink = dynamic(
  () => import('@react-pdf/renderer').then(mod => mod.PDFDownloadLink),
  { ssr: false }
);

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
    if (changed.current.size === 0) return;
    onUpdateJob?.(updates);
    if (key === lastSaved.current) return;
    const timer = setTimeout(() => {
      lastSaved.current = key;
      saveJob({ id: job.id, ...updates }).catch(err => console.error("Auto-save error:", err));
    }, 1500);
    return () => clearTimeout(timer);
    // onUpdateJob is a new function every render; only the contents matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, openedWith, job.id]);

  const handleClose = () => {
    // Don't lose the last second of typing.
    if (key !== lastSaved.current) {
      lastSaved.current = key;
      saveJob({ id: job.id, ...changedOnly() }).then(() => router.refresh());
    } else if (changed.current.size > 0) {
      router.refresh();
    }
    onClose();
  };

  if (!mounted) return null;

  const inputStyle: React.CSSProperties = {
    width: '100%', padding: 8, border: '1px solid #d9d1c4',
    borderRadius: 6, fontSize: 13, boxSizing: 'border-box',
  };
  const labelStyle: React.CSSProperties = {
    display: 'block', fontSize: 12, fontWeight: 600,
    color: '#57504a', marginBottom: 4,
  };
  const sectionHeadStyle: React.CSSProperties = {
    fontSize: 13, fontWeight: 800, color: '#776f65',
    textTransform: 'uppercase', marginBottom: 0,
  };
  const divider = <hr style={{ border: 0, height: 1, background: '#e8e2d8', margin: '8px 0' }} />;

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.7)',
      backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center',
      justifyContent: 'center', zIndex: 1000, padding: 20,
    }}>
      <div style={{
        background: '#fff', borderRadius: 20, width: '100%', maxWidth: 1400,
        height: '90vh', display: 'flex', flexDirection: 'column',
        overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
      }}>

        {/* Header */}
        <div style={{
          padding: '16px 24px', borderBottom: '1px solid #e8e2d8',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          background: '#faf8f5',
        }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#1f1b16' }}>
            📄 Preview & Edit {isReceipt ? 'Receipt (Fully Paid)' : isQuotation ? 'Quotation' : 'Invoice'}
          </h2>
          <div style={{ display: 'flex', gap: 12 }}>
            <button onClick={handleClose} style={{
              padding: '8px 16px', borderRadius: 8, border: '1px solid #d9d1c4',
              background: '#fff', fontWeight: 600, cursor: 'pointer', color: '#57504a',
            }}>Close</button>
            <PDFDownloadLink document={<InvoicePDF data={pdfData} />} fileName={`${isReceipt ? 'Receipt' : isQuotation ? 'Quotation' : depositOnly ? 'Deposit_Invoice' : 'Invoice'}_${data.invoiceNo}.pdf`}>
              {({ loading }) => (
                <button disabled={loading} style={{
                  padding: '8px 16px', borderRadius: 8, border: 'none',
                  background: '#10b981', color: '#fff', fontWeight: 700,
                  cursor: loading ? 'not-allowed' : 'pointer',
                }}>
                  {loading ? 'Generating...' : '⬇ Download PDF'}
                </button>
              )}
            </PDFDownloadLink>
          </div>
        </div>

        {/* Body */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

          {/* ── Left: Editor ── */}
          <div style={{
            width: '40%', borderRight: '1px solid #e8e2d8',
            overflowY: 'auto', padding: 24, background: '#fff',
          }}>
            <h3 style={sectionHeadStyle}>Invoice Details</h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 14 }}>

              {/* Row 1 */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={labelStyle}>{isQuotation ? 'Quotation No' : 'Invoice No'}</label>
                  <input name="invoiceNo" value={data.invoiceNo} onChange={handleChange} style={inputStyle} />
                </div>
                <div>
                  <label style={labelStyle}>Date</label>
                  <input name="dateStr" value={data.dateStr} onChange={handleChange} style={inputStyle} />
                </div>
              </div>

              <div style={{ background: '#f0f9ff', padding: 12, borderRadius: 10, border: '1px solid #bae6fd' }} role="radiogroup" aria-labelledby="logo-choice">
                <span id="logo-choice" style={labelStyle}>Logo Selection</span>
                <div style={{ display: 'flex', gap: 20, marginTop: 8 }}>
                  {(['Above All Aircon', 'Letswork'] as const).map((company) => (
                    <label key={company} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                      <input
                        type="radio"
                        name="logoCompany"
                        value={company}
                        checked={data.logoCompany === company}
                        onChange={() => setData(prev => ({ ...prev, logoCompany: company }))}
                      />
                      {company}
                    </label>
                  ))}
                </div>
              </div>

              <div style={{ background: '#f0f9ff', padding: 12, borderRadius: 10, border: '1px solid #bae6fd' }}>
                <label style={labelStyle}>Payment Company Selection</label>
                <div style={{ display: 'flex', gap: 20, marginTop: 8 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                    <input 
                      type="radio" 
                      name="paymentCompany" 
                      value="Above All Aircon" 
                      checked={data.paymentCompany === 'Above All Aircon'} 
                      onChange={() => setCompany('Above All Aircon')} 
                    />
                    Above All Aircon
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                    <input 
                      type="radio" 
                      name="paymentCompany" 
                      value="Letswork" 
                      checked={data.paymentCompany === 'Letswork'} 
                      onChange={() => setCompany('Letswork')} 
                    />
                    Letswork
                  </label>
                </div>
              </div>

              {canBeDepositOnly && (
                <div className="rounded-[10px] border border-line bg-canvas p-3" role="radiogroup" aria-labelledby="invoice-for">
                  <span id="invoice-for" style={labelStyle}>What is this invoice for?</span>
                  <div className="mt-2 flex gap-5">
                    {([[true, 'Deposit only'], [false, 'Full price and balance']] as const).map(([value, label]) => (
                      <label key={label} className="flex cursor-pointer items-center gap-1.5 text-[13px]">
                        <input type="radio" name="depositOnly" checked={depositOnly === value} onChange={() => setData(prev => ({ ...prev, depositOnly: value }))} />
                        {label}
                      </label>
                    ))}
                  </div>
                  {depositOnly && (
                    <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label style={labelStyle} htmlFor="deposit-due">Deposit to ask for ($)</label>
                          <input id="deposit-due" type="number" min={0} step="0.01" value={typedDepositDue ?? depositDue} onChange={(e) => setTypedDepositDue(e.target.value)} style={inputStyle} />
                        </div>
                        <div>
                          <label style={labelStyle} htmlFor="deposit-received">Received so far ($)</label>
                          <input id="deposit-received" name="depositCollected" type="number" min={0} step="0.01" value={data.depositCollected} onChange={handleChange} style={inputStyle} />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-3 text-[13px]">
                        <p role="status">
                          Status: <strong className={deposit.state === 'paid' ? 'text-good' : 'text-warn'}>{deposit.state === 'paid' ? 'Paid' : deposit.state === 'part' ? `Part paid, ${sgd(deposit.stillToPay)} to go` : 'Pending'}</strong>
                        </p>
                        {deposit.state !== 'paid' && depositDue > 0 && <Button size="sm" onClick={markDepositReceived}>Mark as received</Button>}
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 text-[13px]">
                        <input type="checkbox" name="hideJobPrices" checked={!!data.hideJobPrices} onChange={handleChange} />
                        Hide prices in the job description
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Row 2 */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Attn By (Staff)</label>
                  <input name="attnBy" value={data.attnBy} onChange={handleChange} style={inputStyle} />
                </div>
                {!isQuotation && (
                  <div>
                    <label style={labelStyle} htmlFor="invoice-job-date">Installation date</label>
                    <input id="invoice-job-date" name="jobDateStr" value={data.jobDateStr} onChange={handleChange} style={inputStyle} />
                    {!isReceipt && <p className="mt-1 text-xs text-ink-muted">Leave it empty to keep it off the invoice.</p>}
                  </div>
                )}
              </div>

              {divider}
              <h3 style={sectionHeadStyle}>Customer Info</h3>

              <div>
                <label style={labelStyle}>Name</label>
                <input name="customerName" value={data.customerName} onChange={handleChange} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Address</label>
                <input name="customerAddress" value={data.customerAddress} onChange={handleChange} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Phone (Hp)</label>
                <input name="customerPhone" value={data.customerPhone} onChange={handleChange} style={inputStyle} />
              </div>

              {divider}
              <h3 style={sectionHeadStyle}>Job Description</h3>

              <div>
                <label style={labelStyle}>Unit Lines <span style={{ fontWeight: 400, color: '#9c9488' }}>(one per line, shown bold)</span></label>
                <textarea value={unitsText} onChange={handleUnitsChange} rows={6} style={inputStyle} />
              </div>

              {divider}
              <h3 style={sectionHeadStyle}>Materials &amp; Warranty</h3>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  id="hideMaterialsHeading"
                  name="hideMaterialsHeading"
                  checked={data.hideMaterialsHeading}
                  onChange={handleChange}
                  style={{ width: 16, height: 16, cursor: 'pointer' }}
                />
                <label htmlFor="hideMaterialsHeading" style={{ ...labelStyle, marginBottom: 0, cursor: 'pointer' }}>
                  Hide &ldquo;Installation with Full Upgraded Materials as below:&rdquo; line
                </label>
              </div>

              <div>
                <label style={labelStyle}>Materials <span style={{ fontWeight: 400, color: '#9c9488' }}>(one per line → bullet points)</span></label>
                <textarea value={materialsText} onChange={handleMaterialsChange} rows={5} style={inputStyle} />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  id="hideWarranty"
                  name="hideWarranty"
                  checked={data.hideWarranty}
                  onChange={handleChange}
                  style={{ width: 16, height: 16, cursor: 'pointer' }}
                />
                <label htmlFor="hideWarranty" style={{ ...labelStyle, marginBottom: 0, cursor: 'pointer' }}>
                  Hide Warranty section
                </label>
              </div>

              <div>
                <label style={labelStyle}>Warranty <span style={{ fontWeight: 400, color: '#9c9488' }}>(one per line → bullet points)</span></label>
                <textarea value={warrantyText} onChange={handleWarrantyChange} rows={4} style={inputStyle} />
              </div>

              {divider}
              <h3 style={sectionHeadStyle}>Terms &amp; Conditions</h3>

              <div style={{ marginTop: 8 }}>
                <label style={{ ...labelStyle, color: '#1d4ed8' }}>📋 Deposit &amp; Validity <span style={{ fontWeight: 400, color: '#9c9488' }}>(left column)</span></label>
                <textarea
                  value={data.depositTermsText || ''}
                  onChange={handleDepositTermsChange}
                  rows={5}
                  style={{ ...inputStyle, fontSize: 12, lineHeight: '1.5' }}
                />
              </div>

              <div style={{ marginTop: 10 }}>
                <label style={{ ...labelStyle, color: '#0369a1' }}>🔧 Installation Notice <span style={{ fontWeight: 400, color: '#9c9488' }}>(right column)</span></label>
                <textarea
                  value={data.disclaimerText || ''}
                  onChange={handleDisclaimerChange}
                  rows={10}
                  style={{ ...inputStyle, fontSize: 12, lineHeight: '1.5' }}
                />
              </div>

              {!isQuotation && !isReceipt && !depositOnly && (
                <div style={{ marginTop: 10, background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: 10 }}>
                  <label style={{ ...labelStyle, color: '#b45309' }}>⚠️ Balance Payment Terms <span style={{ fontWeight: 400, color: '#9c9488' }}>(shown on invoice only)</span></label>
                  <textarea
                    value={data.balancePaymentTermsText || ''}
                    onChange={handleBalancePaymentTermsChange}
                    rows={8}
                    style={{ ...inputStyle, fontSize: 12, lineHeight: '1.5' }}
                  />
                </div>
              )}

              <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" id="cvRedeemed" name="cvRedeemed" checked={data.cvRedeemed} onChange={handleChange} style={{ width: 16, height: 16, cursor: 'pointer' }} />
                <label htmlFor="cvRedeemed" style={{ ...labelStyle, marginBottom: 0, cursor: 'pointer' }}>Apply SG Climate Voucher (CV Redeemed)</label>
              </div>

              {data.cvRedeemed && (
                <div style={{ marginTop: 12 }}>
                  <label style={labelStyle}>CV Amount ($)</label>
                  <input name="cvAmount" type="number" value={data.cvAmount} onChange={handleChange} style={inputStyle} />
                </div>
              )}

              {divider}
              <h3 style={sectionHeadStyle}>Financials</h3>
              {depositOnly && <p className="text-xs text-ink-muted">For the job only. The customer sees just the deposit on this invoice.</p>}
              {canBeDepositOnly && !depositOnly && <p className="text-xs text-ink-muted">If only part of the deposit or balance has come in, the invoice shows what was received and what&apos;s still to pay.</p>}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, paddingBottom: 32 }}>
                <div>
                  <label style={labelStyle}>Total Amount ($)</label>
                  <input name="quotedAmount" type="number" value={data.quotedAmount} onChange={handleChange} style={inputStyle} />
                </div>
                {canBeDepositOnly && !depositOnly && (
                  <div>
                    <label style={labelStyle} htmlFor="deposit-agreed">Deposit agreed ($)</label>
                    <input id="deposit-agreed" type="number" min={0} step="0.01" value={typedDepositDue ?? (agreedOnOpening || '')} onChange={(e) => setTypedDepositDue(e.target.value)} placeholder="Same as received" style={inputStyle} />
                  </div>
                )}
                <div>
                  <label style={labelStyle} htmlFor="deposit-collected">{isQuotation ? 'Deposit ($)' : isReceipt ? 'Deposit Collected ($)' : 'Deposit received ($)'}</label>
                  <input id="deposit-collected" name="depositCollected" type="number" value={data.depositCollected} onChange={handleChange} style={inputStyle} />
                </div>
                {canBeDepositOnly && !depositOnly && (
                  <div>
                    <label style={labelStyle} htmlFor="balance-received">Balance received ($)</label>
                    <input id="balance-received" type="number" min={0} step="0.01" value={balanceReceivedText} onChange={(e) => setBalanceReceivedText(e.target.value)} placeholder="0" style={inputStyle} />
                  </div>
                )}
                <div>
                  <label style={labelStyle} htmlFor="still-to-pay">{canBeDepositOnly ? 'Still to pay ($)' : 'Balance ($)'}</label>
                  <input id="still-to-pay" value={canBeDepositOnly ? stillToPay : data.balance} readOnly style={{ ...inputStyle, background: '#f1fdf7', color: '#059669', fontWeight: 700 }} />
                </div>
              </div>

            </div>
          </div>

          {/* ── Right: PDF Viewer ── */}
          <div style={{ width: '60%', background: '#d9d1c4', display: 'flex', flexDirection: 'column' }}>
            <PDFViewer width="100%" height="100%" style={{ border: 'none' }}>
              <InvoicePDF data={pdfData} />
            </PDFViewer>
          </div>

        </div>
      </div>
    </div>
  );
}
