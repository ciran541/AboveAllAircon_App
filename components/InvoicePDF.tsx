import React from 'react';
import { Page, Text, View, Document, StyleSheet, Image } from '@react-pdf/renderer';

import { depositStatus, invoiceMoney, sgd, withoutPrices } from '@/lib/depositInvoice';

const BLUE = '#7bc7fb';
const BLACK = '#000000';

const styles = StyleSheet.create({
  page: {
    paddingTop: 24,
    paddingBottom: 24,
    paddingHorizontal: 22,
    fontFamily: 'Times-Roman',
    fontSize: 10,
    color: '#000',
  },


  /* ── Header ── */
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  logo: {
    width: 105,
    marginBottom: 5,
  },
  letswork: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 12 },
  letsworkLogo: { width: 92, height: 54, marginRight: 8 },
  letsworkName: { fontFamily: 'Helvetica-Bold', fontSize: 19, letterSpacing: 0.3 },
  letsworkSub: { fontFamily: 'Helvetica', fontSize: 10.5, letterSpacing: 0.6, color: '#2b3350', marginTop: 1 },
  companyInfo: {
    fontSize: 8.5,
    lineHeight: 1.45,
  },
  bold: { fontFamily: 'Times-Bold' },

  invoiceBlock: {
    alignItems: 'flex-start',
  },
  invoiceTitle: {
    fontFamily: 'Times-Bold',
    fontSize: 24,
    marginBottom: 6,
  },
  detailRow: {
    flexDirection: 'row',
    marginBottom: 3,
  },
  detailLabel: {
    fontFamily: 'Times-Bold',
    width: 75,
    fontSize: 10.5,
  },
  detailValue: {
    fontSize: 10.5,
  },

  /* ── Section title box ── */
  sectionBox: {
    backgroundColor: BLUE,
    borderWidth: 1,
    borderColor: BLACK,
    paddingVertical: 3,
    paddingHorizontal: 5,
    marginBottom: 6,
  },
  sectionBoxText: {
    fontFamily: 'Times-Bold',
    fontSize: 10.5,
  },

  /* ── Bill To ── */
  billRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  billLabel: {
    fontFamily: 'Times-Bold',
    marginRight: 4,
    fontSize: 10.5,
  },
  billValue: {
    fontSize: 10.5,
    flex: 1,
  },

  /* ── Table ── */
  table: {
    borderWidth: 1.5,
    borderColor: BLACK,
    marginTop: 8,
  },

  // Header row
  tableHead: {
    flexDirection: 'row',
    borderBottomWidth: 1.5,
    borderBottomColor: BLACK,
    backgroundColor: '#ffffff',
  },
  thNo: { width: '8%', borderRightWidth: 1.5, borderColor: BLACK, paddingVertical: 5, paddingHorizontal: 3, fontFamily: 'Times-Bold', textAlign: 'center', fontSize: 10.5 },
  thDesc: { width: '62%', borderRightWidth: 1.5, borderColor: BLACK, paddingVertical: 5, paddingHorizontal: 3, fontFamily: 'Times-Bold', textAlign: 'center', fontSize: 10.5 },
  thQty: { width: '15%', borderRightWidth: 1.5, borderColor: BLACK, paddingVertical: 5, paddingHorizontal: 3, fontFamily: 'Times-Bold', textAlign: 'center', fontSize: 10.5 },
  thAmt: { width: '15%', paddingVertical: 5, paddingHorizontal: 3, fontFamily: 'Times-Bold', textAlign: 'center', fontSize: 10.5 },

  // Body row
  tableBody: {
    position: 'relative',
    minHeight: 80,
  },
  tableBodyBorders: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
  },
  tableRow: {
    flexDirection: 'row',
  },
  tdNo: {
    width: '8%',
    padding: 6,
    fontSize: 10.5,
    textAlign: 'center',
  },
  tdDesc: {
    width: '62%',
    padding: 6,
    fontSize: 10.5,
    lineHeight: 1.5,
  },
  tdQty: {
    width: '15%',
    padding: 6,
    textAlign: 'center',
    fontSize: 10.5,
  },
  tdAmt: {
    width: '15%',
    padding: 6,
    textAlign: 'center',
    fontSize: 10.5,
  },

  // Within description column
  descItem: {
    marginBottom: 2,
  },
  descBold: {
    fontFamily: 'Times-Bold',
    marginBottom: 1,
  },
  bulletLine: {
    flexDirection: 'row',
    marginBottom: 1,
    paddingLeft: 4,
    alignItems: 'flex-start',
  },
  bulletDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 1.75,
    backgroundColor: '#000000',
    marginTop: 4.5,
    marginRight: 6,
  },
  bulletText: {
    flex: 1,
    fontSize: 10.5,
  },
  spacer: { marginTop: 7 },
  smallSpacer: { marginTop: 4 },
  blankLine: { height: 6 },

  // Totals
  totalsRow: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    borderTopColor: BLACK,
  },
  totalsLeftCell: {
    width: '70%',
    borderRightWidth: 1.5,
    borderColor: BLACK,
    padding: 7,
    justifyContent: 'space-between',
  },
  leftCellPaynow: {
    fontSize: 8,
    fontFamily: 'Times-Bold',
    lineHeight: 1.6,
    textAlign: 'center',
  },
  disclaimerSection: {
    marginTop: 10,
    marginBottom: 4,
    paddingHorizontal: 2,
  },
  disclaimerText: {
    fontSize: 6.5,
    lineHeight: 1.45,
    color: '#333333',
  },
  /* ── Terms & Conditions block ── */
  termsBlock: {
    marginTop: 6,
  },
  termsHeader: {
    backgroundColor: BLUE,
    borderWidth: 1,
    borderColor: BLACK,
    paddingVertical: 3,
    paddingHorizontal: 5,
  },
  termsRow: {
    flexDirection: 'row',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: BLACK,
  },
  termsColLeft: {
    width: '50%',
    borderRightWidth: 1,
    borderColor: BLACK,
    padding: 5,
  },
  termsColRight: {
    width: '50%',
    padding: 5,
  },
  termsHeading: {
    fontFamily: 'Times-Bold',
    fontSize: 7.5,
    marginBottom: 4,
  },

  /* ── Balance Payment Terms block ── */
  balanceTermsBlock: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: BLACK,
  },
  balanceTermsHeader: {
    backgroundColor: '#fde68a',
    borderBottomWidth: 1,
    borderBottomColor: BLACK,
    paddingVertical: 3,
    paddingHorizontal: 5,
  },
  balanceTermsHeaderText: {
    fontFamily: 'Times-Bold',
    fontSize: 10.5,
  },
  balanceTermsBody: {
    padding: 7,
  },
  balanceTermsIntro: {
    fontSize: 7.5,
    lineHeight: 1.55,
    color: '#333333',
    marginBottom: 5,
  },
  balanceTermsBulletRow: {
    flexDirection: 'row',
    marginBottom: 4,
    paddingLeft: 4,
    alignItems: 'flex-start',
  },
  balanceTermsBulletDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 1.75,
    backgroundColor: '#000000',
    marginTop: 4.5,
    marginRight: 6,
    flexShrink: 0,
  },
  balanceTermsBulletText: {
    flex: 1,
    fontSize: 6.5,
    lineHeight: 1.45,
    color: '#333333',
  },
  balanceTermsBulletTitle: {
    fontFamily: 'Times-Bold',
    fontSize: 6.5,
    color: '#000000',
  },

  /* ── Signature block ── */
  signatureBlock: {
    marginTop: 6,
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: BLACK,
  },
  signatureLeft: {
    width: '55%',
    borderRightWidth: 1,
    borderRightColor: BLACK,
    padding: 5,
  },
  signatureRight: {
    width: '45%',
    padding: 5,
  },
  signatureLabel: {
    fontFamily: 'Times-Bold',
    fontSize: 8,
    marginBottom: 8,
    color: '#333333',
  },
  signatureLine: {
    borderBottomWidth: 1,
    borderBottomColor: BLACK,
    marginBottom: 4,
  },
  signatureCaption: {
    fontSize: 7,
    color: '#555555',
  },
  totalsRightCol: {
    width: '30%',
  },
  totalLine: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    borderTopColor: BLACK,
  },
  totalLabelCell: {
    width: '50%',
    borderRightWidth: 1.5,
    borderColor: BLACK,
    paddingVertical: 5,
    textAlign: 'center',
    fontFamily: 'Times-Bold',
    fontSize: 10.5,
  },
  totalValueCell: {
    width: '50%',
    paddingVertical: 5,
    textAlign: 'center',
    fontSize: 10.5,
  },
  balanceBg: {
    backgroundColor: '#00ff00',
  },
  pendingBg: { backgroundColor: '#fef3c7' },
  pendingText: { color: '#b45309', fontFamily: 'Times-Bold' },
  balancePaidBg: {
    backgroundColor: '#dcfce7',
  },
  balancePaidText: {
    color: '#15803d',
    fontFamily: 'Times-Bold',
  },

  /* ── PAID stamp watermark ── */
  paidStamp: {
    position: 'absolute',
    top: '38%',
    left: '18%',
    width: '64%',
    textAlign: 'center',
    fontFamily: 'Times-Bold',
    fontSize: 88,
    color: '#16a34a',
    opacity: 0.13,
    transform: 'rotate(-30deg)',
  },

  /* ── Footer ── */
  footer: {
    marginTop: 8,
    fontSize: 10,
    lineHeight: 1.5,
  },
  footerBold: {
    fontFamily: 'Times-Bold',
    marginBottom: 2,
  },
});

export interface InvoiceData {
  invoiceNo: string;
  dateStr: string;
  attnBy: string;
  customerName: string;
  customerAddress: string;
  customerPhone: string;
  // Individual unit lines
  units: string[];           // e.g. ["MXY4H33VG (Outdoor Unit)", "MSXYFP24VG (Indoor Unit)", ...]
  // Materials bullets
  materials: string[];       // e.g. ["22swg copper pipings", ...]
  // Warranty bullets
  warranty: string[];        // e.g. ["5 years compressor by Mitsubishi", ...]
  quotedAmount: number;
  depositCollected: number;
  balance: number;
  jobDateStr: string;        // e.g. "25/03/2026"; empty leaves the line off
  isQuotation?: boolean;
  cvRedeemed?: boolean;
  cvAmount?: number;
  /** Whose UEN the customer pays to. */
  paymentCompany?: 'Above All Aircon' | 'Letswork';
  /** Whose letterhead it carries; chosen separately from who is paid. */
  logoCompany?: 'Above All Aircon' | 'Letswork';
  /** Invoice for the deposit alone: no full price, no balance. */
  depositOnly?: boolean;
  depositDue?: number;       // The deposit agreed or asked for (depositCollected is what came in)
  hideJobPrices?: boolean;   // Deposit invoices: take prices out of the description
  hideMaterialsHeading?: boolean;
  hideWarranty?: boolean;    // When true: omits the whole Warranty section (heading + bullets)
  fullyPaid?: boolean;       // When true: shows PAID stamp + zero balance
  finalPaymentCollected?: number; // Amount collected as final balance payment
  disclaimerText?: string;   // Terms / disclaimer shown in bottom-left of table
  depositTermsText?: string; // Deposit & validity terms (left column of T&C block)
  balancePaymentTermsText?: string; // Late-payment remedies (balance invoices only)
}

interface InvoicePDFProps {
  data: InvoiceData;
}

/** react-pdf drops whitespace at the start of a line during layout, so convert
 *  leading spaces/tabs to non-breaking spaces to keep the indentation as typed. */
const keepIndent = (s: string) => s.replace(/^[ \t]+/, m => String.fromCharCode(0xA0).repeat(m.length));

/** Small helper — one bullet point line */
const Bullet: React.FC<{ text: string }> = ({ text }) => {
  // A blank line becomes a compact vertical gap (no dot), so spacing is preserved.
  if (!text.trim()) {
    return <View style={styles.blankLine} />;
  }
  // Strip only a leading bullet glyph (and one adjacent space); keep any indentation.
  const cleanedText = keepIndent(text.replace(/^[•✔✅\-\*]+ ?/, ''));
  return (
    <View style={styles.bulletLine}>
      <View style={styles.bulletDot} />
      <Text style={styles.bulletText}>{cleanedText}</Text>
    </View>
  );
};

const InvoicePDF: React.FC<InvoicePDFProps> = ({ data }) => {
  const isLetswork = data.logoCompany === 'Letswork';
  /** The terms are written for Above All Aircon; a Letswork document names Letswork. */
  const named = (text: string) => (isLetswork ? text.replace(/Above All Aircon( Pte Ltd)?/g, 'Letswork Pte Ltd') : text);

  const depositOnly = !!data.depositOnly && !data.isQuotation && !data.fullyPaid;
  const depositDue = data.depositDue || 0;
  const status = depositStatus(depositDue, data.depositCollected);
  const clean = (lines: string[]) => (depositOnly && data.hideJobPrices ? withoutPrices(lines) : lines);

  // A normal invoice: the full price, what has come in, and what's left.
  const plainInvoice = !data.isQuotation && !data.fullyPaid;
  const money = invoiceMoney({
    payable: data.quotedAmount - (data.cvRedeemed ? data.cvAmount || 0 : 0),
    agreed: data.depositDue,
    depositReceived: data.depositCollected,
    balanceReceived: data.finalPaymentCollected || 0,
  });
  const partPaid = plainInvoice && (money.partDeposit || money.partBalance);

  const formattedDeposit = plainInvoice ? sgd(money.deposit) : `S$${data.depositCollected.toFixed(0)}`;
  const depositLabel = data.isQuotation
    ? formattedDeposit
    : (data.depositCollected > 0 && !(plainInvoice && money.partDeposit) ? `${formattedDeposit}\nCollected` : formattedDeposit);

  // For fully-paid receipts, balance displayed is always $0
  const displayBalance = data.fullyPaid ? 0 : data.balance;
  const dueBg = !data.isQuotation && !partPaid ? styles.balanceBg : {};

  return (
    <Document>
      <Page size="A4" style={styles.page} wrap={partPaid}>

        {/* ── PAID WATERMARK (only on fully-paid receipts) ── */}
        {data.fullyPaid && (
          <Text style={styles.paidStamp}>PAID</Text>
        )}

        {/* ── HEADER ── */}
        <View style={styles.headerRow}>
          {/* Left: logo + company info */}
          <View>
            {isLetswork ? (
              <View style={styles.letswork}>
                <Image src="/letswork-logo.png" style={styles.letsworkLogo} />
                <View>
                  <Text style={styles.letsworkName}>
                    <Text style={{ color: '#d5232b' }}>LETS</Text>
                    <Text style={{ color: '#1f3f94' }}>WORK</Text>
                  </Text>
                  <Text style={styles.letsworkSub}>PRIVATE <Text style={{ fontFamily: 'Helvetica-Bold' }}>LIMITED</Text></Text>
                </View>
              </View>
            ) : (
              <Image src="/logo.png" style={styles.logo} />
            )}
            <View style={styles.companyInfo}>
              <Text style={styles.bold}>21 BUKIT BATOK CRESCENT</Text>
              <Text style={styles.bold}>#12-78 WCEGA TOWER</Text>
              <Text style={styles.bold}>TEL: +65 98596637</Text>
            </View>
          </View>

          {/* Right: Invoice title + details */}
          <View style={styles.invoiceBlock}>
            <Text style={styles.invoiceTitle}>{data.isQuotation ? 'Quotation' : depositOnly ? 'Deposit Invoice' : 'Invoice'}</Text>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{data.isQuotation ? 'Quotation No:' : 'Invoice No:'}</Text>
              <Text style={styles.detailValue}>{data.invoiceNo}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Date:</Text>
              <Text style={styles.detailValue}>{data.dateStr}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Attn by:</Text>
              <Text style={styles.detailValue}>{data.attnBy}</Text>
            </View>
          </View>
        </View>

        {/* ── BILL TO ── */}
        <View style={styles.sectionBox}>
          <Text style={styles.sectionBoxText}>Bill to</Text>
        </View>
        {data.customerName ? (
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Name:</Text>
            <Text style={styles.billValue}>{data.customerName}</Text>
          </View>
        ) : null}
        <View style={styles.billRow}>
          <Text style={styles.billLabel}>Address:</Text>
          <Text style={styles.billValue}>{data.customerAddress}</Text>
        </View>
        <View style={[styles.billRow, { marginBottom: 10 }]}>
          <Text style={styles.billLabel}>Hp:</Text>
          <Text style={styles.billValue}>{data.customerPhone}</Text>
        </View>

        {/* ── PRODUCT SERVICES ── */}
        <View style={styles.sectionBox}>
          <Text style={styles.sectionBoxText}>Product Services</Text>
        </View>

        {/* ── TABLE ── */}
        <View style={styles.table}>

          {/* Table header */}
          <View style={styles.tableHead}>
            <Text style={styles.thNo}>No</Text>
            <Text style={styles.thDesc}>Job description</Text>
            <Text style={styles.thQty}>Quantity</Text>
            <Text style={styles.thAmt}>Amount</Text>
          </View>

          {/* Table body */}
          <View style={styles.tableBody}>
            {/* Borders Underlay */}
            <View style={styles.tableBodyBorders}>
              <View style={{ width: '8%', borderRightWidth: 1.5, borderColor: BLACK }} />
              <View style={{ width: '62%', borderRightWidth: 1.5, borderColor: BLACK }} />
              <View style={{ width: '15%', borderRightWidth: 1.5, borderColor: BLACK }} />
              <View style={{ width: '15%' }} />
            </View>

            <View style={{ flexDirection: 'column' }}>
              {/* Row 1: Units & QTY & AMT — the unit lines are the whole item
                  description, on quotations and invoices alike. */}
              <View style={styles.tableRow}>
                <View style={[styles.tdNo, { paddingTop: 7 }]}>
                  <Text>1</Text>
                </View>
                <View style={[styles.tdDesc, { paddingTop: 7, paddingBottom: 0 }]}>
                  {depositOnly && <Text style={[styles.descBold, { marginBottom: 6 }]}>Deposit for:</Text>}
                  {clean(data.units).map((u, i) => (
                    u.trim()
                      ? <Text key={i} style={styles.descBold}>{keepIndent(u)}</Text>
                      : <View key={i} style={styles.blankLine} />
                  ))}
                </View>
                <View style={[styles.tdQty, { paddingTop: 4, paddingBottom: 0 }]}>
                  <Text>1</Text>
                </View>
                <View style={[styles.tdAmt, { paddingTop: 4, paddingBottom: 0 }]}>
                  <Text>{depositOnly ? sgd(depositDue) : `S$${data.quotedAmount.toFixed(0)}`}</Text>
                </View>
              </View>

              {/* Row 1.1: Materials & Warranty */}
              <View style={styles.tableRow}>
                <View style={styles.tdNo} />
                <View style={[styles.tdDesc, { paddingTop: 7 }]}>
                  {!data.hideMaterialsHeading && (
                    <>
                      <Text style={styles.descItem}>Installation with Full Upgraded Materials as below:</Text>
                      <View style={styles.smallSpacer} />
                    </>
                  )}
                  {clean(data.materials).map((m, i) => (
                    <Bullet key={i} text={m} />
                  ))}

                  {!data.hideWarranty && (
                    <>
                      <View style={styles.spacer} />
                      <Text style={styles.descItem}>Warranty</Text>
                      {data.warranty.map((w, i) => (
                        <Bullet key={i} text={w} />
                      ))}
                    </>
                  )}
                </View>
                <View style={styles.tdQty} />
                <View style={styles.tdAmt} />
              </View>
            </View>
          </View>

          {/* Totals */}
          <View style={styles.totalsRow} wrap={false}>
            <View style={styles.totalsLeftCell}>
              {depositOnly && status.state === 'paid' && (
                <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
                  <Text style={[styles.leftCellPaynow, styles.balancePaidText]}>Deposit received. Thank you!</Text>
                </View>
              )}
              {/* PayNow / UEN */}
              {!data.fullyPaid && !(depositOnly && status.state === 'paid') && (
                <View style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>
                  <Text style={styles.leftCellPaynow}>
                    Please make a paynow transfer to our company UEN
                  </Text>
                  {data.paymentCompany === 'Letswork' ? (
                    <Text style={styles.leftCellPaynow}>UEN: 202213844N (Letswork Pte Ltd)</Text>
                  ) : (
                    <Text style={styles.leftCellPaynow}>UEN: 202538280D (Above All Aircon Pte Ltd)</Text>
                  )}
                </View>
              )}
              {depositOnly && (
                <Text style={[styles.leftCellPaynow, { fontFamily: 'Times-Roman' }]}>
                  This invoice is for the deposit only. {isLetswork ? 'Above All Aircon Pte Ltd will invoice the balance separately.' : 'The balance will be invoiced separately.'}
                </Text>
              )}
            </View>
            {depositOnly ? (
            <View style={styles.totalsRightCol}>
              <View style={styles.totalLine}>
                <Text style={[styles.totalLabelCell, status.state === 'pending' ? styles.balanceBg : {}]}>Deposit{status.state === 'pending' ? '\nto pay' : ''}</Text>
                <Text style={[styles.totalValueCell, status.state === 'pending' ? styles.balanceBg : {}]}>{sgd(depositDue)}</Text>
              </View>
              {status.state === 'part' && (
                <>
                  <View style={styles.totalLine}>
                    <Text style={styles.totalLabelCell}>Received</Text>
                    <Text style={styles.totalValueCell}>{sgd(data.depositCollected)}</Text>
                  </View>
                  <View style={styles.totalLine}>
                    <Text style={[styles.totalLabelCell, styles.balanceBg]}>Still to pay</Text>
                    <Text style={[styles.totalValueCell, styles.balanceBg]}>{sgd(status.stillToPay)}</Text>
                  </View>
                </>
              )}
              <View style={styles.totalLine}>
                <Text style={[styles.totalLabelCell, status.state === 'paid' ? styles.balancePaidBg : styles.pendingBg]}>Status</Text>
                <Text style={[styles.totalValueCell, ...(status.state === 'paid' ? [styles.balancePaidBg, styles.balancePaidText] : [styles.pendingBg, styles.pendingText])]}>{status.label}</Text>
              </View>
            </View>
            ) : (
            <View style={styles.totalsRightCol}>
              <View style={styles.totalLine}>
                <Text style={styles.totalLabelCell}>Total</Text>
                <Text style={styles.totalValueCell}>{plainInvoice ? sgd(data.quotedAmount) : `S$${data.quotedAmount.toFixed(0)}`}</Text>
              </View>
              {data.cvRedeemed && (
                <View style={styles.totalLine}>
                  <Text style={[styles.totalLabelCell, { color: '#10b981' }]}>CV Redeemed</Text>
                  <Text style={[styles.totalValueCell, { color: '#10b981' }]}>
                    S${(data.cvAmount || 0).toFixed(0)}
                  </Text>
                </View>
              )}
              <View style={styles.totalLine}>
                <Text style={[styles.totalLabelCell, data.isQuotation ? styles.balanceBg : {}]}>Deposit</Text>
                <Text style={[styles.totalValueCell, data.isQuotation ? styles.balanceBg : {}]}>{depositLabel}</Text>
              </View>
              {plainInvoice && money.partDeposit && (
                <View style={styles.totalLine}>
                  <Text style={styles.totalLabelCell}>Received</Text>
                  <Text style={styles.totalValueCell}>{sgd(data.depositCollected)}</Text>
                </View>
              )}
              {data.fullyPaid && (data.finalPaymentCollected || 0) > 0 && (
                <View style={styles.totalLine}>
                  <Text style={[styles.totalLabelCell, styles.balanceBg]}>Final Payment{`\n`}Collected</Text>
                  <Text style={[styles.totalValueCell, styles.balanceBg]}>S${(data.finalPaymentCollected || 0).toFixed(0)}{`\n`}Collected</Text>
                </View>
              )}
              {data.fullyPaid ? (
                <View style={styles.totalLine}>
                  <Text style={[styles.totalLabelCell, styles.balancePaidBg, styles.balancePaidText]}>Balance</Text>
                  <Text style={[styles.totalValueCell, styles.balancePaidBg, styles.balancePaidText]}>
                    S$0{`\n`}FULLY PAID
                  </Text>
                </View>
              ) : (
                <View style={styles.totalLine}>
                  <Text style={[styles.totalLabelCell, dueBg]}>Balance</Text>
                  <Text style={[styles.totalValueCell, dueBg]}>
                    {plainInvoice ? sgd(money.balance) : `S$${displayBalance.toFixed(0)}`}
                  </Text>
                </View>
              )}
              {plainInvoice && money.partBalance && (
                <View style={styles.totalLine}>
                  <Text style={styles.totalLabelCell}>Received</Text>
                  <Text style={styles.totalValueCell}>{sgd(data.finalPaymentCollected || 0)}</Text>
                </View>
              )}
              {partPaid && (
                <View style={styles.totalLine}>
                  <Text style={[styles.totalLabelCell, styles.balanceBg]}>Still to pay</Text>
                  <Text style={[styles.totalValueCell, styles.balanceBg]}>{sgd(money.stillToPay)}</Text>
                </View>
              )}
            </View>
            )}
          </View>
        </View>

        {/* ── T&C inline (quotations & receipts only — no second page) ── */}
        {(data.isQuotation || data.fullyPaid) && (data.disclaimerText || data.depositTermsText) && (
          <View style={[styles.termsBlock, { marginTop: 10 }]}>
            <View style={styles.termsHeader}>
              <Text style={styles.sectionBoxText}>Terms &amp; Conditions</Text>
            </View>
            <View style={styles.termsRow}>
              <View style={styles.termsColLeft}>
                <Text style={styles.termsHeading}>DEPOSIT &amp; VALIDITY</Text>
                {data.depositTermsText ? (
                  <Text style={styles.disclaimerText}>{named(data.depositTermsText)}</Text>
                ) : null}
              </View>
              <View style={styles.termsColRight}>
                <Text style={styles.termsHeading}>INSTALLATION NOTICE</Text>
                {data.disclaimerText ? (
                  <Text style={styles.disclaimerText}>{named(data.disclaimerText)}</Text>
                ) : null}
              </View>
            </View>
          </View>
        )}

        {/* ── Footer for quotations & receipts ── */}
        {(data.isQuotation || data.fullyPaid) && (
          <View style={styles.footer}>
            {data.cvRedeemed && (
              <Text style={[styles.footerBold, { marginBottom: 12, color: '#10b981' }]}>
                CV redeemed (SG Climate Voucher)
              </Text>
            )}
            {data.fullyPaid ? (
              <Text style={[styles.footerBold, { marginBottom: 12, color: '#15803d' }]}>
                ✓ Payment fully received. Thank you!
              </Text>
            ) : null}
            <Text style={{ marginTop: 18 }}>
              Thank you for choosing us!
            </Text>
          </View>
        )}

      </Page>

      {/* ══ PAGE 2: T&C + Signature + Footer (balance invoices only) ══ */}
      {!data.isQuotation && !data.fullyPaid && (
        <Page size="A4" style={styles.page}>

          {/* ── TERMS & CONDITIONS ── */}
          {(() => {
            const showBalanceInLeft = !depositOnly && !data.depositTermsText && !!data.balancePaymentTermsText;
            const hasContent = data.disclaimerText || data.depositTermsText || showBalanceInLeft;
            if (!hasContent) return null;
            return (
              <View style={styles.termsBlock}>
                <View style={styles.termsHeader}>
                  <Text style={styles.sectionBoxText}>Terms &amp; Conditions</Text>
                </View>
                <View style={styles.termsRow}>
                  {/* Left col: Balance Payment Terms OR Deposit & Validity */}
                  <View style={styles.termsColLeft}>
                    {showBalanceInLeft ? (
                      <>
                        <Text style={styles.termsHeading}>BALANCE PAYMENT TERMS</Text>
                        <Text style={[styles.disclaimerText, { marginBottom: 4 }]}>
                          {named('In the event the Client fails to remit payment within seven (7) calendar days of the invoice date, Above All Aircon Pte Ltd reserves the right to exercise any or all of the following remedies:')}
                        </Text>
                        <View style={styles.balanceTermsBulletRow}>
                          <View style={styles.balanceTermsBulletDot} />
                          <Text style={styles.balanceTermsBulletText}>
                            <Text style={styles.balanceTermsBulletTitle}>Suspension of Services: </Text>
                            {named('Above All Aircon may immediately pause all active project workflows, production, and deliveries without liability for any resulting delays. Services will resume only upon receipt of the outstanding balance in cleared funds.')}
                          </Text>
                        </View>
                        <View style={styles.balanceTermsBulletRow}>
                          <View style={styles.balanceTermsBulletDot} />
                          <Text style={styles.balanceTermsBulletText}>
                            <Text style={styles.balanceTermsBulletTitle}>Late Payment Interest: </Text>
                            Overdue balances will accrue interest at a rate of 1.5% per month (or the maximum rate permitted by law), calculated daily from the original due date until fully paid.
                          </Text>
                        </View>
                        <View style={styles.balanceTermsBulletRow}>
                          <View style={styles.balanceTermsBulletDot} />
                          <Text style={styles.balanceTermsBulletText}>
                            <Text style={styles.balanceTermsBulletTitle}>Collection Costs: </Text>
                            {named('The Client agrees to indemnify Above All Aircon for all reasonable costs incurred in recovering overdue amounts, including legal fees and third-party collection agency expenses.')}
                          </Text>
                        </View>
                      </>
                    ) : (
                      <>
                        <Text style={styles.termsHeading}>DEPOSIT &amp; VALIDITY</Text>
                        {data.depositTermsText ? (
                          <Text style={styles.disclaimerText}>{named(data.depositTermsText)}</Text>
                        ) : null}
                      </>
                    )}
                  </View>
                  {/* Right col: Installation Notice */}
                  <View style={styles.termsColRight}>
                    <Text style={styles.termsHeading}>INSTALLATION NOTICE</Text>
                    {data.disclaimerText ? (
                      <Text style={styles.disclaimerText}>{named(data.disclaimerText)}</Text>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })()}

          {/* ── CLIENT SIGNATURE ── */}
          <View style={[styles.signatureBlock, { marginTop: 16 }]}>
            <View style={styles.signatureLeft}>
              <Text style={styles.signatureLabel}>Client Acknowledgement</Text>
              <Text style={[styles.signatureCaption, { marginBottom: 14 }]}>
                By signing below, I/We confirm receipt of this invoice and agree to the {depositOnly ? '' : 'balance payment '}terms stated above.
              </Text>
              <View style={styles.signatureLine} />
              <Text style={styles.signatureCaption}>Client Signature &amp; Date</Text>
            </View>
            <View style={styles.signatureRight}>
              <Text style={styles.signatureLabel}>Full Name (Print)</Text>
              <View style={[styles.signatureLine, { marginTop: 20 }]} />
              <Text style={styles.signatureCaption}>Client Name</Text>
              <View style={[styles.signatureLine, { marginTop: 16 }]} />
              <Text style={styles.signatureCaption}>Date</Text>
            </View>
          </View>

          {/* ── FOOTER ── */}
          <View style={styles.footer}>
            {data.cvRedeemed && !depositOnly && (
              <Text style={[styles.footerBold, { marginBottom: 12, color: '#10b981' }]}>
                CV redeemed (SG Climate Voucher)
              </Text>
            )}
            {data.jobDateStr.trim() ? (
              <Text style={[styles.footerBold, { marginBottom: 12 }]}>
                Job will take place and be completed on {data.jobDateStr}
              </Text>
            ) : null}
            <Text style={{ marginTop: 18 }}>
              Thank you for choosing us!
            </Text>
          </View>

        </Page>
      )}

    </Document>
  );
};

export default InvoicePDF;
