import { useState, useMemo, memo } from 'react'
import type { PayslipData } from '@/components/PayslipPDF'
import { downloadPayslip } from '@/components/downloadPayslip'
import SignatureModal from '@/components/SignatureModal'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { cn } from '@/components/ui/cn'
import { STANDARD_WORKING_DAYS, formatHours, fullBasicOf } from '@/lib/payslip'
import { formatDays } from '@/lib/timeOff'

interface Payslip {
  id: string; worker_id: string; month: number; year: number
  worker_name: string; wp_number: string; basic_salary: number; bank_account: string
  working_days: number; ot_per_hour: number; additional_3hr_ot: number
  additional_ot: number; total_ot: number; total_ot_amount: number
  total_bonus: number; total_salary: number
  signed_at: string | null; signature_data: string | null; created_at: string
  weekday_ot_hours?: number; weekday_ot_amount?: number
  sunday_ot_hours?: number; sunday_ot_multiplier?: number; sunday_ot_amount?: number
  /** basic_salary is what's paid; this is the normal month. Empty on older payslips. */
  full_basic_salary?: number | null; leave_days?: number; mc_days?: number
}

interface PayslipsTabProps {
  payslips: Payslip[]
  otEntries: any[]
  bonusEntries: any[]
  timeOff: any[]
  workers: any[]
  month: number; year: number
  role: 'admin' | 'staff'
  onCreatePayslips: (month: number, year: number, workingDaysByWorker?: Record<string, number>) => Promise<any>
  onSignPayslip: (id: string, signatureData?: string) => Promise<any>
}

const MONTH_NAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function formatCurrency(n: number) {
  return new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD', minimumFractionDigits: 2 }).format(n)
}

function IconCheck() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
}

function IconDownload() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>
}

function toPayslipData(p: Payslip): PayslipData {
  return {
    monthName: MONTH_NAMES[p.month],
    year: p.year,
    workerName: p.worker_name,
    wpNumber: p.wp_number || '',
    bankAccount: p.bank_account || '',
    basicSalary: Number(p.basic_salary),
    fullBasic: fullBasicOf(p),
    leaveDays: Number(p.leave_days ?? 0),
    mcDays: Number(p.mc_days ?? 0),
    workingDays: Number(p.working_days),
    otPerHour: Number(p.ot_per_hour),
    additional3hrOt: Number(p.additional_3hr_ot),
    additionalOt: Number(p.additional_ot),
    totalOt: Number(p.total_ot),
    totalOtAmount: Number(p.total_ot_amount),
    totalBonus: Number(p.total_bonus || 0),
    totalSalary: Number(p.total_salary),
    signedAt: p.signed_at,
    signatureData: p.signature_data || undefined,
    weekdayOtHours: p.weekday_ot_hours !== undefined ? Number(p.weekday_ot_hours) : undefined,
    weekdayOtAmount: p.weekday_ot_amount !== undefined ? Number(p.weekday_ot_amount) : undefined,
    sundayOtHours: p.sunday_ot_hours !== undefined ? Number(p.sunday_ot_hours) : undefined,
    sundayOtMultiplier: p.sunday_ot_multiplier !== undefined ? Number(p.sunday_ot_multiplier) : undefined,
    sundayOtAmount: p.sunday_ot_amount !== undefined ? Number(p.sunday_ot_amount) : undefined,
  }
}

const PayslipsTab = memo(function PayslipsTab({ payslips, otEntries, bonusEntries, timeOff, workers, month, year, role, onCreatePayslips, onSignPayslip }: PayslipsTabProps) {
  const [creating, setCreating] = useState(false)
  const [workingDaysOverrides, setWorkingDaysOverrides] = useState<Record<string, number>>({})
  const [showWorkingDaysPanel, setShowWorkingDaysPanel] = useState(false)
  const [signingId, setSigningId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [signatureTarget, setSignatureTarget] = useState<{ id: string; name: string } | null>(null)
  
  const [confirmCreate, setConfirmCreate] = useState(false)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  // The PDF library loads on the first click rather than with the page.
  async function handleDownload(p: Payslip) {
    setDownloadingId(p.id)
    try {
      await downloadPayslip(
        toPayslipData(p),
        `Payslip_${p.worker_name.replace(/\s+/g, '_')}_${MONTH_NAMES[p.month]}_${p.year}.pdf`
      )
    } catch (err) {
      console.error('[payslip] PDF download failed:', err)
      setError('Could not create the payslip PDF. Please try again.')
    } finally {
      setDownloadingId(null)
    }
  }

  const isAdmin = role === 'admin'
  const hasPayslips = payslips.length > 0

  const activeWorkers = useMemo(() => workers.filter(w => w.is_active), [workers])

  // Starts from what the payslips were made with, so recalculating keeps it.
  const workingDaysMap = useMemo(() => {
    const saved = new Map(payslips.map(p => [p.worker_id, Number(p.working_days)]))
    const map: Record<string, number> = {}
    for (const w of activeWorkers) map[w.id] = workingDaysOverrides[w.id] ?? saved.get(w.id) ?? STANDARD_WORKING_DAYS
    return map
  }, [activeWorkers, workingDaysOverrides, payslips])

  const workingDaysAdjustedCount = useMemo(
    () => activeWorkers.filter(w => workingDaysMap[w.id] !== STANDARD_WORKING_DAYS).length,
    [activeWorkers, workingDaysMap]
  )

  // Entries normally update unsigned payslips by themselves; this catches any that didn't.
  const isStale = useMemo(() => {
    const sum = (rows: any[], field: string) => rows.reduce((s, e) => s + Number(e[field]), 0)
    return payslips.some(p => {
      if (p.signed_at) return false // Ignore signed
      const own = (rows: any[]) => rows.filter(e => e.worker_id === p.worker_id)
      const off = own(timeOff)
      const differs = (live: number, saved: number | undefined) => Math.abs(live - Number(saved ?? 0)) >= 0.01
      return (
        differs(sum(own(otEntries), 'hours'), p.additional_ot) ||
        differs(sum(own(bonusEntries), 'amount'), p.total_bonus) ||
        differs(sum(off.filter(e => e.kind === 'leave'), 'days'), p.leave_days) ||
        differs(sum(off.filter(e => e.kind === 'mc'), 'days'), p.mc_days)
      )
    })
  }, [payslips, otEntries, bonusEntries, timeOff])

  async function createPayslips() {
    setConfirmCreate(false)
    setCreating(true); setError(null)
    const result = await onCreatePayslips(month, year, workingDaysMap)
    setCreating(false)
    if (result?.error) setError(result.error)
  }

  function handleSign(id: string, workerName: string) {
    setSignatureTarget({ id, name: workerName })
  }

  async function handleSignatureSubmit(signatureData: string) {
    if (!signatureTarget) return
    setSignatureTarget(null)
    setSigningId(signatureTarget.id)
    const result = await onSignPayslip(signatureTarget.id, signatureData)
    setSigningId(null)
    if (result?.error) setError(result.error)
  }

  const totalBasic = useMemo(() => payslips.reduce((s, p) => s + Number(p.basic_salary), 0), [payslips])
  const totalOtAmt = useMemo(() => payslips.reduce((s, p) => s + Number(p.total_ot_amount), 0), [payslips])
  const totalBonus = useMemo(() => payslips.reduce((s, p) => s + Number(p.total_bonus || 0), 0), [payslips])
  const totalSalary = useMemo(() => payslips.reduce((s, p) => s + Number(p.total_salary), 0), [payslips])

  const unsigned = payslips.filter(p => !p.signed_at).length
  const monthLabel = `${MONTH_NAMES[month]} ${year}`
  const th = 'px-2 min-[1500px]:px-3 py-2.5 font-medium whitespace-nowrap'
  const num = 'px-2 min-[1500px]:px-3 py-3 text-right text-[13px] tabular-nums whitespace-nowrap'

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink">Payslips</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">
            {monthLabel}
            {hasPayslips && (unsigned ? ` · ${unsigned} still to sign` : ' · all signed')}
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setShowWorkingDaysPanel(v => !v)} aria-expanded={showWorkingDaysPanel} className={cn(workingDaysAdjustedCount > 0 && 'border-brand/40 text-brand')}>
              Working days{workingDaysAdjustedCount > 0 ? ` (${workingDaysAdjustedCount} changed)` : ''}
            </Button>
            <Button id="create-payslips-btn" variant="primary" onClick={() => setConfirmCreate(true)} loading={creating}>
              {hasPayslips ? 'Recalculate payslips' : 'Make payslips'}
            </Button>
          </div>
        )}
      </div>

      {isAdmin && showWorkingDaysPanel && (
        <Card className="mb-4 p-5">
          <div className="mb-3 flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">Working days this month</h3>
              <p className="mt-0.5 text-[13px] text-ink-muted">
                Normally {STANDARD_WORKING_DAYS}. Only lower it for someone who joined or left partway through the month. Don’t lower it for leave or MC: add those in Overtime &amp; leave, or the days are taken off twice.
              </p>
            </div>
            {workingDaysAdjustedCount > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setWorkingDaysOverrides(Object.fromEntries(activeWorkers.map(w => [w.id, STANDARD_WORKING_DAYS])))} className="text-brand">Reset all to {STANDARD_WORKING_DAYS}</Button>
            )}
          </div>
          {activeWorkers.length === 0 ? (
            <p className="text-[13px] text-ink-muted">No active workers.</p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2">
              {activeWorkers.map(w => (
                <label key={w.id} className="flex items-center justify-between gap-2 rounded-xl bg-canvas px-3 py-2">
                  <span className="truncate text-[13px] text-ink">{w.name}</span>
                  <Input
                    type="number" min="1" max="31"
                    value={workingDaysMap[w.id]}
                    onChange={e => {
                      const val = parseInt(e.target.value)
                      setWorkingDaysOverrides(prev => ({ ...prev, [w.id]: isNaN(val) ? STANDARD_WORKING_DAYS : val }))
                    }}
                    className="h-8 w-16 text-center"
                  />
                </label>
              ))}
            </div>
          )}
        </Card>
      )}

      {isStale && isAdmin && (
        <p className="mb-4 rounded-xl border border-warn/25 bg-warn-soft px-5 py-3 text-[13px] text-warn">
          <strong className="font-semibold">These payslips are out of date.</strong> Overtime, bonuses, leave or MC changed after they were made. Recalculate to bring them up to date.
        </p>
      )}

      {error && <div role="alert" className="mb-4 rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-[13px] text-bad">{error}</div>}

      {!hasPayslips ? (
        <Card>
          <EmptyState title={`No payslips for ${monthLabel} yet`}>
            {isAdmin ? 'Add overtime, leave, MC and bonuses first, then make payslips for everyone at once.' : 'They haven’t been made for this month yet.'}
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Finalised basic', value: totalBasic },
              { label: 'Overtime', value: totalOtAmt },
              { label: 'Bonuses', value: totalBonus },
              { label: 'Total to pay', value: totalSalary, strong: true },
            ].map(c => (
              <Card key={c.label} className={cn('px-4 py-3.5', c.strong && 'border-brand/25 bg-brand-soft')}>
                <p className={cn('text-xs', c.strong ? 'text-brand' : 'text-ink-muted')}>{c.label}</p>
                <p className={cn('mt-1 text-lg font-semibold tabular-nums', c.strong ? 'text-brand' : 'text-ink')}>{formatCurrency(c.value)}</p>
              </Card>
            ))}
          </div>

          <Card className="overflow-x-auto">
            <table className="w-full min-w-[1070px] border-collapse text-left">
              <thead className="bg-canvas/70 text-xs text-ink-muted">
                <tr>
                  <th className={cn(th, 'pl-5 min-[1500px]:pl-5')}>Worker</th>
                  <th className={cn(th, 'text-right')}>Basic</th>
                  <th className={cn(th, 'text-right')}>Leave days</th>
                  <th className={cn(th, 'text-right')}>MC days</th>
                  <th className={cn(th, 'text-right')}>Finalised basic</th>
                  <th className={cn(th, 'text-right')}>OT rate</th>
                  <th className={cn(th, 'text-right')}>3-hr OT</th>
                  <th className={cn(th, 'text-right')}>Extra OT</th>
                  <th className={cn(th, 'text-right')}>Total OT</th>
                  <th className={cn(th, 'text-right')}>OT pay</th>
                  <th className={cn(th, 'text-right')}>Bonus</th>
                  <th className={cn(th, 'text-right')}>Total</th>
                  <th className={cn(th, 'pr-5 min-[1500px]:pr-5')}>Signature</th>
                </tr>
              </thead>
              <tbody>
                {payslips.map(p => {
                  const sundayHours = Number(p.sunday_ot_hours || 0)
                  const bonus = Number(p.total_bonus || 0)
                  const leave = Number(p.leave_days ?? 0)
                  const mc = Number(p.mc_days ?? 0)
                  const workingDays = Number(p.working_days)
                  return (
                    <tr key={p.id} className="border-t border-line/70 hover:bg-canvas/60">
                      <td className="py-3 pr-3 pl-5">
                        <p className="text-sm font-medium text-ink">{p.worker_name}</p>
                        {p.wp_number && <p className="font-mono text-xs text-ink-muted">{p.wp_number}</p>}
                      </td>
                      <td className={cn(num, 'text-ink-muted')}>{formatCurrency(fullBasicOf(p))}</td>
                      <td className={cn(num, leave > 0 ? 'font-medium text-brand' : 'text-ink-muted')}>{leave > 0 ? formatDays(leave) : '–'}</td>
                      <td className={cn(num, mc > 0 ? 'font-medium text-bad' : 'text-ink-muted')}>{mc > 0 ? formatDays(mc) : '–'}</td>
                      <td className={cn(num, 'font-medium text-ink')}>
                        {formatCurrency(p.basic_salary)}
                        {workingDays !== STANDARD_WORKING_DAYS && <span className="block text-[11px] font-normal text-warn">{workingDays} working days</span>}
                      </td>
                      <td className={cn(num, 'text-ink-muted')}>{formatCurrency(p.ot_per_hour)}</td>
                      <td className={cn(num, 'text-ink-muted')}>{formatHours(Number(p.additional_3hr_ot))}</td>
                      <td className={cn(num, Number(p.additional_ot) > 0 ? 'text-ink' : 'text-ink-muted')}>
                        {Number(p.additional_ot).toFixed(1)}h
                        {sundayHours > 0 && (
                          <span className="block text-[11px] text-warn">{sundayHours.toFixed(1)}h Sunday ({p.sunday_ot_multiplier ?? 1.5}×)</span>
                        )}
                      </td>
                      <td className={cn(num, 'text-ink-soft')}>{Number(p.total_ot).toFixed(1)}h</td>
                      <td className={cn(num, 'text-ink')}>{formatCurrency(p.total_ot_amount)}</td>
                      <td className={cn(num, bonus > 0 ? 'text-ink' : 'text-ink-muted')}>{formatCurrency(bonus)}</td>
                      <td className={cn(num, 'text-sm font-semibold text-ink')}>{formatCurrency(p.total_salary)}</td>
                      <td className="py-3 pr-5 pl-3">
                        <div className="flex items-center justify-between gap-2">
                          {p.signed_at ? (
                            <span className="flex items-center gap-2">
                              <Badge tone="good" icon={<IconCheck />}>Signed</Badge>
                              {/* A data: URL drawn on the spot; next/image has nothing to optimise. */}
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              {p.signature_data && <img src={p.signature_data} alt={`${p.worker_name}'s signature`} className="h-6 rounded border border-line" />}
                            </span>
                          ) : (
                            <Button size="sm" onClick={() => handleSign(p.id, p.worker_name)} loading={signingId === p.id}>Sign</Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDownload(p)}
                            loading={downloadingId === p.id}
                            icon={<IconDownload />}
                            title="Download payslip PDF"
                            aria-label={`Download payslip for ${p.worker_name}`}
                            className="w-8 px-0"
                          />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Card>
        </>
      )}

      <SignatureModal
        isOpen={!!signatureTarget}
        workerName={signatureTarget?.name || ''}
        onClose={() => setSignatureTarget(null)}
        onSubmit={handleSignatureSubmit}
      />

      <Modal
        open={confirmCreate}
        onClose={() => setConfirmCreate(false)}
        size="sm"
        title={`${hasPayslips ? 'Recalculate' : 'Make'} payslips for ${monthLabel}?`}
        description="Signed payslips stay exactly as they are. Unsigned ones are worked out again from the latest overtime, bonuses, leave, MC and working days."
        footer={
          <>
            <Button onClick={() => setConfirmCreate(false)}>Cancel</Button>
            <Button variant="primary" onClick={createPayslips}>{hasPayslips ? 'Recalculate' : 'Make payslips'}</Button>
          </>
        }
      />
    </>
  )
})

export default PayslipsTab
