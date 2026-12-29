'use client'

/**
 * The Salary page, split by job rather than by kind of record:
 *   Payroll       the admin checks, approves and pays the month
 *   Time & leave  the supervisor logs overtime, leave and MC
 *   Workers       who's on the payroll and what they earn
 */

import { useCallback, useRef, useState } from 'react'
import { getPayrollMonth } from '@/app/actions/salaryActions'
import type { PayrollMonthResult } from '@/app/services/salaryService'
import { Button, Spinner } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Select } from '@/components/ui/Field'
import { cn } from '@/components/ui/cn'
import { monthKey } from '@/lib/payslip'
import PayrollTab from './PayrollTab'
import TimeTab from './TimeTab'
import WorkersTab from './WorkersTab'
import { MONTHS, monthName, rememberTab, type Tab } from './shared'

const TAB_LABEL: Record<Tab, string> = { payroll: 'Payroll', time: 'Time & leave', workers: 'Workers' }
const TAB_HINT: Record<Tab, string> = {
  payroll: 'Check, approve and pay the team',
  time: 'Log overtime, leave and MC',
  workers: 'Who’s on the payroll and what they earn',
}

export default function SalaryClient({ isAdmin, today, initialTab, initial, ...start }: {
  isAdmin: boolean
  today: string
  month: number
  year: number
  initialTab: Tab
  initial: PayrollMonthResult
}) {
  const [tab, setTab] = useState(initialTab)
  const [data, setData] = useState(initial)
  const [{ month, year }, setPeriod] = useState({ month: start.month, year: start.year })
  const [loading, setLoading] = useState(false)
  // Only the latest request may land: months can be clicked faster than they load.
  const latest = useRef(0)

  const load = useCallback(async (m: number, y: number) => {
    const request = ++latest.current
    const result = await getPayrollMonth(m, y).catch(() => ({ error: 'Couldn’t reach the server. Check your connection.' }))
    if (request !== latest.current) return
    setData(result)
    setLoading(false)
  }, [])

  const reload = useCallback(() => load(month, year), [load, month, year])

  function goTo(m: number, y: number) {
    setPeriod({ month: m, year: y })
    setLoading(true)
    window.history.replaceState(null, '', `?month=${monthKey(m, y)}`)
    void load(m, y)
  }
  const step = (by: number) => {
    const d = new Date(year, month - 1 + by, 1)
    goTo(d.getMonth() + 1, d.getFullYear())
  }
  function openTab(next: Tab) {
    setTab(next)
    rememberTab(next)
  }

  const [thisYear, thisMonth] = today.split('-').map(Number)
  const years = [...new Set([...Array.from({ length: 6 }, (_, i) => thisYear - 4 + i), year])].sort()
  const ready = !('error' in data) && data.month === month && data.year === year

  return (
    <div className="page-fade-in flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 flex-col gap-4 border-b border-line bg-surface px-7 pt-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink">Salary</h1>
            <p className="mt-0.5 text-[13px] text-ink-muted">{TAB_HINT[tab]}</p>
          </div>
          {tab !== 'workers' && (
            <div className="flex items-center gap-1.5" role="group" aria-label="Month">
              {(month !== thisMonth || year !== thisYear) && <Button size="sm" variant="ghost" onClick={() => goTo(thisMonth, thisYear)}>This month</Button>}
              <Button size="sm" variant="ghost" aria-label="Previous month" onClick={() => step(-1)} className="w-8 px-0">‹</Button>
              <Select aria-label="Month" value={month} onChange={e => goTo(Number(e.target.value), year)} className="h-8 w-auto">
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </Select>
              <Select aria-label="Year" value={year} onChange={e => goTo(month, Number(e.target.value))} className="h-8 w-auto">
                {years.map(y => <option key={y} value={y}>{y}</option>)}
              </Select>
              <Button size="sm" variant="ghost" aria-label="Next month" onClick={() => step(1)} className="w-8 px-0">›</Button>
            </div>
          )}
        </div>

        <nav className="-mb-px flex gap-1 overflow-x-auto" role="tablist">
          {(Object.keys(TAB_LABEL) as Tab[]).map(key => (
            <button
              key={key}
              type="button"
              role="tab"
              data-tour={`salary-${key}`}
              aria-selected={tab === key}
              onClick={() => openTab(key)}
              className={cn(
                'shrink-0 border-b-2 px-3 pb-3 text-sm font-medium whitespace-nowrap transition-colors',
                tab === key ? 'border-brand text-ink' : 'border-transparent text-ink-muted hover:text-ink'
              )}
            >
              {TAB_LABEL[key]}
            </button>
          ))}
        </nav>
      </header>

      <div className="relative flex-1 overflow-y-auto px-7 py-6">
        {loading && (
          <div className="absolute inset-0 z-30 flex justify-center bg-canvas/60 pt-40" role="status">
            <Spinner className="size-6 text-brand" />
            <span className="sr-only">Loading {monthName(month, year)}</span>
          </div>
        )}
        {'error' in data ? (
          <Card>
            <EmptyState
              title={data.needsDatabaseUpdate ? 'Salary needs a database update first' : 'Couldn’t load this month'}
              action={<Button variant="primary" onClick={() => { setLoading(true); void reload() }}>Try again</Button>}
            >
              {data.needsDatabaseUpdate
                ? 'Run 20261225000000_payroll_v2.sql in the Supabase SQL editor, then try again. Nothing has been lost.'
                : data.error}
            </EmptyState>
          </Card>
        ) : ready && tab === 'payroll' ? (
          <PayrollTab key={monthKey(month, year)} data={data} isAdmin={isAdmin} today={today} reload={reload} goTo={goTo} openTime={() => openTab('time')} />
        ) : ready && tab === 'time' ? (
          <TimeTab key={monthKey(month, year)} data={data} today={today} reload={reload} goTo={goTo} />
        ) : tab === 'workers' ? (
          <WorkersTab data={data} isAdmin={isAdmin} today={today} reload={reload} />
        ) : null}
      </div>
    </div>
  )
}
