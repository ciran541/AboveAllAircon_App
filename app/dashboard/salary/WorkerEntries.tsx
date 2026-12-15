'use client'

/**
 * Dated entries per worker for the month, shared by Overtime (hours) and
 * Bonuses (dollars). The two tabs were near-identical copies; they now only
 * differ in the words and the way a value is written.
 */

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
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

export interface EntriesCopy {
  title: string
  addLabel: string
  addButtonId: string
  modalTitle: string
  modalDescription: string
  valueLabel: string
  valuePlaceholder: string
  notesPlaceholder: string
  /** Asked for when the form is submitted with nothing filled in. */
  nothingEntered: string
  deleteTitle: string
}

export default function WorkerEntries({
  workers,
  entries,
  month,
  year,
  copy,
  step,
  format,
  markSundays = false,
  dateHint,
  onAdd,
  onDelete,
}: {
  workers: EntryWorker[]
  entries: WorkerEntry[]
  month: number
  year: number
  copy: EntriesCopy
  step: string
  format: (n: number) => string
  markSundays?: boolean
  dateHint?: (iso: string, sunday: boolean) => string
  onAdd: (entries: NewEntry[]) => Promise<any>
  onDelete: (id: string) => Promise<any>
}) {
  const toast = useToast()
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState<{ entry_date: string; notes: string; values: Record<string, string> }>({ entry_date: '', notes: '', values: {} })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<WorkerEntry | null>(null)
  const [deleting, setDeleting] = useState(false)

  const sortedWorkers = useMemo(() => [...workers].sort(byName), [workers])
  const groups = useMemo(
    () =>
      sortedWorkers.map(worker => {
        const own = entries.filter(e => e.worker_id === worker.id)
        return { worker, entries: own, total: own.reduce((sum, e) => sum + e.value, 0) }
      }),
    [sortedWorkers, entries]
  )
  const grandTotal = useMemo(() => entries.reduce((sum, e) => sum + e.value, 0), [entries])

  function openAdd() {
    setForm({ entry_date: '', notes: '', values: {} })
    setError(null)
    setShowModal(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.entry_date) { setError('Please pick a date.'); return }

    const toAdd: NewEntry[] = []
    for (const [worker_id, raw] of Object.entries(form.values)) {
      const value = parseFloat(raw)
      if (!isNaN(value) && value > 0) toAdd.push({ worker_id, entry_date: form.entry_date, value, notes: form.notes })
    }
    if (toAdd.length === 0) { setError(copy.nothingEntered); return }

    setLoading(true)
    const result = await onAdd(toAdd)
    setLoading(false)
    if (result?.error) { setError(result.error); return }
    setShowModal(false)
    toast.success(`Added for ${toAdd.length} ${toAdd.length === 1 ? 'worker' : 'workers'}.`)
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    const result = await onDelete(toDelete.id)
    setDeleting(false)
    setToDelete(null)
    if (result?.error) toast.error(`Couldn't delete it: ${result.error}`)
  }

  const formatDay = (iso: string) => asDate(iso).toLocaleDateString('en-SG', { weekday: 'short', day: 'numeric', month: 'short' })

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink">{copy.title}</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">{MONTH_NAMES[month]} {year} · {format(grandTotal)} in total</p>
        </div>
        {workers.length > 0 && <Button id={copy.addButtonId} variant="primary" onClick={openAdd}>{copy.addLabel}</Button>}
      </div>

      {workers.length === 0 ? (
        <Card><EmptyState title="No workers yet">Add your team in the Workers tab first.</EmptyState></Card>
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map(({ worker, entries: own, total }) => (
            <Card key={worker.id} className="overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-3">
                <span className="flex items-center gap-2.5 text-sm font-medium text-ink">
                  <Avatar name={worker.name} size="sm" />
                  {worker.name}
                </span>
                {total > 0
                  ? <span className="text-sm font-semibold text-ink tabular-nums">{format(total)}</span>
                  : <span className="text-[13px] text-ink-muted">Nothing this month</span>}
              </div>
              {own.length > 0 && (
                <ul className="divide-y divide-line/70 border-t border-line">
                  {own.map(entry => (
                    <li key={entry.id} className="group flex items-center gap-4 px-5 py-2">
                      <span className="flex w-48 shrink-0 items-center gap-2 text-[13px] text-ink-soft">
                        {formatDay(entry.entry_date)}
                        {markSundays && isSunday(entry.entry_date) && <Badge tone="warn">Sunday rate</Badge>}
                      </span>
                      <span className="w-24 shrink-0 text-[13px] font-medium text-ink tabular-nums">{format(entry.value)}</span>
                      <span className="min-w-0 flex-1 truncate text-[13px] text-ink-muted" title={entry.notes || undefined}>{entry.notes}</span>
                      <button
                        type="button"
                        onClick={() => setToDelete(entry)}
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

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={copy.modalTitle}
        description={copy.modalDescription}
        footer={
          <>
            <Button onClick={() => setShowModal(false)} disabled={loading}>Cancel</Button>
            <Button type="submit" form={`${copy.addButtonId}-form`} variant="primary" loading={loading}>Add</Button>
          </>
        }
      >
        <form id={`${copy.addButtonId}-form`} onSubmit={handleSubmit} className="flex flex-col gap-4">
          {error && <div role="alert" className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-[13px] text-bad">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Date"
              required
              htmlFor={`${copy.addButtonId}-date`}
              hint={form.entry_date ? dateHint?.(form.entry_date, isSunday(form.entry_date)) : undefined}
            >
              <Input id={`${copy.addButtonId}-date`} type="date" required autoFocus value={form.entry_date} onChange={e => setForm(f => ({ ...f, entry_date: e.target.value }))} />
            </Field>
            <Field label="Notes" htmlFor={`${copy.addButtonId}-notes`}>
              <Input id={`${copy.addButtonId}-notes`} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder={copy.notesPlaceholder} />
            </Field>
          </div>
          <div>
            <p className="mb-1 text-[13px] font-medium text-ink-soft">{copy.valueLabel}</p>
            <ul className="divide-y divide-line/70">
              {sortedWorkers.map(w => (
                <li key={w.id} className="flex items-center justify-between gap-3 py-2">
                  <label htmlFor={`${copy.addButtonId}-${w.id}`} className="text-sm text-ink">{w.name}</label>
                  <Input
                    id={`${copy.addButtonId}-${w.id}`}
                    type="number"
                    step={step}
                    min="0"
                    value={form.values[w.id] || ''}
                    onChange={e => setForm(f => ({ ...f, values: { ...f.values, [w.id]: e.target.value } }))}
                    placeholder={copy.valuePlaceholder}
                    className="h-9 w-28 text-right"
                  />
                </li>
              ))}
            </ul>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        size="sm"
        tone="danger"
        title={copy.deleteTitle}
        description={toDelete ? `${format(toDelete.value)} on ${formatDay(toDelete.entry_date)}.` : undefined}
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
