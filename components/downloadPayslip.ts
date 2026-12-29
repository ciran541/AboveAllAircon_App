import { createElement } from 'react'
import type { Payslip } from '@/lib/payslip'

/**
 * Saves payslips as one PDF, a page each. The PDF library (~1.5 MB) loads on
 * the first click rather than with the page.
 */
export async function downloadPayslips(payslips: Payslip[]) {
  const [{ pdf }, { default: PayslipPDF }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('./PayslipPDF'),
  ])
  // pdf() is typed for a <Document> element; PayslipPDF renders one.
  const blob = await pdf(createElement(PayslipPDF, { payslips }) as any).toBlob()
  const [first] = payslips
  const who = payslips.length === 1 ? first.worker_name.replace(/\s+/g, '_') : `${payslips.length}_workers`
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `Payslip_${who}_${first.year}-${String(first.month).padStart(2, '0')}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
