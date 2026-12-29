'use client'

/** One worker's month, line by line, with everything that can be done to it. */

import { useState, type ReactNode } from 'react'
import { deletePayItem, reopenPayslip, setPaid, setWorkingDays } from '@/app/actions/salaryActions'
import type { PayItem, PayItemKind, PayrollMonth } from '@/app/services/salaryService'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Sheet } from '@/components/ui/Sheet'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/components/ui/cn'
import { STANDARD_WORKING_DAYS, cents, payLines, progressOf, type Payslip } from '@/lib/payslip'
import { formatDay } from '@/lib/timeOff'
import PayItemsDialog from './PayItemsDialog'
import { STEP } from './PayrollTab'
import { FormDialog } from './TimeDialogs'
import { money, monthName } from './shared'
import type { Save } from './useSave'

export default function PayslipSheet({ payslip: p, data, isAdmin, today, save, saving, onClose, onDownload, downloading, openTime, action }: {
  payslip: Payslip
  data: PayrollMonth
  isAdmin: boolean
  today: string
  save: Save
  saving: boolean
  onClose: () => void
  onDownload: () => void
  downloading: boolean
  openTime: () => void
  /** The next step's button. */
  action: ReactNode
}) {
  const toast = useToast()
  const [dialog, setDialog] = useState<PayItemKind | 'reopen' | 'days' | null>(null)
  const { approved, paid, signed, next } = progressOf(p)
  const canEdit = isAdmin && !approved
  const lines = payLines(p)
  const versions = data.versions.filter(v => v.worker_id === p.worker_id)

  async function run(change: Parameters<Save>[0], message: string) {
    const problem = await save(change, message)
    if (problem) toast.error(problem)
  }

  /** The separate bonuses or deductions, unless they've changed since an older payslip was signed. */
  function items(kind: PayItemKind, list: PayItem[], total: number) {
    const own = list.filter(i => i.worker_id === p.worker_id)
    const matches = Math.abs(cents(own.reduce((s, i) => s + Number(i.amount), 0)) - Number(total)) < 0.005
    if (!Number(total)) return null
    const sign = kind === 'bonus' ? '' : '−'
    const name = kind === 'bonus' ? 'Bonus' : 'Deduction'
    if (!matches) return <Line label={name} amount={`${sign}${money(total)}`} bad={kind === 'deduction'} />
    return own.map(i => (
      <Line
        key={i.id}
        label={i.notes || name}
        hint={`${name}, ${formatDay(i.entry_date)}`}
        amount={`${sign}${money(i.amount)}`}
        bad={kind === 'deduction'}
        remove={canEdit ? { disabled: saving, onClick: () => run(() => deletePayItem(kind, i.id), `${name} removed.`) } : undefined}
      />
    ))
  }

  return (
    <>
      <Sheet
        open
        onClose={() => { if (!dialog) onClose() }}
        title={p.worker_name}
        description={`${monthName(p.month, p.year)}${p.bank_account ? ` · ${p.bank_account}` : ''}`}
        footer={
          <>
            {isAdmin && approved && p.id && <Button variant="ghost" onClick={() => setDialog('reopen')}>Reopen</Button>}
            <Button onClick={onDownload} loading={downloading}>{approved ? 'Payslip PDF' : 'Preview PDF'}</Button>
            {action}
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-end justify-between gap-4 rounded-2xl bg-canvas px-5 py-4">
            <div>
              <p className="text-[13px] text-ink-muted">To pay</p>
              <p className="text-3xl font-semibold tracking-tight text-ink tabular-nums">{money(p.total_salary)}</p>
            </div>
            <Badge tone={STEP[next].tone}>{STEP[next].label}</Badge>
          </div>

          <ol className="grid grid-cols-3 gap-2 text-[13px]">
            {([['Approved', approved, p.approved_at?.slice(0, 10)], ['Paid', paid, p.paid_on], ['Signed', signed, p.signed_at?.slice(0, 10)]] as const).map(([label, isDone, date]) => (
              <li key={label} className={cn('border-t-2 pt-2', isDone ? 'border-good text-ink' : 'border-line text-ink-muted')}>
                <span className="font-medium">{label}</span>
                <span className="block text-xs text-ink-muted">{date ? formatDay(date) : isDone ? 'Yes' : 'Not yet'}</span>
              </li>
            ))}
          </ol>

          <section>
            <h3 className="mb-1 text-[13px] font-semibold text-ink">How it’s worked out</h3>
            <ul className="divide-y divide-line/70">
              {lines.map(l => <Line key={l.label} label={l.label} hint={l.hint} amount={l.amount < 0 ? `−${money(-l.amount)}` : money(l.amount)} bad={l.amount < 0} />)}
              {items('bonus', data.bonuses, p.total_bonus)}
              {items('deduction', data.deductions, p.total_deductions)}
              <li className="flex justify-between py-3 text-[15px] font-semibold text-ink"><span>To pay</span><span className="tabular-nums">{money(p.total_salary)}</span></li>
            </ul>
          </section>

          {canEdit && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold text-ink">Make a change</h3>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setDialog('bonus')}>Add bonus</Button>
                <Button size="sm" onClick={() => setDialog('deduction')}>Add deduction</Button>
                <Button size="sm" onClick={openTime}>Overtime, leave or MC</Button>
                <Button size="sm" onClick={() => setDialog('days')}>Joined or left mid-month</Button>
              </div>
            </section>
          )}

          {p.signature_data && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold text-ink">Signature</h3>
              {/* A data: URL drawn on the spot; next/image has nothing to optimise. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.signature_data} alt={`${p.worker_name}'s signature`} className="h-20 rounded-xl border border-line bg-white" />
            </section>
          )}

          {isAdmin && p.approved_at && p.paid_on && p.id && (
            <button type="button" disabled={saving} onClick={() => run(() => setPaid([p.id!], null), 'Payment mark removed.')} className="self-start text-[13px] text-ink-muted underline underline-offset-2 hover:text-ink">Marked as paid by mistake? Undo</button>
          )}

          {versions.length > 0 && (
            <section>
              <h3 className="mb-1 text-[13px] font-semibold text-ink">Earlier versions</h3>
              <ul className="divide-y divide-line/70 text-[13px] text-ink-soft">
                {versions.map(v => <li key={v.id} className="flex justify-between gap-4 py-2"><span>Reopened {formatDay(v.created_at.slice(0, 10))}{v.reason && `: ${v.reason}`}</span><span className="tabular-nums">was {money(v.total)}</span></li>)}
              </ul>
            </section>
          )}
        </div>
      </Sheet>

      {(dialog === 'bonus' || dialog === 'deduction') && <Above><PayItemsDialog kind={dialog} workerId={p.worker_id!} data={data} today={today} save={save} saving={saving} onClose={() => setDialog(null)} /></Above>}
      {dialog === 'days' && <Above><DaysDialog payslip={p} save={save} saving={saving} onClose={() => setDialog(null)} /></Above>}
      {dialog === 'reopen' && <Above><ReopenDialog payslip={p} save={save} saving={saving} onClose={() => setDialog(null)} /></Above>}
    </>
  )
}

/** Dialogs normally sit below side panels; these open from one. */
const Above = ({ children }: { children: ReactNode }) => <div className="relative z-[1400]">{children}</div>

function Line({ label, hint, amount, bad, remove }: { label: string; hint?: string; amount: string; bad?: boolean; remove?: { disabled: boolean; onClick: () => void } }) {
  return (
    <li className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <span className="min-w-0 text-ink">{label}{hint && <span className="block text-xs text-ink-muted">{hint}</span>}</span>
      <span className="flex shrink-0 items-center gap-2">
        <span className={cn('tabular-nums', bad ? 'text-bad' : 'text-ink')}>{amount}</span>
        {remove && <button type="button" {...remove} aria-label={`Remove ${label}`} className="grid size-6 place-items-center rounded-md text-ink-muted hover:bg-bad-soft hover:text-bad">×</button>}
      </span>
    </li>
  )
}

function DaysDialog({ payslip: p, save, saving, onClose }: { payslip: Payslip; save: Save; saving: boolean; onClose: () => void }) {
  const [days, setDays] = useState(String(p.working_days))
  return (
    <FormDialog
      title="Joined or left mid-month"
      description="How many working days were they employed this month? Leave and MC are separate: don’t take them off here."
      submit="Save"
      saving={saving}
      onClose={onClose}
      onSubmit={() => save(() => setWorkingDays(p.worker_id!, p.month, p.year, Number(days)), 'Saved.')}
    >
      <Field label="Working days" required htmlFor="working-days" hint={`A full month is ${STANDARD_WORKING_DAYS}.`}>
        <Input id="working-days" type="number" required min="1" max="31" step="1" autoFocus value={days} onChange={e => setDays(e.target.value)} className="w-28" />
      </Field>
    </FormDialog>
  )
}

function ReopenDialog({ payslip: p, save, saving, onClose }: { payslip: Payslip; save: Save; saving: boolean; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const undone = ['the approval', p.paid_on && 'the payment date', p.signed_at && 'the signature'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')
  return (
    <FormDialog
      danger
      title={`Reopen ${p.worker_name}’s payslip?`}
      description={`This clears ${undone}, so the pay can be corrected and approved again. A copy of the current payslip is kept.`}
      submit="Reopen"
      saving={saving}
      onClose={onClose}
      onSubmit={() => save(() => reopenPayslip(p.id!, reason.trim()), 'Reopened. Make the change, then approve it again.')}
    >
      <Field label="Why?" required htmlFor="reopen-reason">
        <Input id="reopen-reason" required autoFocus value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Missed overtime on 12 Dec" />
      </Field>
    </FormDialog>
  )
}
