import { progressOf, type Payslip } from '@/lib/payslip'

/** Quoted for a spreadsheet: account numbers keep their zeros, and nothing typed in can run as a formula. */
function cell(value: string | number | null): string {
  if (typeof value === 'number') return String(value)
  const text = value ?? ''
  const safe = /^\d{6,}$/.test(text) ? `="${text}"` : /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}

export function payrollCsv(list: Payslip[]): string {
  const header = ['Worker', 'Bank account', 'Basic paid', 'Leave days', 'MC days', 'Overtime hours', 'Overtime pay', 'Bonus', 'Deductions', 'To pay', 'Status', 'Paid on', 'Signed on']
  const status = { approve: 'To approve', pay: 'To pay', sign: 'To sign', done: 'Finished' }
  const rows = list.map(p => [
    p.worker_name, p.bank_account, Number(p.basic_salary), Number(p.leave_days), Number(p.mc_days), Number(p.total_ot), Number(p.total_ot_amount),
    Number(p.total_bonus), Number(p.total_deductions), Number(p.total_salary), status[progressOf(p).next], p.paid_on, p.signed_at?.slice(0, 10) ?? null,
  ])
  // The mark at the start tells Excel the file is UTF-8.
  return '\uFEFF' + [header, ...rows].map(r => r.map(cell).join(',')).join('\r\n')
}

export function saveFile(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
