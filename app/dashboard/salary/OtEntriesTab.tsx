'use client'

import { memo, useMemo } from 'react'
import { formatDays, type TimeOffKind } from '@/lib/timeOff'
import WorkerEntries, { type EntriesCopy, type EntryKind, type EntryWorker, type NewEntry } from './WorkerEntries'

interface OtEntry { id: string; worker_id: string; entry_date: string; hours: number; notes: string; created_by: string }
interface TimeOffEntry { id: string; worker_id: string; kind: TimeOffKind; entry_date: string; days: number; notes: string; created_by: string }

const OT_COPY: EntriesCopy = {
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

const LEAVE_COPY: EntriesCopy = {
  addLabel: 'Add leave days',
  addButtonId: 'add-leave-btn',
  modalTitle: 'Add leave days',
  modalDescription: 'For each day of leave, the payslip takes off one day of basic pay (1/26) and 3 hours of the 3-hr OT.',
  dateLabel: 'First day of leave',
  valueLabel: 'Number of days (0.5 for a half day)',
  valuePlaceholder: 'Days',
  notesPlaceholder: 'e.g. Home leave',
  nothingEntered: 'Enter days for at least one worker.',
  deleteTitle: 'Delete this leave?',
}

const MC_COPY: EntriesCopy = {
  addLabel: 'Add MC days',
  addButtonId: 'add-mc-btn',
  modalTitle: 'Add MC days',
  modalDescription: 'For each day of MC, the payslip takes off 3 hours of the 3-hr OT. Basic pay stays the same.',
  dateLabel: 'First day of MC',
  valueLabel: 'Number of days (0.5 for a half day)',
  valuePlaceholder: 'Days',
  notesPlaceholder: 'e.g. Fever, clinic MC',
  nothingEntered: 'Enter days for at least one worker.',
  deleteTitle: 'Delete this MC?',
}

const formatHours = (n: number) => `${n.toFixed(1)} hrs`

const OtEntriesTab = memo(function OtEntriesTab({ workers, entries, timeOff, month, year, onAddBulkEntries, onDeleteEntry, onAddTimeOff, onDeleteTimeOff }: {
  workers: EntryWorker[]
  entries: OtEntry[]
  timeOff: TimeOffEntry[]
  month: number
  year: number
  onAddBulkEntries: (entries: Array<{ worker_id: string; entry_date: string; hours: number; notes?: string }>) => Promise<any>
  onDeleteEntry: (id: string) => Promise<any>
  onAddTimeOff: (kind: TimeOffKind, entries: Array<{ worker_id: string; entry_date: string; days: number; notes?: string }>) => Promise<any>
  onDeleteTimeOff: (id: string) => Promise<any>
}) {
  const kinds = useMemo<EntryKind[]>(() => {
    const timeOffKind = (kind: TimeOffKind, copy: EntriesCopy, badge: EntryKind['badge']): EntryKind => ({
      copy,
      badge,
      entries: timeOff.filter(e => e.kind === kind).map(e => ({ ...e, value: Number(e.days) })),
      step: '0.5',
      format: formatDays,
      dateHint: (_, sunday) => (sunday ? 'Sunday is already a day off, so days count from Monday.' : 'Sundays are skipped.'),
      onAdd: (list: NewEntry[]) => onAddTimeOff(kind, list.map(({ value, ...rest }) => ({ ...rest, days: value }))),
      onDelete: onDeleteTimeOff,
    })
    return [
      timeOffKind('leave', LEAVE_COPY, { label: 'leave', tone: 'brand' }),
      timeOffKind('mc', MC_COPY, { label: 'MC', tone: 'bad' }),
      {
        copy: OT_COPY,
        entries: entries.map(e => ({ ...e, value: Number(e.hours) })),
        step: '0.5',
        format: formatHours,
        markSundays: true,
        dateHint: (_, sunday) => (sunday ? "Sunday: each worker's Sunday rate applies." : 'Weekday rate (1.5×).'),
        onAdd: (list: NewEntry[]) => onAddBulkEntries(list.map(({ value, ...rest }) => ({ ...rest, hours: value }))),
        onDelete: onDeleteEntry,
      },
    ]
  }, [entries, timeOff, onAddBulkEntries, onDeleteEntry, onAddTimeOff, onDeleteTimeOff])

  return <WorkerEntries title="Overtime, leave and MC" workers={workers} month={month} year={year} kinds={kinds} />
})

export default OtEntriesTab
