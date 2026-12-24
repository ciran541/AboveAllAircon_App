'use client'

/**
 * Dated entries per worker for the month, shared by Overtime (hours, plus leave
 * and MC days) and Bonuses (dollars). Each kind of entry has its own button and
 * form; they only differ in the words and the way a value is written.
 */

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'

export interface EntryWorker { id: string; name: string }
export interface WorkerEntry { id: string; worker_id: string; entry_date: string; value: number; notes: string }
export type NewEntry = { worker_id: string; entry_date: string; value: number; notes?: string }

const MONTH_NAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Local midnight, so the weekday is the one on the calendar. */
const asDate = (iso: string) => new Date(iso + 'T00:00:00')
const isSunday = (iso: string) => asDate(iso).getDay() === 0
const byName = (a: EntryWorker, b: EntryWorker) => a.name.localeCompare(b.name)

/** "9.0 hrs · 2 days leave", main kind first, leaving out what there's none of. */
const describeTotals = (kinds: EntryKind[], mine: (e: WorkerEntry) => boolean) =>
  [...kinds.slice(-1), ...kinds.slice(0, -1)]
    .map(k => ({ k, total: k.entries.filter(mine).reduce((sum, e) => sum + e.value, 0) }))
    .filter(({ total }) => total > 0)
    .map(({ k, total }) => (k.badge ? `${k.format(total)} ${k.badge.label}` : k.format(total)))
    .join(' · ')

export interface EntriesCopy {
  addLabel: string
  addButtonId: string
  modalTitle: string
  modalDescription: string
  dateLabel?: string
  valueLabel: string
  valuePlaceholder: string
  notesPlaceholder: string
  /** Asked for when the form is submitted with nothing filled in. */
  nothingEntered: string
  deleteTitle: string
}

export interface EntryKind {
  copy: EntriesCopy
  entries: WorkerEntry[]
  step: string
  format: (n: number) => string
  /** Names the kind on each line, where a tab has more than one. */
  badge?: { label: string; tone: BadgeTone }
  markSundays?: boolean
  dateHint?: (iso: string, sunday: boolean) => string | undefined
  onAdd: (entries: NewEntry[]) => Promise<any>
  onDelete: (id: string) => Promise<any>
}

/** `kinds` are in button order; the last is the main one. */
export default function WorkerEntries({ title, workers, month, year, kinds }: {
  title: string
  workers: EntryWorker[]
  month: number
  year: number
  kinds: EntryKind[]
}) {
  const toast = useToast()
  const [adding, setAdding] = useState<EntryKind['copy'] | null>(null)
  const [form, setForm] = useState<{ entry_date: string; notes: string; values: Record<string, string> }>({ entry_date: '', notes: '', values: {} })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<{ kind: EntryKind; entry: WorkerEntry } | null>(null)
  const [deleting, setDeleting] = useState(false)

  const addKind = kinds.find(k => k.copy === adding)

  const sortedWorkers = useMemo(() => [...workers].sort(byName), [workers])
  const groups = useMemo(
    () =>
      sortedWorkers.map(worker => ({
        worker,
        lines: kinds
          .flatMap(kind => kind.entries.filter(e => e.worker_id === worker.id).map(entry => ({ kind, entry })))
          .sort((a, b) => a.entry.entry_date.localeCompare(b.entry.entry_date)),
        totals: describeTotals(kinds, e => e.worker_id === worker.id),
      })),
    [sortedWorkers, kinds]
  )
  const monthTotals = useMemo(() => describeTotals(kinds, () => true), [kinds])

  function openAdd(kind: EntryKind) {
    setForm({ entry_date: '', notes: '', values: {} })
    setError(null)
    setAdding(kind.copy)
  }

  /** What the change did to payslips that were already made. */
  function reportPayslips(result: any) {
    if (result?.payslipError) {
      toast.error('Saved, but the payslips weren’t updated. Open Payslips and click Recalculate.')
    }
    if (result?.signed?.length) {
      const names: string[] = result.signed
      toast.info(`Already signed, so not changed: ${names.join(', ')}.`, { duration: 10000 })
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!addKind) return
    setError(null)
    if (!form.entry_date) { setError('Please pick a date.'); return }

    const toAdd: NewEntry[] = []
    for (const [worker_id, raw] of Object.entries(form.values)) {
      const value = parseFloat(raw)
      if (!isNaN(value) && value > 0) toAdd.push({ worker_id, entry_date: form.entry_date, value, notes: form.notes })
    }
    if (toAdd.length === 0) { setError(addKind.copy.nothingEntered); return }

    setLoading(true)
    const result = await addKind.onAdd(toAdd)
    setLoading(false)
    if (result?.error) { setError(result.error); return }
    setAdding(null)
    // The date decides the month, whichever one is on screen.
    const [y, m] = form.entry_date.split('-').map(Number)
    const elsewhere = y !== year || m !== month ? ` in ${MONTH_NAMES[m]} ${y}` : ''
    const updated = result?.payslips?.length ? ' Payslips updated.' : ''
    toast.success(`Added for ${toAdd.length} ${toAdd.length === 1 ? 'worker' : 'workers'}${elsewhere}.${updated}`)
    reportPayslips(result)
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    const result = await toDelete.kind.onDelete(toDelete.entry.id)
    setDeleting(false)
    setToDelete(null)
    if (result?.error) toast.error(`Couldn't delete it: ${result.error}`)
    else reportPayslips(result)
  }

  const formatDay = (iso: string) => asDate(iso).toLocaleDateString('en-SG', { weekday: 'short', day: 'numeric', month: 'short' })

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">{MONTH_NAMES[month]} {year} · {monthTotals || 'nothing added yet'}</p>
        </div>
        {workers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {kinds.map((kind, i) => (
              <Button key={kind.copy.addButtonId} id={kind.copy.addButtonId} variant={i === kinds.length - 1 ? 'primary' : 'secondary'} onClick={() => openAdd(kind)}>
                {kind.copy.addLabel}
              </Button>
            ))}
          </div>
        )}
      </div>

      {workers.length === 0 ? (
        <Card><EmptyState title="No workers yet">Add your team in the Workers tab first.</EmptyState></Card>
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map(({ worker, lines, totals }) => (
            <Card key={worker.id} className="overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-3">
                <span className="flex items-center gap-2.5 text-sm font-medium text-ink">
                  <Avatar name={worker.name} size="sm" />
                  {worker.name}
                </span>
                {totals
                  ? <span className="text-sm font-semibold text-ink tabular-nums">{totals}</span>
                  : <span className="text-[13px] text-ink-muted">Nothing this month</span>}
              </div>
              {lines.length > 0 && (
                <ul className="divide-y divide-line/70 border-t border-line">
                  {lines.map(({ kind, entry }) => (
                    <li key={entry.id} className="group flex items-center gap-4 px-5 py-2">
                      <span className="flex w-48 shrink-0 items-center gap-2 text-[13px] text-ink-soft">
                        {formatDay(entry.entry_date)}
                        {kind.badge && <Badge tone={kind.badge.tone} className="capitalize">{kind.badge.label}</Badge>}
                        {kind.markSundays && isSunday(entry.entry_date) && <Badge tone="warn">Sunday rate</Badge>}
                      </span>
                      <span className="w-24 shrink-0 text-[13px] font-medium text-ink tabular-nums">{kind.format(entry.value)}</span>
                      <span className="min-w-0 flex-1 truncate text-[13px] text-ink-muted" title={entry.notes || undefined}>{entry.notes}</span>
                      <button
                        type="button"
                        onClick={() => setToDelete({ kind, entry })}
                        aria-label={`Delete ${worker.name}'s entry for ${formatDay(entry.entry_date)}`}
                        className="grid size-7 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-bad-soft hover:text-bad"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}

      {addKind && <Modal
        open
        onClose={() => setAdding(null)}
        title={addKind.copy.modalTitle}
        description={addKind.copy.modalDescription}
        footer={
          <>
            <Button onClick={() => setAdding(null)} disabled={loading}>Cancel</Button>
            <Button type="submit" form={`${addKind.copy.addButtonId}-form`} variant="primary" loading={loading}>Add</Button>
          </>
        }
      >
        <form id={`${addKind.copy.addButtonId}-form`} onSubmit={handleSubmit} className="flex flex-col gap-4">
          {error && <div role="alert" className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-[13px] text-bad">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={addKind.copy.dateLabel ?? 'Date'}
              required
              htmlFor={`${addKind.copy.addButtonId}-date`}
              hint={form.entry_date ? addKind.dateHint?.(form.entry_date, isSunday(form.entry_date)) : undefined}
            >
              <Input id={`${addKind.copy.addButtonId}-date`} type="date" required autoFocus value={form.entry_date} onChange={e => setForm(f => ({ ...f, entry_date: e.target.value }))} />
            </Field>
            <Field label="Notes" htmlFor={`${addKind.copy.addButtonId}-notes`}>
              <Input id={`${addKind.copy.addButtonId}-notes`} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder={addKind.copy.notesPlaceholder} />
            </Field>
          </div>
          <div>
            <p className="mb-1 text-[13px] font-medium text-ink-soft">{addKind.copy.valueLabel}</p>
            <ul className="divide-y divide-line/70">
              {sortedWorkers.map(w => (
                <li key={w.id} className="flex items-center justify-between gap-3 py-2">
                  <label htmlFor={`${addKind.copy.addButtonId}-${w.id}`} className="text-sm text-ink">{w.name}</label>
                  <Input
                    id={`${addKind.copy.addButtonId}-${w.id}`}
                    type="number"
                    step={addKind.step}
                    min="0"
                    value={form.values[w.id] || ''}
                    onChange={e => setForm(f => ({ ...f, values: { ...f.values, [w.id]: e.target.value } }))}
                    placeholder={addKind.copy.valuePlaceholder}
                    className="h-9 w-28 text-right"
                  />
                </li>
              ))}
            </ul>
          </div>
        </form>
      </Modal>}

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        size="sm"
        tone="danger"
        title={toDelete?.kind.copy.deleteTitle}
        description={toDelete ? `${toDelete.kind.format(toDelete.entry.value)} on ${formatDay(toDelete.entry.entry_date)}.` : undefined}
        footer={
          <>
            <Button onClick={() => setToDelete(null)} disabled={deleting}>Keep it</Button>
            <Button variant="danger" onClick={confirmDelete} loading={deleting}>Delete</Button>
          </>
        }
      />
    </>
  )
}
