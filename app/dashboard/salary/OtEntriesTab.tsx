'use client'

import { memo, useMemo } from 'react'
import WorkerEntries, { type EntriesCopy, type EntryWorker, type NewEntry } from './WorkerEntries'

interface OtEntry { id: string; worker_id: string; entry_date: string; hours: number; notes: string; created_by: string }

const COPY: EntriesCopy = {
  title: 'Overtime',
  addLabel: 'Add overtime',
  addButtonId: 'add-ot-btn',
  modalTitle: 'Add overtime',
  modalDescription: 'One day, as many workers as you need. Leave a worker blank to skip them.',
  valueLabel: 'Hours',
  valuePlaceholder: 'Hours',
  notesPlaceholder: 'e.g. Emergency repair',
  nothingEntered: 'Enter hours for at least one worker.',
  deleteTitle: 'Delete this overtime?',
}

const formatHours = (n: number) => `${n.toFixed(1)} hrs`

const OtEntriesTab = memo(function OtEntriesTab({ workers, entries, month, year, onAddBulkEntries, onDeleteEntry }: {
  workers: EntryWorker[]
  entries: OtEntry[]
  month: number
  year: number
  onAddBulkEntries: (entries: Array<{ worker_id: string; entry_date: string; hours: number; notes?: string }>) => Promise<any>
  onDeleteEntry: (id: string) => Promise<any>
}) {
  const rows = useMemo(() => entries.map(e => ({ ...e, value: Number(e.hours) })), [entries])
  return (
    <WorkerEntries
      workers={workers}
      entries={rows}
      month={month}
      year={year}
      copy={COPY}
      step="0.5"
      format={formatHours}
      markSundays
      dateHint={(_, sunday) => (sunday ? "Sunday: each worker's Sunday rate applies." : 'Weekday rate (1.5×).')}
      onAdd={(list: NewEntry[]) => onAddBulkEntries(list.map(({ value, ...rest }) => ({ ...rest, hours: value })))}
      onDelete={onDeleteEntry}
    />
  )
})

export default OtEntriesTab
