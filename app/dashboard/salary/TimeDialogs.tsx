'use client'

/** The three ways to log time: one day, the team's overtime, or a stretch of leave or MC. */

import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { saveDays } from '@/app/actions/salaryActions'
import type { DayChange, Worker } from '@/app/services/salaryService'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { cn } from '@/components/ui/cn'
import { TIME_OFF_LABEL, formatDay, formatDays, isSunday, workingDates, type TimeOffKind } from '@/lib/timeOff'
import type { Day, DayLookup } from './TimeTab'
import { count, plain } from './shared'
import type { Save } from './useSave'

type Common = { save: Save; saving: boolean; onClose: () => void }

/** A dialog that is one form: Enter saves, and problems show inside it. */
export function FormDialog({ title, description, submit, saving, disabled, danger, onSubmit, onClose, children }: {
  title: string
  description?: ReactNode
  submit: string
  saving: boolean
  disabled?: boolean
  danger?: boolean
  /** Resolves to what went wrong, or null to close. */
  onSubmit: () => Promise<string | null>
  onClose: () => void
  children?: ReactNode
}) {
  const id = useId()
  const [error, setError] = useState<string | null>(null)
  async function handle(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const problem = await onSubmit()
    if (problem) setError(problem)
    else onClose()
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      description={description}
      tone={danger ? 'danger' : 'default'}
      footer={
        <>
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form={id} variant={danger ? 'danger' : 'primary'} loading={saving} disabled={disabled}>{submit}</Button>
        </>
      }
    >
      <form id={id} onSubmit={handle} className="flex flex-col gap-5">
        {error && <div role="alert" className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-[13px] text-bad">{error}</div>}
        {children}
      </form>
    </Modal>
  )
}

function Choice({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-4" role="group" aria-label={label}>
      <span className="text-sm font-medium text-ink">{label}</span>
      <div className="inline-flex rounded-[10px] bg-surface-muted p-0.5">
        {([[0, 'None'], [0.5, 'Half day'], [1, 'Full day']] as const).map(([n, text]) => (
          <button key={n} type="button" aria-pressed={value === n} onClick={() => onChange(n)} className={cn('rounded-lg px-3 py-1.5 text-[13px] font-medium', value === n ? 'bg-surface text-ink shadow-card' : 'text-ink-muted hover:text-ink')}>{text}</button>
        ))}
      </div>
    </div>
  )
}

export function DayDialog({ worker, date, day, save, saving, onClose }: Common & { worker: Worker; date: string; day: Day }) {
  const sunday = isSunday(date)
  const [hours, setHours] = useState(day.ot ? plain(day.ot) : '')
  const [leave, setLeave] = useState(day.leave)
  const [mc, setMc] = useState(day.mc)
  const [note, setNote] = useState(day.note)
  // A day off can't be more than a whole day, so one choice gives way to the other.
  const choose = (set: (n: number) => void, other: number, setOther: (n: number) => void) => (n: number) => {
    set(n)
    if (n + other > 1) setOther(1 - n)
  }

  return (
    <FormDialog
      title={worker.name}
      description={formatDay(date)}
      submit="Save"
      saving={saving}
      onClose={onClose}
      onSubmit={() => save(() => saveDays([{ worker_id: worker.id, date, ot_hours: Number(hours) || 0, ...(sunday ? {} : { leave, mc }), note }]), 'Saved.')}
    >
      <Field label="Overtime hours" htmlFor="day-hours" hint={sunday ? 'Paid at this worker’s Sunday rate.' : 'On top of the 3 hours a day already in their pay.'}>
        <Input id="day-hours" type="number" min="0" max="24" step="0.5" autoFocus value={hours} onChange={e => setHours(e.target.value)} placeholder="0" className="w-32" />
      </Field>
      {!sunday && (
        <div className="flex flex-col gap-3">
          <Choice label="Leave" value={leave} onChange={choose(setLeave, mc, setMc)} />
          <Choice label="MC" value={mc} onChange={choose(setMc, leave, setLeave)} />
        </div>
      )}
      <Field label="Note" htmlFor="day-note">
        <Input id="day-note" value={note} onChange={e => setNote(e.target.value)} placeholder="Optional, e.g. Emergency repair" />
      </Field>
    </FormDialog>
  )
}

export function OvertimeDialog({ date: initialDate, dates, workers, dayOf, save, saving, onClose }: Common & { date: string; dates: string[]; workers: Worker[]; dayOf: DayLookup }) {
  const [date, setDate] = useState(initialDate)
  const [note, setNote] = useState('')
  // Only what's been typed; the rest shows what's already saved for that date.
  const [typed, setTyped] = useState<Record<string, string>>({})
  const saved = (id: string) => (date && dayOf(id, date).ot ? plain(dayOf(id, date).ot) : '')

  const changes: DayChange[] = workers
    .filter(w => typed[w.id] !== undefined && typed[w.id] !== saved(w.id))
    .map(w => ({ worker_id: w.id, date, ot_hours: Number(typed[w.id]) || 0, ...(note ? { note } : {}) }))

  return (
    <FormDialog
      title="Add overtime"
      description="One day, the whole team. Leave a worker blank if they had none."
      submit={changes.length ? `Save for ${count(changes.length, 'worker')}` : 'Save'}
      saving={saving}
      disabled={!changes.length || !date}
      onClose={onClose}
      onSubmit={() => save(() => saveDays(changes), `Overtime saved for ${count(changes.length, 'worker')}.`)}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" required htmlFor="ot-date" hint={!date ? undefined : isSunday(date) ? 'Sunday: each worker’s Sunday rate applies.' : 'Weekday rate (1.5×).'}>
          <Input id="ot-date" type="date" required min={dates[0]} max={dates.at(-1)} value={date} onChange={e => { setDate(e.target.value); setTyped({}) }} />
        </Field>
        <Field label="Note" htmlFor="ot-note">
          <Input id="ot-note" value={note} onChange={e => setNote(e.target.value)} placeholder="Optional" />
        </Field>
      </div>
      {workers.length === 0 && <p className="text-[13px] text-ink-muted">Everyone’s pay is already approved for this month.</p>}
      <ul className="divide-y divide-line/70">
        {workers.map(w => (
          <li key={w.id} className="flex items-center justify-between gap-3 py-2">
            <label htmlFor={`ot-${w.id}`} className="text-sm text-ink">{w.name}</label>
            <Input id={`ot-${w.id}`} type="number" min="0" max="24" step="0.5" placeholder="Hours" value={typed[w.id] ?? saved(w.id)} onChange={e => setTyped(t => ({ ...t, [w.id]: e.target.value }))} className="h-9 w-28 text-right" />
          </li>
        ))}
      </ul>
    </FormDialog>
  )
}

export function TimeOffDialog({ kind, from: initialFrom, workers, save, saving, onClose }: Common & { kind: TimeOffKind; from: string; workers: Worker[] }) {
  const [from, setFrom] = useState(initialFrom)
  const [to, setTo] = useState(initialFrom)
  const [half, setHalf] = useState(false)
  const [note, setNote] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())

  const days = workingDates(from, to)
  const isHalf = half && days.length === 1
  const total = isHalf ? 0.5 : days.length
  const label = TIME_OFF_LABEL[kind]
  const toggle = (id: string) => setPicked(was => { const next = new Set(was); if (!next.delete(id)) next.add(id); return next })

  return (
    <FormDialog
      title={`Add ${label === 'MC' ? 'MC' : 'leave'} days`}
      description={kind === 'leave' ? 'Each day takes off one day of basic pay (1/26) and the 3 daily overtime hours.' : 'Each day takes off the 3 daily overtime hours. Basic pay stays the same.'}
      submit={picked.size && total ? `Add ${formatDays(total)}` : 'Add'}
      saving={saving}
      disabled={!picked.size || !total}
      onClose={onClose}
      onSubmit={() => save(
        () => saveDays([...picked].flatMap(worker_id => days.map(date => ({ worker_id, date, [kind]: isHalf ? 0.5 : 1, ...(note ? { note } : {}) })))),
        `${label} added for ${count(picked.size, 'worker')}.`
      )}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field label="First day" required htmlFor="off-from">
          <Input id="off-from" type="date" required value={from} onChange={e => { setFrom(e.target.value); if (!to || e.target.value > to) setTo(e.target.value) }} />
        </Field>
        <Field label="Last day" required htmlFor="off-to">
          <Input id="off-to" type="date" required min={from} value={to} onChange={e => setTo(e.target.value)} />
        </Field>
      </div>
      <div className="-mt-2 flex min-h-6 items-center justify-between text-[13px] text-ink-soft">
        <span>{total ? <><strong className="font-semibold text-ink">{formatDays(total)}</strong>{days.length > 1 && ', Sundays not counted'}</> : from && to ? 'That’s a Sunday, already a day off.' : 'Pick the dates.'}</span>
        {days.length === 1 && (
          <label className="flex items-center gap-2"><input type="checkbox" checked={half} onChange={e => setHalf(e.target.checked)} className="size-4 accent-brand" />Half day only</label>
        )}
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">Who?</legend>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {workers.map(w => (
            <label key={w.id} className={cn('flex cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2 text-[13px] text-ink', picked.has(w.id) ? 'border-brand bg-brand-soft' : 'border-line hover:bg-canvas')}>
              <input type="checkbox" checked={picked.has(w.id)} onChange={() => toggle(w.id)} className="size-4 shrink-0 accent-brand" />
              {w.name}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Note" htmlFor="off-note">
        <Input id="off-note" value={note} onChange={e => setNote(e.target.value)} placeholder={kind === 'leave' ? 'Optional, e.g. Home leave' : 'Optional, e.g. Clinic name'} />
      </Field>
    </FormDialog>
  )
}
