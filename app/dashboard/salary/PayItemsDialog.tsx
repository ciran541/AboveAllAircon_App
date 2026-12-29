'use client'

/** Bonuses or deductions: for the whole team at once, or just one worker. */

import { useState } from 'react'
import { addPayItems } from '@/app/actions/salaryActions'
import type { PayItemKind, PayrollMonth } from '@/app/services/salaryService'
import { Field, Input } from '@/components/ui/Field'
import { progressOf } from '@/lib/payslip'
import { monthDates } from '@/lib/timeOff'
import { FormDialog } from './TimeDialogs'
import { count, monthName } from './shared'
import type { Save } from './useSave'

export default function PayItemsDialog({ kind, workerId, data, today, save, saving, onClose }: {
  kind: PayItemKind
  /** Leave out for everyone still open this month. */
  workerId?: string
  data: PayrollMonth
  today: string
  save: Save
  saving: boolean
  onClose: () => void
}) {
  const dates = monthDates(data.month, data.year)
  const [date, setDate] = useState(dates.includes(today) ? today : dates.at(-1)!)
  const [notes, setNotes] = useState('')
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const workers = data.payslips.filter(p => p.worker_id && !progressOf(p).approved && (!workerId || p.worker_id === workerId))
  const items = workers.map(p => ({ worker_id: p.worker_id!, amount: Number(amounts[p.worker_id!]) || 0 })).filter(i => i.amount > 0)
  const bonus = kind === 'bonus'

  return (
    <FormDialog
      title={bonus ? 'Add bonus' : 'Add deduction'}
      description={bonus ? `Added to ${monthName(data.month, data.year)} pay.` : `A salary advance or anything else to take off ${monthName(data.month, data.year)} pay.`}
      submit={workerId || !items.length ? 'Add' : `Add for ${count(items.length, 'worker')}`}
      saving={saving}
      disabled={!items.length || !date}
      onClose={onClose}
      onSubmit={() => save(() => addPayItems(kind, items, date, notes.trim()), `${bonus ? 'Bonus' : 'Deduction'} added.`)}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label={bonus ? 'What for?' : 'Reason'} required={!bonus} htmlFor="item-notes" hint={bonus ? undefined : 'Shown on the payslip.'}>
          <Input id="item-notes" required={!bonus} value={notes} onChange={e => setNotes(e.target.value)} placeholder={bonus ? 'e.g. Performance bonus' : 'e.g. Salary advance'} />
        </Field>
        <Field label="Date" required htmlFor="item-date">
          <Input id="item-date" type="date" required min={dates[0]} max={dates.at(-1)} value={date} onChange={e => setDate(e.target.value)} />
        </Field>
      </div>
      {workers.length === 0 && <p className="text-[13px] text-ink-muted">Everyone’s pay is already approved for this month.</p>}
      <ul className="divide-y divide-line/70">
        {workers.map(p => (
          <li key={p.worker_id} className="flex items-center justify-between gap-3 py-2">
            <label htmlFor={`item-${p.worker_id}`} className="text-sm text-ink">{p.worker_name}</label>
            <Input id={`item-${p.worker_id}`} type="number" min="0" step="0.01" placeholder="$" value={amounts[p.worker_id!] ?? ''} onChange={e => setAmounts(a => ({ ...a, [p.worker_id!]: e.target.value }))} className="h-9 w-32 text-right" />
          </li>
        ))}
      </ul>
    </FormDialog>
  )
}
