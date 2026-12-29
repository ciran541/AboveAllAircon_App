'use client'

import { useState } from 'react'
import { createWorker, setWorkerActive, updateWorker } from '@/app/actions/salaryActions'
import type { PayrollMonth, Worker } from '@/app/services/salaryService'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input, Select } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import { FIRST_MONTH, monthKey, payRateFor, type PayRate } from '@/lib/payslip'
import { FormDialog } from './TimeDialogs'
import { count, money, monthName, plain } from './shared'
import { useSave, type Save } from './useSave'

const nameOfMonth = (key: string) => monthName(Number(key.slice(5, 7)), Number(key.slice(0, 4)))

export default function WorkersTab({ data, isAdmin, today, reload }: { data: PayrollMonth; isAdmin: boolean; today: string; reload: () => Promise<void> }) {
  const toast = useToast()
  const { save, saving } = useSave(reload)
  const [dialog, setDialog] = useState<{ type: 'edit'; worker: Worker | null } | { type: 'remove'; worker: Worker } | null>(null)
  const [year, month] = today.split('-').map(Number)
  const active = data.workers.filter(w => w.is_active)
  const left = data.workers.filter(w => !w.is_active)
  const upcoming = (w: Worker) => data.rates.filter(r => r.worker_id === w.id && r.from_month.slice(0, 7) > today.slice(0, 7)).sort((a, b) => a.from_month.localeCompare(b.from_month))[0]

  async function bringBack(w: Worker) {
    const problem = await save(() => setWorkerActive(w.id, true), `${w.name} is back on the payroll.`)
    if (problem) toast.error(problem)
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-[13px] text-ink-soft">{count(active.length, 'worker')} on the payroll</p>
        {isAdmin && <Button variant="primary" onClick={() => setDialog({ type: 'edit', worker: null })}>Add worker</Button>}
      </div>

      <Card className="overflow-x-auto">
        {active.length === 0 ? (
          <EmptyState title="No workers yet">Add the team here. Then log their time, and their pay works itself out.</EmptyState>
        ) : (
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead className="bg-canvas/70 text-xs text-ink-muted">
              <tr>
                <th className="px-5 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 text-right font-medium">Monthly basic</th>
                <th className="px-4 py-2.5 font-medium">Sunday rate</th>
                <th className="px-4 py-2.5 text-right font-medium">Levy</th>
                <th className="px-4 py-2.5 font-medium">Bank account</th>
                <th className="px-4 py-2.5 font-medium">Work permit</th>
                <th className="px-4 py-2.5 font-medium">FIN</th>
                {isAdmin && <th className="w-40 px-4"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {active.map(w => {
                const pay = payRateFor(w, data.rates, month, year)
                const next = upcoming(w)
                return (
                  <tr key={w.id} className="border-t border-line/70 hover:bg-canvas/60">
                    <td className="px-5 py-3"><span className="flex items-center gap-2.5 text-sm font-medium text-ink"><Avatar name={w.name} size="sm" />{w.name}</span></td>
                    <td className="px-4 py-3 text-right text-sm font-medium text-ink tabular-nums">
                      {money(pay.basic)}
                      {next && <span className="block text-[11px] font-normal text-brand">{money(next.basic_salary)} from {nameOfMonth(next.from_month)}</span>}
                    </td>
                    <td className="px-4 py-3"><Badge tone={pay.sundayMultiplier >= 2 ? 'brand' : 'neutral'}>{plain(pay.sundayMultiplier)}×</Badge></td>
                    <td className="px-4 py-3 text-right text-sm text-ink-soft tabular-nums">{Number(w.levy) ? money(w.levy) : '–'}</td>
                    <td className="px-4 py-3 text-sm text-ink-soft">{w.bank_account || '–'}</td>
                    <td className="px-4 py-3 text-[13px] text-ink-soft tabular-nums">{w.wp_number || '–'}</td>
                    <td className="px-4 py-3 text-[13px] text-ink-soft tabular-nums">{w.fin_no || '–'}</td>
                    {isAdmin && (
                      <td className="px-4 py-3">
                        <span className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setDialog({ type: 'edit', worker: w })} aria-label={`Edit ${w.name}`}>Edit</Button>
                          <Button size="sm" variant="ghost" onClick={() => setDialog({ type: 'remove', worker: w })} aria-label={`Remove ${w.name}`} className="hover:bg-bad-soft hover:text-bad">Remove</Button>
                        </span>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>

      {left.length > 0 && (
        <details className="mt-4 text-[13px] text-ink-soft">
          <summary className="cursor-pointer select-none">{count(left.length, 'past worker')}</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {left.map(w => <li key={w.id} className="flex items-center gap-3">{w.name}{isAdmin && <Button size="sm" variant="ghost" disabled={saving} onClick={() => bringBack(w)}>Bring back</Button>}</li>)}
          </ul>
        </details>
      )}

      {dialog?.type === 'edit' && <WorkerDialog worker={dialog.worker} rates={data.rates.filter(r => r.worker_id === dialog.worker?.id)} today={today} save={save} saving={saving} onClose={() => setDialog(null)} />}
      {dialog?.type === 'remove' && (
        <FormDialog
          danger
          title={`Remove ${dialog.worker.name}?`}
          description="They won’t be on new payrolls. Past payslips are kept, and a month where they still have time or bonuses logged will still show them so you can pay it."
          submit="Remove worker"
          saving={saving}
          onClose={() => setDialog(null)}
          onSubmit={() => save(() => setWorkerActive(dialog.worker.id, false), `${dialog.worker.name} removed.`)}
        />
      )}
    </>
  )
}

function WorkerDialog({ worker, rates, today, save, saving, onClose }: { worker: Worker | null; rates: PayRate[]; today: string; save: Save; saving: boolean; onClose: () => void }) {
  const [year, month] = today.split('-').map(Number)
  const now = worker ? payRateFor(worker, rates, month, year) : null
  const [form, setForm] = useState({
    name: worker?.name ?? '',
    basic: now ? String(now.basic) : '',
    sunday: String(now?.sundayMultiplier ?? 1.5),
    levy: worker ? String(worker.levy ?? 0) : '',
    bank: worker?.bank_account ?? '',
    permit: worker?.wp_number ?? '',
    fin: worker?.fin_no ?? '',
    started: worker ? (worker.start_date ?? '') : today,
    from: monthKey(month, year),
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }))
  const payChanged = !!now && (Number(form.basic) !== now.basic || Number(form.sunday) !== now.sundayMultiplier)
  // From three months back, for a late correction, to a year ahead.
  const months = Array.from({ length: 16 }, (_, i) => { const d = new Date(year, month - 4 + i, 1); return monthKey(d.getMonth() + 1, d.getFullYear()) })
  const history = rates.filter(r => r.from_month !== FIRST_MONTH).sort((a, b) => b.from_month.localeCompare(a.from_month))

  async function submit() {
    const pay = { basic_salary: Number(form.basic), sunday_ot_multiplier: Number(form.sunday) }
    const details = { name: form.name.trim(), wp_number: form.permit.trim(), bank_account: form.bank.trim(), fin_no: form.fin.trim(), levy: Number(form.levy) || 0, start_date: form.started || null }
    if (!details.name) return 'Enter the worker’s name.'
    if (!(pay.basic_salary > 0)) return 'Enter a monthly basic above zero.'
    return worker
      ? save(() => updateWorker(worker.id, details, payChanged ? { ...pay, fromMonth: form.from } : undefined), 'Saved.')
      : save(() => createWorker(details, pay), `${details.name} added.`)
  }

  return (
    <FormDialog title={worker ? `Edit ${worker.name}` : 'Add a worker'} submit={worker ? 'Save changes' : 'Add worker'} saving={saving} onClose={onClose} onSubmit={submit}>
      <Field label="Full name" required htmlFor="w-name"><Input id="w-name" required autoFocus value={form.name} onChange={set('name')} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Monthly basic (SGD)" required htmlFor="w-basic"><Input id="w-basic" type="number" step="0.01" min="0" required value={form.basic} onChange={set('basic')} /></Field>
        <Field label="Sunday overtime rate" required htmlFor="w-sunday" hint="1.5 is the normal overtime rate, 2 is double."><Input id="w-sunday" type="number" step="0.1" min="1" max="5" required value={form.sunday} onChange={set('sunday')} /></Field>
      </div>
      {payChanged && (
        <Field label="New pay starts from" htmlFor="w-from" hint="Months before this keep the old pay. Approved payslips never change." className="rounded-xl bg-brand-soft p-4">
          <Select id="w-from" value={form.from} onChange={set('from')}>{months.map(m => <option key={m} value={m}>{nameOfMonth(m)}</option>)}</Select>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Started on" htmlFor="w-started" hint="They’re on the payroll from this month."><Input id="w-started" type="date" value={form.started} onChange={set('started')} /></Field>
        <Field label="Levy (SGD)" htmlFor="w-levy"><Input id="w-levy" type="number" step="0.01" min="0" value={form.levy} onChange={set('levy')} /></Field>
      </div>
      <Field label="Bank account" htmlFor="w-bank"><Input id="w-bank" value={form.bank} onChange={set('bank')} placeholder="e.g. POSB 123-45678-9" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Work permit no." htmlFor="w-permit"><Input id="w-permit" value={form.permit} onChange={set('permit')} /></Field>
        <Field label="FIN" htmlFor="w-fin"><Input id="w-fin" value={form.fin} onChange={set('fin')} /></Field>
      </div>
      {history.length > 0 && (
        <div className="text-[13px] text-ink-soft">
          <p className="font-medium text-ink">Pay changes</p>
          <ul>{history.map(r => <li key={r.from_month}>{nameOfMonth(r.from_month)}: {money(r.basic_salary)}, Sunday {plain(r.sunday_ot_multiplier)}×</li>)}</ul>
        </div>
      )}
    </FormDialog>
  )
}
