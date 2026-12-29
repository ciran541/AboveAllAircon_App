'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LabelList, Legend,
} from 'recharts'
import { Card, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { cn } from '@/components/ui/cn'
import MetaLeadsReport from './MetaLeadsReport'

// ── Types ────────────────────────────────────────────────────────────────────

interface Job {
  id: string
  stage: string
  status: string
  service_type: string | null
  source: string | null
  final_payment_collected: number | null
  quoted_amount: number | null
  payment_status: string | null
  payment_collected_at: string | null
  created_at: string
  closed_at: string | null
  loss_reason: string | null
  deposit_collected: number | null
}

interface Payslip {
  id: string
  month: number
  year: number
  total_salary: number
  total_deductions?: number
}

/** What a worker earned: an advance held back was still paid for their work. */
const labourCost = (p: Payslip) => Number(p.total_salary || 0) + Number(p.total_deductions || 0)

interface PendingJob {
  id: string
  service_type: string | null
  quoted_amount: number | null
  final_payment_collected: number | null
  deposit_collected: number | null
  created_at: string
  customer_name: string | null
}

interface MetaLead {
  id: string
  created_at: string
  stage: string
  customer_name: string | null
  customer_phone: string | null
}

interface Props {
  jobs: Job[]
  payslips: Payslip[]
  pendingPaymentJobs: PendingJob[]
  metaLeads: MetaLead[]
}

type Period = 'month' | '3months' | '6months' | 'year'

// ── Helpers ──────────────────────────────────────────────────────────────────

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: 'month', label: 'This month' },
  { value: '3months', label: 'Last 3 months' },
  { value: '6months', label: 'Last 6 months' },
  { value: 'year', label: 'This year' },
]

// Exact DB stage values in pipeline order (from migrations)
const STAGE_ORDER = [
  'Site Visit Scheduled',
  'Quotation Sent',
  'Job Scheduled',
  'In Progress',                  // displayed as "First Visit" in UI
  'Second Visit',
  'Job Done (Payment Pending)',
  'Completed',
]

// Match the display labels the user sees in the pipeline
const STAGE_SHORT: Record<string, string> = {
  'Site Visit Scheduled':        'Site visit',
  'Quotation Sent':              'Quotation',
  'Job Scheduled':               'Scheduled',
  'In Progress':                 'First visit',
  'Second Visit':                '2nd visit',
  'Job Done (Payment Pending)':  'Payment pending',
  'Completed':                   'Completed',
}

// One measure, one colour; the second is only for payroll beside revenue. The
// pair passes the colour-blind and contrast checks on white.
const REVENUE_COLOR = '#2563eb'
const PAYROLL_COLOR = '#d97706'
const GRID = '#eee9e1'
const AXIS_TICK = { fontSize: 12, fill: '#776f65' }
const CATEGORY_TICK = { fontSize: 12, fill: '#3d3731' }

/** Lost and cancelled jobs are status 'closed'; nobody owes money on them. */
const isOpen = (j: { status: string | null }) => !j.status || j.status === 'open'

function fmtSGD(n: number) {
  return new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD', maximumFractionDigits: 0 }).format(n)
}

function fmtSGDShort(n: number) {
  if (n >= 1000) return `$${(n / 1000).toFixed(1)}k`
  return `$${Math.round(n)}`
}

function getPeriodStart(period: Period): Date {
  const now = new Date()
  switch (period) {
    case 'month':   return new Date(now.getFullYear(), now.getMonth(), 1)
    case '3months': return new Date(now.getFullYear(), now.getMonth() - 2, 1)
    case '6months': return new Date(now.getFullYear(), now.getMonth() - 5, 1)
    case 'year':    return new Date(now.getFullYear(), 0, 1)
  }
}

function monthLabel(year: number, month: number) {
  return new Date(year, month - 1, 1).toLocaleDateString('en-SG', { month: 'short', year: '2-digit' })
}

function last6Months(): { year: number; month: number; label: string }[] {
  const now = new Date()
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
    return { year: d.getFullYear(), month: d.getMonth() + 1, label: monthLabel(d.getFullYear(), d.getMonth() + 1) }
  })
}

function daysSince(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
}

// ── Custom Tooltip ────────────────────────────────────────────────────────────

function ChartTooltip({ active, payload, label, format }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[13px] shadow-lift">
      <p className="mb-1 font-medium text-ink">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-ink-soft">
          <span className="size-2 rounded-sm" style={{ background: p.color }} />
          {p.name}
          <span className="ml-auto pl-4 font-medium text-ink tabular-nums">{format(p.value)}</span>
        </p>
      ))}
    </div>
  )
}

const formatJobs = (n: number) => `${n} ${n === 1 ? 'job' : 'jobs'}`

// ── Sub-components ────────────────────────────────────────────────────────────

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <Card className="px-5 py-4">
      <p className="text-[13px] text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-ink">{value}</p>
      <p className="mt-0.5 text-xs text-ink-muted">{sub}</p>
    </Card>
  )
}

function ChartCard({ title, subtitle, height = 250, empty, children }: {
  title: string; subtitle?: string; height?: number; empty?: string | false; children: React.ReactElement
}) {
  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} />
      <div className="px-5 pb-5">
        {empty ? (
          <EmptyState compact title={empty} />
        ) : (
          <div style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
          </div>
        )}
      </div>
    </Card>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function AnalyticsClient({ jobs, payslips, pendingPaymentJobs, metaLeads }: Props) {
  const [period, setPeriod] = useState<Period>('month')

  // ── Filtered jobs by period ─────────────────────────────────────────────────
  // For paid jobs, use payment_collected_at (when money was received) as the
  // date — a job created in May but paid in June belongs to June revenue.
  // For all other jobs use created_at.
  const filteredJobs = useMemo(() => {
    const start = getPeriodStart(period)
    return jobs.filter(j => {
      const dateStr = j.payment_status === 'Paid' && j.payment_collected_at
        ? j.payment_collected_at
        : j.created_at
      return new Date(dateStr) >= start
    })
  }, [jobs, period])

  // ── KPI: Revenue collected in period ───────────────────────────────────────
  // Use quoted_amount for Paid jobs — matches what the pipeline card displays.
  // final_payment_collected is often not populated when marking a job as Paid.
  const revenue = useMemo(
    () => filteredJobs
      .filter(j => j.payment_status === 'Paid')
      .reduce((s, j) => s + Number(j.quoted_amount || 0), 0),
    [filteredJobs],
  )

  // ── KPI: Outstanding (pending payment, not yet completed) ──────────────────
  // Lost jobs (status 'closed') keep payment_status 'Pending', so they have to
  // be left out or every lost quote would count as money still owed.
  const outstanding = useMemo(
    () => jobs
      .filter(j => isOpen(j) && j.payment_status === 'Pending' && j.stage !== 'Completed')
      .reduce((s, j) => s + Math.max(0, Number(j.quoted_amount || 0) - Number(j.final_payment_collected || 0) - Number(j.deposit_collected || 0)), 0),
    [jobs],
  )

  // ── KPI: Jobs completed in period ──────────────────────────────────────────
  // status 'closed' means lost, not finished — stage 'Completed' is the signal.
  const jobsWon = useMemo(
    () => filteredJobs.filter(j => j.stage === 'Completed').length,
    [filteredJobs],
  )

  // ── KPI: Payroll in period ──────────────────────────────────────────────────
  const payrollCost = useMemo(() => {
    const start = getPeriodStart(period)
    return payslips
      .filter(p => new Date(p.year, p.month - 1, 1) >= start)
      .reduce((s, p) => s + labourCost(p), 0)
  }, [payslips, period])

  // ── Chart: Current Pipeline (open jobs by stage) ───────────────────────────
  const pipelineData = useMemo(() => {
    const openJobs = jobs.filter(isOpen)
    return STAGE_ORDER
      .map(stage => ({ stage: STAGE_SHORT[stage] ?? stage, count: openJobs.filter(j => j.stage === stage).length }))
      .filter(s => s.count > 0)
  }, [jobs])

  // ── Chart: Revenue by Service Type ─────────────────────────────────────────
  const serviceTypeData = useMemo(() => {
    const byType: Record<string, number> = {}
    for (const j of filteredJobs) {
      const t = j.service_type || 'Other'
      byType[t] = (byType[t] || 0) + Number(j.final_payment_collected || 0)
    }
    return Object.entries(byType)
      .map(([name, revenue]) => ({ name, revenue }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 7)
  }, [filteredJobs])

  // ── Chart: Labour vs Revenue (fixed 6 months) ──────────────────────────────
  const labourVsRevenue = useMemo(() => last6Months().map(({ year, month, label }) => ({
    label,
    revenue: jobs
      .filter(j => {
        if (j.payment_status !== 'Paid') return false
        const d = new Date(j.payment_collected_at ?? j.created_at)
        return d.getFullYear() === year && d.getMonth() + 1 === month
      })
      .reduce((s, j) => s + Number(j.quoted_amount || 0), 0),
    labour: payslips
      .filter(p => p.year === year && p.month === month)
      .reduce((s, p) => s + labourCost(p), 0),
  })), [jobs, payslips])

  // ── Win / Loss funnel ───────────────────────────────────────────────────────
  // Won = reached Completed; lost = has a loss reason (set with status 'closed').
  const winLoss = useMemo(() => {
    const won  = filteredJobs.filter(j => j.stage === 'Completed').length
    const lost = filteredJobs.filter(j => !!j.loss_reason).length
    const total = filteredJobs.length
    return { won, lost, open: total - won - lost, total, rate: total > 0 ? Math.round((won / total) * 100) : 0 }
  }, [filteredJobs])

  const lossReasons = useMemo(() => {
    const byReason: Record<string, number> = {}
    for (const j of filteredJobs.filter(j => !!j.loss_reason)) {
      byReason[j.loss_reason!] = (byReason[j.loss_reason!] || 0) + 1
    }
    return Object.entries(byReason).map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count)
  }, [filteredJobs])

  // ── Render ──────────────────────────────────────────────────────────────────
  const periodLabel = PERIOD_OPTIONS.find(o => o.value === period)!.label.toLowerCase()

  return (
    <div className="page-fade-in flex flex-col gap-5 px-7 py-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Analytics</h1>
          <p className="mt-0.5 text-[13px] text-ink-muted">How the business is doing, {periodLabel}.</p>
        </div>
        <div className="inline-flex rounded-[10px] bg-surface-muted p-1" role="group" aria-label="Period">
          {PERIOD_OPTIONS.map(opt => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={period === opt.value}
              onClick={() => setPeriod(opt.value)}
              className={cn(
                'h-8 rounded-lg px-3 text-[13px] font-medium whitespace-nowrap transition-colors',
                period === opt.value ? 'bg-surface text-ink shadow-card' : 'text-ink-muted hover:text-ink'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Revenue" value={fmtSGD(revenue)} sub={`From paid jobs, ${periodLabel}`} />
        <Kpi label="Outstanding" value={fmtSGD(outstanding)} sub="Unpaid on open jobs, as of now" />
        <Kpi label="Jobs completed" value={String(jobsWon)} sub={`Of ${filteredJobs.length} in this period`} />
        <Kpi label="Payroll" value={fmtSGD(payrollCost)} sub="Salary, overtime and bonuses" />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <ChartCard title="Revenue and payroll" subtitle="Last 6 months">
          <BarChart data={labourVsRevenue} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barGap={2}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={fmtSGDShort} width={48} />
            <Tooltip content={<ChartTooltip format={fmtSGD} />} cursor={{ fill: '#f7f5f1' }} />
            <Legend
              align="left"
              itemSorter={null}
              verticalAlign="top"
              iconType="square"
              iconSize={9}
              wrapperStyle={{ fontSize: 12, paddingBottom: 12 }}
              formatter={(value: string) => <span style={{ color: '#57504a' }}>{value}</span>}
            />
            <Bar dataKey="revenue" name="Revenue" fill={REVENUE_COLOR} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            <Bar dataKey="labour" name="Payroll" fill={PAYROLL_COLOR} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ChartCard>

        <ChartCard title="Jobs by stage" subtitle="Everything that hasn't been lost, as of now" empty={pipelineData.length === 0 && 'No jobs yet.'}>
          <BarChart data={pipelineData} layout="vertical" margin={{ top: 0, right: 36, left: 0, bottom: 0 }}>
            <XAxis type="number" hide allowDecimals={false} />
            <YAxis type="category" dataKey="stage" tick={CATEGORY_TICK} axisLine={false} tickLine={false} width={112} />
            <Tooltip content={<ChartTooltip format={formatJobs} />} cursor={{ fill: '#f7f5f1' }} />
            <Bar dataKey="count" name="Jobs" fill={REVENUE_COLOR} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}>
              <LabelList dataKey="count" position="right" style={{ fontSize: 12, fill: '#57504a' }} />
            </Bar>
          </BarChart>
        </ChartCard>
      </div>

      <ChartCard
        title="Final payments by service"
        subtitle={`Money recorded after the deposit, ${periodLabel}`}
        height={Math.max(90, serviceTypeData.length * 44)}
        empty={!serviceTypeData.some(d => d.revenue > 0) && 'No final payments recorded in this period.'}
      >
        <BarChart data={serviceTypeData} layout="vertical" margin={{ top: 0, right: 72, left: 0, bottom: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" tick={CATEGORY_TICK} axisLine={false} tickLine={false} width={112} />
          <Tooltip content={<ChartTooltip format={fmtSGD} />} cursor={{ fill: '#f7f5f1' }} />
          <Bar dataKey="revenue" name="Final payments" fill={REVENUE_COLOR} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}>
            <LabelList dataKey="revenue" position="right" formatter={(v: any) => fmtSGD(Number(v))} style={{ fontSize: 12, fill: '#57504a' }} />
          </Bar>
        </BarChart>
      </ChartCard>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Won and lost" subtitle={`Jobs from ${periodLabel}`} />
          <div className="px-5 pb-5">
            <p className="flex items-baseline gap-2">
              <span className="text-3xl font-semibold tracking-tight text-ink">{winLoss.rate}%</span>
              <span className="text-[13px] text-ink-muted">of {formatJobs(winLoss.total)} completed</span>
            </p>
            <dl className="mt-4 grid grid-cols-3 gap-2">
              {[
                { label: 'Completed', value: winLoss.won },
                { label: 'Still open', value: winLoss.open },
                { label: 'Lost', value: winLoss.lost },
              ].map(x => (
                <div key={x.label} className="rounded-xl bg-canvas px-3.5 py-2.5">
                  <dt className="text-xs text-ink-muted">{x.label}</dt>
                  <dd className="mt-0.5 text-lg font-semibold text-ink tabular-nums">{x.value}</dd>
                </div>
              ))}
            </dl>
            {lossReasons.length > 0 && (
              <>
                <h4 className="mt-5 mb-1 text-[13px] font-medium text-ink-soft">Why jobs were lost</h4>
                <ul className="divide-y divide-line/70">
                  {lossReasons.map(lr => (
                    <li key={lr.reason} className="flex justify-between gap-4 py-1.5 text-[13px]">
                      <span className="min-w-0 truncate text-ink" title={lr.reason}>{lr.reason}</span>
                      <span className="font-medium text-ink tabular-nums">{lr.count}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Waiting for payment" subtitle="Oldest open jobs first" />
          {pendingPaymentJobs.length === 0 ? (
            <EmptyState compact title="Nobody owes you money. Nice." />
          ) : (
            <ul className="divide-y divide-line/70 border-t border-line">
              {pendingPaymentJobs.map(j => {
                const owed = Math.max(0, Number(j.quoted_amount || 0) - Number(j.final_payment_collected || 0) - Number(j.deposit_collected || 0))
                const days = daysSince(j.created_at)
                return (
                  <li key={j.id}>
                    <Link href={`/dashboard/jobs/${j.id}`} className="flex items-center justify-between gap-4 px-5 py-2.5 hover:bg-canvas/60">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{j.customer_name ?? 'No name yet'}</span>
                        <span className="block text-xs text-ink-muted">{j.service_type ?? 'Job'} · added {days} {days === 1 ? 'day' : 'days'} ago</span>
                      </span>
                      {Number(j.quoted_amount) > 0
                        ? <span className="shrink-0 text-sm font-medium text-ink tabular-nums">{fmtSGD(owed)}</span>
                        : <span className="shrink-0 text-[13px] text-ink-muted">Not quoted yet</span>}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      <MetaLeadsReport leads={metaLeads} />
    </div>
  )
}
