'use client'

/** The admin's screen: the month at a glance, then approve → pay → sign. */

import { useState } from 'react'
import { approvePayslips, setPaid, signPayslip } from '@/app/actions/salaryActions'
import type { PayItemKind, PayrollMonth } from '@/app/services/salaryService'
import SignatureModal from '@/components/SignatureModal'
import { downloadPayslips } from '@/components/downloadPayslip'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button, type ButtonProps } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/components/ui/cn'
import { STANDARD_WORKING_DAYS, cents, progressOf, type NextStep, type Payslip } from '@/lib/payslip'
import { formatDay, formatDays } from '@/lib/timeOff'
import PayItemsDialog from './PayItemsDialog'
import PayslipSheet from './PayslipSheet'
import { FormDialog } from './TimeDialogs'
import { payrollCsv, saveFile } from './exports'
import { count, money, monthName, plain } from './shared'
import { useSave } from './useSave'

export const STEP: Record<NextStep, { label: string; tone: BadgeTone; filter: string }> = {
  approve: { label: 'To approve', tone: 'warn', filter: 'To approve' },
  pay: { label: 'To pay', tone: 'brand', filter: 'To pay' },
  sign: { label: 'To sign', tone: 'neutral', filter: 'To sign' },
  done: { label: 'Finished', tone: 'good', filter: 'Finished' },
}
const STEPS = Object.keys(STEP) as NextStep[]

const keyOf = (p: Payslip) => p.worker_id ?? p.id ?? p.worker_name
const totalOf = (list: Payslip[]) => cents(list.reduce((s, p) => s + Number(p.total_salary), 0))

type Dialog = { type: 'approve' | 'pay'; list: Payslip[] } | { type: PayItemKind } | { type: 'sign'; payslip: Payslip } | null

export default function PayrollTab({ data, isAdmin, today, reload, goTo, openTime }: {
  data: PayrollMonth
  isAdmin: boolean
  today: string
  reload: () => Promise<void>
  goTo: (month: number, year: number) => void
  openTime: () => void
}) {
  const toast = useToast()
  const { save, saving } = useSave(reload)
  const [filter, setFilter] = useState<NextStep | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [downloading, setDownloading] = useState(false)

  const { month, year, payslips } = data
  const label = monthName(month, year)
  const inStep = (step: NextStep) => payslips.filter(p => progressOf(p).next === step)
  // A filter with nobody left in it would look like an empty payroll.
  const active = filter && inStep(filter).length ? filter : null
  const rows = active ? inStep(active) : payslips
  const selected = rows.filter(p => picked.has(keyOf(p)))
  const target = selected.length ? selected : payslips
  const toApprove = target.filter(p => progressOf(p).next === 'approve')
  const toPay = target.filter(p => progressOf(p).next === 'pay')

  const total = totalOf(payslips)
  const change = data.previousTotal === null ? null : cents(total - data.previousTotal)
  const progress = [
    { label: 'Approved', done: payslips.filter(p => progressOf(p).approved).length },
    { label: 'Paid', done: payslips.filter(p => progressOf(p).paid).length },
    { label: 'Signed', done: payslips.filter(p => progressOf(p).signed).length },
  ]
  const opened = payslips.find(p => keyOf(p) === openKey)

  const toggle = (key: string) => setPicked(was => { const next = new Set(was); if (!next.delete(key)) next.add(key); return next })

  async function download(list: Payslip[]) {
    setDownloading(true)
    try {
      await downloadPayslips(list)
    } catch (err) {
      console.error('[payslip] PDF failed:', err)
      toast.error('Couldn’t create the PDF. Please try again.')
    } finally {
      setDownloading(false)
    }
  }

  async function sign(payslip: Payslip, signature: string) {
    setDialog(null)
    const problem = await save(() => signPayslip(payslip.id!, signature), `Signed by ${payslip.worker_name}.`)
    if (problem) toast.error(problem)
  }

  function nextAction(p: Payslip, look: Pick<ButtonProps, 'variant' | 'size'> = { size: 'sm' }) {
    const { next, signed } = progressOf(p)
    if (next === 'approve') return isAdmin && <Button {...look} onClick={() => setDialog({ type: 'approve', list: [p] })}>Approve</Button>
    if (next === 'pay' && isAdmin) return <Button {...look} onClick={() => setDialog({ type: 'pay', list: [p] })}>Mark as paid</Button>
    if (!signed) return <Button {...look} onClick={() => setDialog({ type: 'sign', payslip: p })}>Sign</Button>
    return null
  }

  if (!payslips.length) {
    return <Card><EmptyState title={`Nobody on the payroll for ${label}`}>Add your team in the Workers tab, or pick another month.</EmptyState></Card>
  }

  const th = 'px-3 py-2.5 font-medium whitespace-nowrap'
  const num = 'px-3 py-3 text-right text-sm tabular-nums whitespace-nowrap'
  const sub = 'block text-[11px] font-normal text-ink-muted'

  return (
    <>
      {data.unfinished.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-warn/25 bg-warn-soft px-4 py-2.5 text-[13px] text-warn">
          <span className="font-medium">Still to finish:</span>
          {data.unfinished.map(u => (
            <button key={`${u.year}-${u.month}`} type="button" onClick={() => goTo(u.month, u.year)} className="rounded-md bg-surface px-2 py-0.5 font-medium underline-offset-2 hover:underline">{monthName(u.month, u.year)}</button>
          ))}
        </div>
      )}

      <Card className="mb-5 flex flex-wrap items-center justify-between gap-x-10 gap-y-5 px-6 py-5">
        <div>
          <p className="text-[13px] text-ink-muted">Total for {label}</p>
          <p className="mt-0.5 text-3xl font-semibold tracking-tight text-ink tabular-nums">{money(total)}</p>
          <p className="mt-1 text-[13px] text-ink-muted">
            {count(payslips.length, 'worker')}
            {change !== null && (change === 0 ? ' · same as last month' : ` · ${money(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than last month`)}
          </p>
        </div>
        <div className="flex flex-1 flex-wrap justify-end gap-x-8 gap-y-3">
          {progress.map(s => (
            <div key={s.label} className="w-36">
              <p className="flex justify-between text-[13px]">
                <span className="text-ink-soft">{s.label}</span>
                <span className="font-semibold text-ink tabular-nums">{s.done}/{payslips.length}</span>
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                <div className={cn('h-full rounded-full transition-all', s.done === payslips.length ? 'bg-good' : 'bg-brand')} style={{ width: `${(s.done / payslips.length) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show">
          {([null, ...STEPS] as const).map(step => {
            const n = step ? inStep(step).length : payslips.length
            if (step && !n) return null
            return (
              <button key={step ?? 'all'} type="button" aria-pressed={active === step} onClick={() => setFilter(step)} className={cn('rounded-full border px-3 py-1.5 text-[13px] font-medium', active === step ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink-soft hover:border-line-strong')}>
                {step ? STEP[step].filter : 'Everyone'} <span className="tabular-nums opacity-70">{n}</span>
              </button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2" data-tour="payroll-actions">
          {selected.length > 0 && <span className="text-[13px] text-ink-soft tabular-nums">{selected.length} ticked · {money(totalOf(selected))}</span>}
          <Button variant="ghost" onClick={() => saveFile(payrollCsv(target), `Payroll ${label}.csv`)}>Export to Excel</Button>
          <Button variant="ghost" onClick={() => download(target)} loading={downloading}>Payslip PDFs</Button>
          {isAdmin && <Button onClick={() => setDialog({ type: 'bonus' })}>Add bonus</Button>}
          {isAdmin && <Button onClick={() => setDialog({ type: 'deduction' })}>Add deduction</Button>}
          {isAdmin && toApprove.length > 0 ? (
            <Button variant="primary" onClick={() => setDialog({ type: 'approve', list: toApprove })}>Approve {selected.length ? toApprove.length : `all ${toApprove.length}`}</Button>
          ) : isAdmin && toPay.length > 0 && (
            <Button variant="primary" onClick={() => setDialog({ type: 'pay', list: toPay })}>Mark {selected.length ? toPay.length : `all ${toPay.length}`} as paid</Button>
          )}
        </div>
      </div>

      <Card className="overflow-x-auto" data-tour="payroll-table">
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead className="bg-canvas/70 text-xs text-ink-muted">
            <tr>
              <th className="w-10 pl-5">
                <input type="checkbox" aria-label="Tick everyone shown" className="size-4 align-middle accent-brand" checked={rows.length > 0 && selected.length === rows.length} onChange={e => setPicked(e.target.checked ? new Set(rows.map(keyOf)) : new Set())} />
              </th>
              <th className={th}>Worker</th>
              <th className={cn(th, 'text-right')}>Basic</th>
              <th className={cn(th, 'text-right')}>Overtime</th>
              <th className={cn(th, 'text-right')}>Bonus</th>
              <th className={cn(th, 'text-right')}>Deductions</th>
              <th className={cn(th, 'text-right')}>To pay</th>
              <th className={th}>Status</th>
              <th className="w-36 pr-5"><span className="sr-only">Next step</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(p => {
              const step = STEP[progressOf(p).next]
              const days = [
                Number(p.leave_days) > 0 && `${formatDays(Number(p.leave_days))} leave`,
                Number(p.mc_days) > 0 && `${formatDays(Number(p.mc_days))} MC`,
                Number(p.working_days) !== STANDARD_WORKING_DAYS && `${p.working_days} working days`,
              ].filter(Boolean).join(' · ')
              return (
                <tr key={keyOf(p)} onClick={() => setOpenKey(keyOf(p))} className={cn('cursor-pointer border-t border-line/70 hover:bg-canvas/60', picked.has(keyOf(p)) && 'bg-brand-soft/50')}>
                  <td className="pl-5" onClick={e => e.stopPropagation()}>
                    <input type="checkbox" aria-label={`Tick ${p.worker_name}`} className="size-4 align-middle accent-brand" checked={picked.has(keyOf(p))} onChange={() => toggle(keyOf(p))} />
                  </td>
                  <td className="px-3 py-3">
                    <button type="button" onClick={() => setOpenKey(keyOf(p))} className="flex items-center gap-2.5 text-left text-sm font-medium text-ink hover:text-brand">
                      <Avatar name={p.worker_name} size="sm" />
                      {p.worker_name}
                    </button>
                  </td>
                  <td className={cn(num, 'text-ink')}>{money(p.basic_salary)}{days && <span className={cn(sub, 'text-brand')}>{days}</span>}</td>
                  <td className={cn(num, 'text-ink')}>{money(p.total_ot_amount)}<span className={sub}>{plain(p.total_ot)} hours</span></td>
                  <td className={cn(num, Number(p.total_bonus) ? 'text-ink' : 'text-ink-muted')}>{Number(p.total_bonus) ? money(p.total_bonus) : '–'}</td>
                  <td className={cn(num, Number(p.total_deductions) ? 'text-bad' : 'text-ink-muted')}>{Number(p.total_deductions) ? `−${money(p.total_deductions)}` : '–'}</td>
                  <td className={cn(num, 'text-[15px] font-semibold text-ink')}>{money(p.total_salary)}</td>
                  <td className="px-3"><Badge tone={step.tone}>{step.label}</Badge>{p.paid_on && <span className={sub}>Paid {formatDay(p.paid_on)}</span>}</td>
                  <td className="pr-5 text-right" onClick={e => e.stopPropagation()}>{nextAction(p)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>
      <p className="mt-3 text-xs text-ink-muted">Click a worker to see how their pay is worked out. Amounts update by themselves until you approve them.</p>

      {opened && (
        <PayslipSheet
          key={keyOf(opened)}
          payslip={opened}
          data={data}
          isAdmin={isAdmin}
          today={today}
          save={save}
          saving={saving}
          onClose={() => setOpenKey(null)}
          onDownload={() => download([opened])}
          downloading={downloading}
          openTime={openTime}
          action={nextAction(opened, { variant: 'primary' })}
        />
      )}

      {dialog?.type === 'approve' && (
        <FormDialog
          title={dialog.list.length === 1 ? `Approve ${dialog.list[0].worker_name}’s pay?` : `Approve pay for ${count(dialog.list.length, 'worker')}?`}
          description={`${money(totalOf(dialog.list))} for ${label}. After this the amount is fixed, and overtime, leave and bonuses for the month can’t be changed unless you reopen it.`}
          submit="Approve"
          saving={saving}
          onClose={() => setDialog(null)}
          onSubmit={async () => {
            const problem = await save(() => approvePayslips(month, year, dialog.list.map(p => ({ worker_id: p.worker_id!, total: Number(p.total_salary) }))), `Approved ${count(dialog.list.length, 'payslip')}.`)
            // Someone logged time meanwhile: show the new amounts behind the message.
            if (problem) await reload()
            else setPicked(new Set())
            return problem
          }}
        />
      )}
      {dialog?.type === 'pay' && <PaidDialog list={dialog.list} today={today} save={save} saving={saving} onClose={() => { setDialog(null); setPicked(new Set()) }} />}
      {(dialog?.type === 'bonus' || dialog?.type === 'deduction') && (
        <PayItemsDialog kind={dialog.type} data={data} today={today} save={save} saving={saving} onClose={() => setDialog(null)} />
      )}
      <SignatureModal
        isOpen={dialog?.type === 'sign'}
        workerName={dialog?.type === 'sign' ? dialog.payslip.worker_name : ''}
        onClose={() => setDialog(null)}
        onSubmit={signature => { if (dialog?.type === 'sign') void sign(dialog.payslip, signature) }}
      />
    </>
  )
}

function PaidDialog({ list, today, save, saving, onClose }: { list: Payslip[]; today: string; save: ReturnType<typeof useSave>['save']; saving: boolean; onClose: () => void }) {
  const [date, setDate] = useState(today)
  return (
    <FormDialog
      title={list.length === 1 ? `Mark ${list[0].worker_name} as paid` : `Mark ${count(list.length, 'worker')} as paid`}
      description={`${money(totalOf(list))} in total. This records the payment; it doesn’t send any money.`}
      submit="Mark as paid"
      saving={saving}
      onClose={onClose}
      onSubmit={() => save(() => setPaid(list.map(p => p.id!), date), `Marked ${count(list.length, 'payslip')} as paid.`)}
    >
      <Field label="Payment date" required htmlFor="paid-on" hint="Shown on the payslip.">
        <Input id="paid-on" type="date" required value={date} onChange={e => setDate(e.target.value)} className="w-48" />
      </Field>
    </FormDialog>
  )
}
