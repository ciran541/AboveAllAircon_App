import React from 'react';
import { Page, Text, View, Document, StyleSheet, Image } from '@react-pdf/renderer';
import { payLines, type Payslip } from '@/lib/payslip';

const BLACK = '#000000';

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: 'Times-Roman',
    fontSize: 11,
    color: '#000',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  logo: {
    width: 105,
    marginBottom: 5,
  },
  companyInfo: {
    fontSize: 9,
    lineHeight: 1.5,
  },
  bold: { fontFamily: 'Times-Bold' },
  titleBlock: {
    alignItems: 'flex-end',
  },
  title: {
    fontFamily: 'Times-Bold',
    fontSize: 24,
    marginBottom: 8,
  },
  periodText: {
    fontSize: 12,
    color: '#333',
  },

  // Section styling
  section: {
    marginBottom: 14,
  },
  sectionTitle: {
    backgroundColor: '#f1f5f9',
    paddingVertical: 5,
    paddingHorizontal: 8,
    fontFamily: 'Times-Bold',
    fontSize: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1',
    marginBottom: 10,
  },

  // Grid for details
  gridRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  gridLabel: {
    width: '30%',
    fontFamily: 'Times-Bold',
  },
  gridValue: {
    width: '70%',
  },

  // Table
  table: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableHeader: {
    backgroundColor: '#f8fafc',
    fontFamily: 'Times-Bold',
  },
  tableCellDesc: {
    width: '60%',
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRightWidth: 1,
    borderRightColor: '#e2e8f0',
  },
  tableCellValue: {
    width: '40%',
    paddingVertical: 5,
    paddingHorizontal: 8,
    textAlign: 'right',
  },
  
  // Totals
  totalsContainer: {
    marginTop: 6,
    alignItems: 'flex-end',
  },
  grandTotalRow: {
    flexDirection: 'row',
    width: '50%',
    paddingVertical: 8,
    borderTopWidth: 2,
    borderTopColor: BLACK,
    borderBottomWidth: 2,
    borderBottomColor: BLACK,
    marginTop: 4,
  },
  grandTotalLabel: {
    width: '60%',
    fontFamily: 'Times-Bold',
    fontSize: 14,
  },
  grandTotalValue: {
    width: '40%',
    textAlign: 'right',
    fontFamily: 'Times-Bold',
    fontSize: 14,
  },

  hint: { fontSize: 9, color: '#64748b', marginTop: 2 },
  draft: { color: '#b45309', fontFamily: 'Times-Bold', marginBottom: 12 },

  // Signature
  signatureBlock: {
    marginTop: 24,
    width: 250,
  },
  signatureLine: {
    borderBottomWidth: 1,
    borderBottomColor: BLACK,
    marginBottom: 8,
    minHeight: 30,
    justifyContent: 'flex-end',
    paddingBottom: 2,
  },
  signatureText: {
    fontSize: 10,
    color: '#10b981', // green for signed
    fontFamily: 'Times-Italic',
  },
  signatureLabel: {
    fontFamily: 'Times-Bold',
    fontSize: 10,
  }
});

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const formatCurrency = (n: number) => `${n < 0 ? '-' : ''}S$${Math.abs(n).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Built-in PDF fonts have no curly quotes, dashes or symbols like ×. */
const pdfText = (s: string) => s.replace(/×/g, 'x');

/** One page per payslip, so a whole month can be one file. */
const PayslipPDF: React.FC<{ payslips: Payslip[] }> = ({ payslips }) => (
  <Document>
    {payslips.map((payslip, i) => <PayslipPage key={payslip.id ?? i} payslip={payslip} />)}
  </Document>
);

const PayslipPage: React.FC<{ payslip: Payslip }> = ({ payslip }) => {
  const bonus = Number(payslip.total_bonus ?? 0);
  const deductions = Number(payslip.total_deductions ?? 0);
  const lines = [
    ...payLines(payslip),
    ...(bonus ? [{ label: 'Bonus', hint: undefined, amount: bonus }] : []),
    ...(deductions ? [{ label: 'Deductions', hint: undefined, amount: -deductions }] : []),
  ];
  const details = [
    ['Name', payslip.worker_name],
    ['WP Number', payslip.wp_number],
    ['Bank Account', payslip.bank_account],
    ['Payment Date', payslip.paid_on ? formatDate(payslip.paid_on) : ''],
  ];

  return (
      <Page size="A4" style={styles.page}>

        {/* Header */}
        <View style={styles.headerRow}>
          <View>
            <Image src="/logo.png" style={styles.logo} />
            <View style={styles.companyInfo}>
              <Text style={styles.bold}>ABOVE ALL AIRCON PTE LTD</Text>
              <Text>UEN: 202538280D</Text>
              <Text>21 BUKIT BATOK CRESCENT</Text>
              <Text>#12-78 WCEGA TOWER</Text>
            </View>
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.title}>SALARY PAYSLIP</Text>
            <Text style={styles.periodText}>For the month of {MONTHS[payslip.month - 1]} {payslip.year}</Text>
          </View>
        </View>

        {!payslip.approved_at && !payslip.signed_at && <Text style={styles.draft}>DRAFT - not approved yet</Text>}

        {/* Worker Details */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Worker Details</Text>
          {details.map(([label, value]) => (
            <View key={label} style={styles.gridRow}>
              <Text style={styles.gridLabel}>{label}:</Text>
              <Text style={styles.gridValue}>{value || '-'}</Text>
            </View>
          ))}
        </View>

        {/* Salary Breakdown */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Salary Breakdown</Text>
          <View style={styles.table}>
            <View style={[styles.tableRow, styles.tableHeader]}>
              <Text style={styles.tableCellDesc}>Description</Text>
              <Text style={styles.tableCellValue}>Amount</Text>
            </View>
            {lines.map(line => (
              <View key={line.label} style={styles.tableRow}>
                <View style={styles.tableCellDesc}>
                  <Text>{line.label}</Text>
                  {line.hint ? <Text style={styles.hint}>{pdfText(line.hint)}</Text> : null}
                </View>
                <Text style={styles.tableCellValue}>{formatCurrency(line.amount)}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Total */}
        <View style={styles.totalsContainer}>
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandTotalLabel}>Net Salary:</Text>
            <Text style={styles.grandTotalValue}>{formatCurrency(Number(payslip.total_salary))}</Text>
          </View>
        </View>

        {/* Signature */}
        <View style={styles.signatureBlock} wrap={false}>
          {payslip.signature_data ? (
            <View style={{ marginBottom: 4 }}>
              <Image src={payslip.signature_data} style={{ width: 180, height: 50, objectFit: 'contain' }} />
            </View>
          ) : null}
          <View style={styles.signatureLine}>
            {payslip.signed_at ? (
              <Text style={styles.signatureText}>
                Digitally acknowledged on {new Date(payslip.signed_at).toLocaleDateString('en-SG', { 
                  day: 'numeric', month: 'short', year: 'numeric', 
                  hour: '2-digit', minute: '2-digit' 
                })}
              </Text>
            ) : null}
          </View>
          <Text style={styles.signatureLabel}>Worker Signature / Acknowledgment</Text>
        </View>

      </Page>
  );
};

export default PayslipPDF;
