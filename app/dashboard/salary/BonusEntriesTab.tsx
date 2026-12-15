'use client'

import { memo, useMemo } from 'react'
import WorkerEntries, { type EntriesCopy, type EntryWorker, type NewEntry } from './WorkerEntries'

interface BonusEntry { id: string; worker_id: string; entry_date: string; amount: number; notes: string; created_by: string }

const COPY: EntriesCopy = {
  title: 'Bonuses',
  addLabel: 'Add bonus',
  addButtonId: 'add-bonus-btn',
  modalTitle: 'Add bonuses',
  modalDescription: 'One day, as many workers as you need. Leave a worker blank to skip them.',
  valueLabel: 'Amount (SGD)',
  valuePlaceholder: '$',
  notesPlaceholder: 'e.g. Performance bonus',
  nothingEntered: 'Enter an amount for at least one worker.',
  deleteTitle: 'Delete this bonus?',
}

const formatCurrency = (n: number) =>
  new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD', minimumFractionDigits: 2 }).format(n)

const BonusEntriesTab = memo(function BonusEntriesTab({ workers, entries, month, year, onAddBulkEntries, onDeleteEntry }: {
  workers: EntryWorker[]
  entries: BonusEntry[]
  month: number
  year: number
  onAddBulkEntries: (entries: Array<{ worker_id: string; entry_date: string; amount: number; notes?: string }>) => Promise<any>
  onDeleteEntry: (id: string) => Promise<any>
}) {
  const rows = useMemo(() => entries.map(e => ({ ...e, value: Number(e.amount) })), [entries])
  return (
    <WorkerEntries
      workers={workers}
      entries={rows}
      month={month}
      year={year}
      copy={COPY}
      step="0.01"
      format={formatCurrency}
      onAdd={(list: NewEntry[]) => onAddBulkEntries(list.map(({ value, ...rest }) => ({ ...rest, amount: value })))}
      onDelete={onDeleteEntry}
    />
  )
})

export default BonusEntriesTab
