'use client'

import { useState, useCallback, type Dispatch, type SetStateAction } from 'react'
import WorkersTab from './WorkersTab'
import OtEntriesTab from './OtEntriesTab'
import BonusEntriesTab from './BonusEntriesTab'
import PayslipsTab from './PayslipsTab'
import * as salaryActions from '@/app/actions/salaryActions'
import { Button, Spinner } from '@/components/ui/Button'
import { Select } from '@/components/ui/Field'
import { cn } from '@/components/ui/cn'
import type { TimeOffKind } from '@/lib/timeOff'

interface SalaryClientProps {
  role: 'admin' | 'staff'
  userId: string
  initialWorkers: any[]
  initialPayslips: any[]
  initialOtEntries: any[]
  initialBonusEntries: any[]
  initialTimeOff: any[]
  initialMonth: number
  initialYear: number
}

const MONTH_NAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

type Tab = 'workers' | 'ot' | 'bonus' | 'payslips'

export default function SalaryClient({
  role, initialWorkers, initialPayslips, initialOtEntries, initialBonusEntries, initialTimeOff, initialMonth, initialYear,
}: SalaryClientProps) {
  const [activeTab, setActiveTab] = useState<Tab>(role === 'staff' ? 'ot' : 'workers')
  const [workers, setWorkers] = useState(initialWorkers)
  const [payslips, setPayslips] = useState(initialPayslips)
  const [otEntries, setOtEntries] = useState(initialOtEntries)
  const [bonusEntries, setBonusEntries] = useState(initialBonusEntries)
  const [timeOff, setTimeOff] = useState(initialTimeOff)
  const [month, setMonth] = useState(initialMonth)
  const [year, setYear] = useState(initialYear)
  const [isMonthLoading, setIsMonthLoading] = useState(false)

  // Refresh data when month/year changes
  async function changeMonthYear(m: number, y: number) {
    setMonth(m); setYear(y)
    setIsMonthLoading(true)
    const [payRes, otRes, bonusRes, timeOffRes] = await Promise.all([
      salaryActions.getPayslips(m, y),
      salaryActions.getOtEntries(m, y),
      salaryActions.getBonusEntries(m, y),
      salaryActions.getTimeOffEntries(m, y),
    ])
    setPayslips(!('error' in payRes) ? payRes.payslips ?? [] : [])
    setOtEntries(!('error' in otRes) ? otRes.entries ?? [] : [])
    setBonusEntries(!('error' in bonusRes) ? bonusRes.entries ?? [] : [])
    setTimeOff(!('error' in timeOffRes) ? timeOffRes.entries ?? [] : [])
    setIsMonthLoading(false)
  }

  // Worker actions
  const handleCreateWorker = useCallback(async (data: any) => {
    const result = await salaryActions.createWorker(data)
    if (result && !('error' in result) && result.worker) setWorkers(prev => [...prev, result.worker].sort((a, b) => a.name.localeCompare(b.name)))
    return result
  }, [])

  const handleUpdateWorker = useCallback(async (id: string, data: any) => {
    const result = await salaryActions.updateWorker(id, data)
    if (result && !('error' in result) && result.worker) setWorkers(prev => prev.map(w => w.id === id ? result.worker : w))
    return result
  }, [])

  const handleDeleteWorker = useCallback(async (id: string) => {
    const result = await salaryActions.deleteWorker(id)
    if (result && !('error' in result) && result.success) setWorkers(prev => prev.filter(w => w.id !== id))
    return result
  }, [])

  /**
   * After entries are added or removed: updates the list on screen, and swaps
   * in any unsigned payslips the server recalculated.
   */
  const applyChange = useCallback((result: any, setList: Dispatch<SetStateAction<any[]>>, removedId?: string) => {
    if (!result || result.error) return result
    if (removedId) setList(prev => prev.filter(e => e.id !== removedId))
    else {
      // Entries dated in another month are saved, but don't belong on this screen.
      const shown = (result.entries ?? []).filter((e: any) => e.entry_date.startsWith(`${year}-${String(month).padStart(2, '0')}`))
      setList(prev => [...prev, ...shown].sort((a, b) => a.entry_date.localeCompare(b.entry_date)))
    }
    const updated = new Map((result.payslips ?? []).map((p: any) => [p.id, p]))
    if (updated.size) setPayslips(prev => prev.map(p => updated.get(p.id) ?? p))
    return result
  }, [month, year])

  const handleAddBulkOtEntries = useCallback(async (entries: any[]) => applyChange(await salaryActions.addBulkOtEntries(entries), setOtEntries), [applyChange])
  const handleDeleteOtEntry = useCallback(async (id: string) => applyChange(await salaryActions.deleteOtEntry(id), setOtEntries, id), [applyChange])
  const handleAddBulkBonusEntries = useCallback(async (entries: any[]) => applyChange(await salaryActions.addBulkBonusEntries(entries), setBonusEntries), [applyChange])
  const handleDeleteBonusEntry = useCallback(async (id: string) => applyChange(await salaryActions.deleteBonusEntry(id), setBonusEntries, id), [applyChange])
  const handleAddTimeOff = useCallback(async (kind: TimeOffKind, entries: any[]) => applyChange(await salaryActions.addBulkTimeOffEntries(kind, entries), setTimeOff), [applyChange])
  const handleDeleteTimeOff = useCallback(async (id: string) => applyChange(await salaryActions.deleteTimeOffEntry(id), setTimeOff, id), [applyChange])

  // Payslip actions
  const handleCreatePayslips = useCallback(async (m: number, y: number, workingDaysByWorker?: Record<string, number>) => {
    const result = await salaryActions.createMonthlyPayslips(m, y, workingDaysByWorker)
    if (result && !('error' in result) && result.payslips) setPayslips(result.payslips)
    return result
  }, [])

  const handleSignPayslip = useCallback(async (id: string, signatureData?: string) => {
    const result = await salaryActions.signPayslip(id, signatureData)
    if (result && !('error' in result) && result.payslip) setPayslips(prev => prev.map((p: any) => p.id === id ? result.payslip : p))
    return result
  }, [])

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'workers', label: 'Workers', count: workers.filter((w: any) => w.is_active !== false).length },
    { key: 'ot', label: 'Overtime & leave', count: otEntries.length + timeOff.length },
    { key: 'bonus', label: 'Bonuses', count: bonusEntries.length },
    { key: 'payslips', label: 'Payslips', count: payslips.length },
  ]

  const step = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1)
    changeMonthYear(d.getMonth() + 1, d.getFullYear())
  }
  const thisYear = new Date().getFullYear()
  const years = Array.from({ length: 6 }, (_, i) => thisYear - 4 + i)

  return (
    <div className="page-fade-in flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 flex-col gap-4 border-b border-line bg-surface px-7 pt-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink">Salary</h1>
            <p className="mt-0.5 text-[13px] text-ink-muted">
              {MONTH_NAMES[month]} {year} · {payslips.length ? `${payslips.length} payslips` : 'payslips not made yet'}
            </p>
          </div>
          <div className="flex items-center gap-1.5" aria-label="Month">
            <Button size="sm" variant="ghost" aria-label="Previous month" onClick={() => step(-1)} className="w-8 px-0">‹</Button>
            <Select aria-label="Month" value={month} onChange={e => changeMonthYear(parseInt(e.target.value), year)} className="h-8 w-auto">
              {MONTH_NAMES.slice(1).map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
            </Select>
            <Select aria-label="Year" value={year} onChange={e => changeMonthYear(month, parseInt(e.target.value))} className="h-8 w-auto">
              {(years.includes(year) ? years : [...years, year].sort()).map(y => <option key={y} value={y}>{y}</option>)}
            </Select>
            <Button size="sm" variant="ghost" aria-label="Next month" onClick={() => step(1)} className="w-8 px-0">›</Button>
          </div>
        </div>

        <nav className="-mb-px flex gap-1 overflow-x-auto" role="tablist">
          {tabs.map(tab => (
            <button
              key={tab.key}
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'flex shrink-0 items-center gap-1.5 border-b-2 px-3 pb-3 text-sm font-medium whitespace-nowrap transition-colors',
                activeTab === tab.key ? 'border-brand text-ink' : 'border-transparent text-ink-muted hover:text-ink'
              )}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span className={cn('rounded-full px-1.5 text-xs tabular-nums', activeTab === tab.key ? 'bg-brand-soft text-brand' : 'bg-surface-muted text-ink-muted')}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      {/* All tabs stay mounted; inactive ones are hidden to avoid remount cost. */}
      <div className="relative flex-1 overflow-y-auto px-7 py-6">
        {isMonthLoading && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-surface/70 backdrop-blur-[2px]">
            <Spinner className="size-6 text-brand" />
            <span className="text-[13px] font-medium text-ink-soft">Loading {MONTH_NAMES[month]}…</span>
          </div>
        )}

        <div hidden={activeTab !== 'workers'}>
          <WorkersTab workers={workers} role={role} onCreateWorker={handleCreateWorker} onUpdateWorker={handleUpdateWorker} onDeleteWorker={handleDeleteWorker} />
        </div>
        <div hidden={activeTab !== 'ot'}>
          <OtEntriesTab
            workers={workers}
            entries={otEntries}
            timeOff={timeOff}
            month={month}
            year={year}
            onAddBulkEntries={handleAddBulkOtEntries}
            onDeleteEntry={handleDeleteOtEntry}
            onAddTimeOff={handleAddTimeOff}
            onDeleteTimeOff={handleDeleteTimeOff}
          />
        </div>
        <div hidden={activeTab !== 'bonus'}>
          <BonusEntriesTab workers={workers} entries={bonusEntries} month={month} year={year} onAddBulkEntries={handleAddBulkBonusEntries} onDeleteEntry={handleDeleteBonusEntry} />
        </div>
        <div hidden={activeTab !== 'payslips'}>
          {/* Keyed so unsaved working-day changes don't carry into another month. */}
          <PayslipsTab
            key={`${year}-${month}`}
            payslips={payslips}
            otEntries={otEntries}
            bonusEntries={bonusEntries}
            timeOff={timeOff}
            workers={workers}
            month={month}
            year={year}
            role={role}
            onCreatePayslips={handleCreatePayslips}
            onSignPayslip={handleSignPayslip}
          />
        </div>
      </div>
    </div>
  )
}
