'use client'

/**
 * The supervisor's screen: every worker against every day of the month. Click
 * a day to log overtime, leave or MC; click a date to do the whole team.
 */

import { useMemo, useState } from 'react'
import type { PayrollMonth, Worker } from '@/app/services/salaryService'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { cn } from '@/components/ui/cn'
import { progressOf } from '@/lib/payslip'
import { TIME_OFF_LABEL, formatDay, formatDays, isSunday, monthDates, type TimeOffKind } from '@/lib/timeOff'
import { DayDialog, OvertimeDialog, TimeOffDialog } from './TimeDialogs'
import YearView from './YearView'
import { count, plain } from './shared'
import { useSave } from './useSave'

export interface Day { ot: number; leave: number; mc: number; note: string }
export const EMPTY_DAY: Day = { ot: 0, leave: 0, mc: 0, note: '' }
export type DayLookup = (workerId: string, date: string) => Day

type Dialog = { type: 'day'; worker: Worker; date: string } | { type: 'overtime'; date: string } | { type: TimeOffKind } | null

const describe = (d: Day) =>
  [d.ot && `${plain(d.ot)} hours overtime`, d.leave && `${formatDays(d.leave)} leave`, d.mc && `${formatDays(d.mc)} MC`].filter(Boolean).join(', ') || 'nothing logged'

export default function TimeTab({ data, today, reload, goTo }: {
  data: PayrollMonth
  today: string
  reload: () => Promise<void>
  goTo: (month: number, year: number) => void
}) {
  const [view, setView] = useState<'month' | 'year'>('month')
  const [dialog, setDialog] = useState<Dialog>(null)
  const { save, saving } = useSave(reload)
  const { month, year } = data

  const dates = useMemo(() => monthDates(month, year), [month, year])

  const { dayOf, totals } = useMemo(() => {
    const days = new Map<string, Day>()
    const sums = new Map<string, Day>()
    const add = (workerId: string, date: string, part: Partial<Day>) => {
      for (const [map, key] of [[days, `${workerId} ${date}`], [sums, workerId]] as const) {
        const was = map.get(key) ?? EMPTY_DAY
        map.set(key, { ot: was.ot + (part.ot ?? 0), leave: was.leave + (part.leave ?? 0), mc: was.mc + (part.mc ?? 0), note: was.note || part.note || '' })
      }
    }
    for (const e of data.ot) add(e.worker_id, e.entry_date, { ot: Number(e.hours), note: e.notes })
    for (const e of data.timeOff) add(e.worker_id, e.entry_date, { [e.kind]: Number(e.days), note: e.notes })
    const lookup: DayLookup = (workerId, date) => days.get(`${workerId} ${date}`) ?? EMPTY_DAY
    return { dayOf: lookup, totals: (workerId: string) => sums.get(workerId) ?? EMPTY_DAY }
  }, [data.ot, data.timeOff])

  // Everyone on this month's payroll; approved ones can't be changed here.
  const { workers, locked } = useMemo(() => {
    const byId = new Map(data.workers.map(w => [w.id, w]))
    return {
      workers: data.payslips.map(p => byId.get(p.worker_id ?? '')).filter((w): w is Worker => !!w),
      locked: new Set(data.payslips.filter(p => progressOf(p).approved).map(p => p.worker_id)),
    }
  }, [data.workers, data.payslips])
  const open = workers.filter(w => !locked.has(w.id))

  const all = workers.reduce((sum, w) => { const t = totals(w.id); return { ot: sum.ot + t.ot, leave: sum.leave + t.leave, mc: sum.mc + t.mc } }, { ot: 0, leave: 0, mc: 0 })
  const awayToday = workers.flatMap(w => { const d = dayOf(w.id, today); return d.leave || d.mc ? [`${w.name} (${d.leave ? 'leave' : 'MC'})`] : [] })

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <div className="inline-flex rounded-[10px] border border-line bg-surface p-0.5" role="group" aria-label="View">
            {(['month', 'year'] as const).map(v => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn('rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors', view === v ? 'bg-ink text-white' : 'text-ink-soft hover:text-ink')}>
                {v === 'month' ? 'Month' : `Leave in ${year}`}
              </button>
            ))}
          </div>
          {view === 'month' && (
            <p className="text-[13px] text-ink-soft tabular-nums">
              {plain(all.ot)} overtime hours · {formatDays(all.leave)} leave · {formatDays(all.mc)} MC
            </p>
          )}
        </div>
        {open.length > 0 && view === 'month' && (
          <div className="flex flex-wrap gap-2" data-tour="time-buttons">
            <Button onClick={() => setDialog({ type: 'leave' })}>Add leave days</Button>
            <Button onClick={() => setDialog({ type: 'mc' })}>Add MC days</Button>
            <Button variant="primary" onClick={() => setDialog({ type: 'overtime', date: dates.includes(today) ? today : '' })}>Add overtime</Button>
          </div>
        )}
      </div>

      {view === 'year' ? (
        <YearView year={year} workers={data.workers} goTo={m => { setView('month'); if (m !== month) goTo(m, year) }} />
      ) : workers.length === 0 ? (
        <Card><EmptyState title="Nobody on the payroll this month">Add your team in the Workers tab, or pick another month.</EmptyState></Card>
      ) : (
        <>
          {awayToday.length > 0 && <p className="mb-3 rounded-xl bg-brand-soft px-4 py-2.5 text-[13px] text-ink-soft"><strong className="font-semibold text-ink">Away today:</strong> {awayToday.join(', ')}</p>}
          <Card className="overflow-x-auto" data-tour="time-grid">
            <table className="w-full border-separate border-spacing-0 text-center">
              <thead>
                <tr className="text-xs text-ink-muted">
                  <th className="sticky left-0 z-10 min-w-40 border-b border-line bg-surface px-3 py-2 text-left font-medium">Worker</th>
                  {dates.map(date => (
                    <th key={date} className={cn('border-b border-line p-0 font-medium', isSunday(date) && 'bg-surface-muted')}>
                      <button
                        type="button"
                        onClick={() => setDialog({ type: 'overtime', date })}
                        title={`Add overtime for the team on ${formatDay(date)}`}
                        className={cn('w-full py-2 leading-tight hover:text-brand', date === today && 'font-semibold text-brand')}
                      >
                        <span className="block text-[10px]">{formatDay(date).slice(0, 1)}</span>
                        <span className={cn('mx-auto grid size-5.5 place-items-center rounded-full text-[12px] tabular-nums', date === today && 'bg-brand text-white')}>{Number(date.slice(8))}</span>
                      </button>
                    </th>
                  ))}
                  <th className="border-b border-l border-line px-1.5 font-medium" title="Overtime hours">OT</th>
                  <th className="border-b border-line px-1.5 font-medium">Leave</th>
                  <th className="border-b border-line px-1.5 pr-3 font-medium">MC</th>
                </tr>
              </thead>
              <tbody>
                {workers.map(w => {
                  const t = totals(w.id)
                  const isLocked = locked.has(w.id)
                  return (
                    <tr key={w.id} className="group">
                      <th scope="row" className="sticky left-0 z-10 border-b border-line/70 bg-surface px-3 py-2 text-left group-hover:bg-canvas">
                        <span className="flex items-center gap-2 text-[13px] leading-tight font-medium text-ink">
                          <Avatar name={w.name} size="sm" />
                          <span>{w.name}{isLocked && <span className="block text-[11px] font-normal text-good">Approved</span>}</span>
                        </span>
                      </th>
                      {dates.map(date => {
                        const d = dayOf(w.id, date)
                        const label = `${w.name}, ${formatDay(date)}: ${describe(d)}`
                        return (
                          <td key={date} className={cn('h-11 border-b border-line/70 p-px', isSunday(date) && 'bg-surface-muted')}>
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => setDialog({ type: 'day', worker: w, date })}
                              aria-label={label}
                              title={isLocked ? `${label}. Approved: reopen it in Payroll to change.` : d.note ? `${label}. ${d.note}` : label}
                              className="flex size-full min-w-5.5 flex-col items-stretch justify-center gap-0.5 rounded-md hover:ring-2 hover:ring-brand/40 disabled:cursor-not-allowed disabled:hover:ring-0"
                            >
                              {d.ot > 0 && <span className={cn('rounded px-0.5 text-[11px] font-semibold tabular-nums', isSunday(date) ? 'bg-warn/15 text-warn' : 'bg-good-soft text-good')}>{plain(d.ot)}</span>}
                              {(['leave', 'mc'] as const).map(kind => d[kind] > 0 && (
                                <span key={kind} className={cn('rounded px-0.5 text-[10px] font-semibold', kind === 'leave' ? 'bg-brand-soft text-brand' : 'bg-bad-soft text-bad')}>
                                  {d[kind] < 1 && '½'}{kind === 'leave' ? 'L' : 'MC'}
                                </span>
                              ))}
                            </button>
                          </td>
                        )
                      })}
                      {([[t.ot, 'text-ink'], [t.leave, 'text-brand'], [t.mc, 'text-bad']] as const).map(([value, tone], i) => (
                        <td key={i} className={cn('border-b border-line/70 px-1.5 text-[13px] tabular-nums', i === 0 && 'border-l border-l-line', value ? cn('font-semibold', tone) : 'text-ink-muted')}>{value ? plain(value) : '–'}</td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Card>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-muted">
            <span><Key className="bg-good-soft text-good">3</Key> Overtime hours</span>
            <span><Key className="bg-warn/15 text-warn">8</Key> Sunday overtime</span>
            <span><Key className="bg-brand-soft text-brand">L</Key> {TIME_OFF_LABEL.leave}: less basic pay and daily OT</span>
            <span><Key className="bg-bad-soft text-bad">MC</Key> {TIME_OFF_LABEL.mc}: less daily OT only</span>
            {locked.size > 0 && <span>{count(locked.size, 'worker')} approved, so can’t be changed here</span>}
          </div>
        </>
      )}

      {dialog?.type === 'day' && <DayDialog worker={dialog.worker} date={dialog.date} day={dayOf(dialog.worker.id, dialog.date)} save={save} saving={saving} onClose={() => setDialog(null)} />}
      {dialog?.type === 'overtime' && <OvertimeDialog date={dialog.date} dates={dates} workers={open} dayOf={dayOf} save={save} saving={saving} onClose={() => setDialog(null)} />}
      {(dialog?.type === 'leave' || dialog?.type === 'mc') && <TimeOffDialog kind={dialog.type} from={dates.includes(today) ? today : dates[0]} workers={open} save={save} saving={saving} onClose={() => setDialog(null)} />}
    </>
  )
}

function Key({ className, children }: { className: string; children: string }) {
  return <span className={cn('mr-1 inline-block min-w-5 rounded px-1 text-center text-[11px] font-semibold', className)}>{children}</span>
}
