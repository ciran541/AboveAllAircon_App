import { createElement } from 'react'
import type { PayslipData } from './PayslipPDF'

/**
 * Builds a payslip PDF and saves it, loading the PDF library only now.
 *
 * The Salary page used to render a <PDFDownloadLink> per row, which pulled
 * @react-pdf (~1.5 MB) into the page up front and generated every row's PDF
 * on mount whether or not anyone downloaded it.
 */
export async function downloadPayslip(data: PayslipData, fileName: string) {
  const [{ pdf }, { default: PayslipPDF }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('./PayslipPDF'),
  ])
  // pdf() is typed for a <Document> element; PayslipPDF renders one.
  const blob = await pdf(createElement(PayslipPDF, { data }) as any).toBlob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
