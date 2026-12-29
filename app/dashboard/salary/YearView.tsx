'use client'

/** Who took how much leave and MC, month by month, for a whole year. */

import { useEffect, useState } from 'react'
import { getTimeOffYear } from '@/app/actions/salaryActions'
import type { TimeOffEntry, Worker } from '@/app/services/salaryService'
import { Avatar } from '@/components/ui/Avatar'
import { Spinner } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { cn } from '@/components/ui/cn'
import { formatDays } from '@/lib/timeOff'
import { MONTHS, plain } from './shared'

type Entry = Pick<TimeOffEntry, 'worker_id' | 'kind' | 'entry_date' | 'days'>

export default function YearView({ year, workers, goTo }: { year: number; workers: Worker[]; goTo: (month: number) => void }) {
  const [loaded, setLoaded] = useState<{ year: number; entries: Entry[] } | { error: string } | null>(null)

  useEffect(() => {
    let current = true
    getTimeOffYear(year)
      .then(r => { if (current) setLoaded('error' in r ? r : { year, entries: r.entries }) })
      .catch(() => { if (current) setLoaded({ error: 'Couldn’t reach the server. Check your connection and try again.' }) })
    return () => { current = false }
  }, [year])

  if (!loaded) return <Card className="grid place-items-center py-20" role="status"><Spinner className="size-6 text-brand" /><span className="sr-only">Loading leave</span></Card>
  if ('error' in loaded) return <Card><EmptyState title="Couldn’t load the year">{loaded.error}</EmptyState></Card>

  const sum = (workerId: string, kind: Entry['kind'], month?: number) =>
    loaded.entries.reduce((t, e) => (e.worker_id === workerId && e.kind === kind && (!month || Number(e.entry_date.slice(5, 7)) === month) ? t + Number(e.days) : t), 0)
  const shown = workers.filter(w => w.is_active || loaded.entries.some(e => e.worker_id === w.id))

  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[900px] border-collapse text-center">
        <thead className="bg-canvas/70 text-xs text-ink-muted">
          <tr>
            <th className="px-5 py-2.5 text-left font-medium">Worker</th>
            {MONTHS.map((m, i) => (
              <th key={m} className="font-medium"><button type="button" onClick={() => goTo(i + 1)} title={`Open ${m}`} className="w-full py-2.5 hover:text-brand">{m.slice(0, 3)}</button></th>
            ))}
            <th className="border-l border-line px-3 font-medium">Leave</th>
            <th className="px-3 pr-5 font-medium">MC</th>
          </tr>
        </thead>
        <tbody>
          {shown.map(w => {
            const leave = sum(w.id, 'leave')
            const mc = sum(w.id, 'mc')
            return (
              <tr key={w.id} className="border-t border-line/70 hover:bg-canvas/60">
                <th scope="row" className="px-5 py-2.5 text-left">
                  <span className="flex items-center gap-2.5 text-[13px] font-medium text-ink"><Avatar name={w.name} size="sm" />{w.name}</span>
                </th>
                {MONTHS.map((m, i) => {
                  const l = sum(w.id, 'leave', i + 1)
                  const s = sum(w.id, 'mc', i + 1)
                  return (
                    <td key={m} className="px-1 text-xs font-semibold tabular-nums">
                      {l > 0 && <span title={`${formatDays(l)} leave`} className="mx-0.5 inline-block min-w-6 rounded bg-brand-soft px-1 py-0.5 text-brand">{plain(l)}</span>}
                      {s > 0 && <span title={`${formatDays(s)} MC`} className="mx-0.5 inline-block min-w-6 rounded bg-bad-soft px-1 py-0.5 text-bad">{plain(s)}</span>}
                      {!l && !s && <span className="font-normal text-line-strong">·</span>}
                    </td>
                  )
                })}
                <td className={cn('border-l border-line px-3 text-sm tabular-nums', leave ? 'font-semibold text-brand' : 'text-ink-muted')}>{leave ? plain(leave) : '–'}</td>
                <td className={cn('px-3 pr-5 text-sm tabular-nums', mc ? 'font-semibold text-bad' : 'text-ink-muted')}>{mc ? plain(mc) : '–'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="border-t border-line px-5 py-2.5 text-xs text-ink-muted">Days taken. Blue is leave, red is MC. Click a month to open it.</p>
    </Card>
  )
}
