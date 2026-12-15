'use client'

import { useMemo } from 'react'
import { JOB_STAGES, getStageDisplay, getSourceDisplay } from '@/lib/constants'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'

const SOURCE_LABEL = getSourceDisplay('Meta')

interface MetaLead {
  id: string
  created_at: string
  stage: string
  customer_name: string | null
  customer_phone: string | null
}

interface MonthRow {
  key: string
  label: string
  all: number
  qualified: number
  confirmed: number
  leads: MetaLead[]
}

// Qualified: the lead has been keyed in and reached "Site Visit Scheduled" —
// the first pipeline stage, so this covers every lead entered into the CRM.
const QUALIFIED_FROM = 'Site Visit Scheduled'
// Confirmed: the lead has been converted to a booked job (quote accepted).
const CONFIRMED_FROM = 'Job Scheduled'

function stageIndex(dbStage: string) {
  return JOB_STAGES.indexOf(getStageDisplay(dbStage) as any)
}

function isQualified(lead: MetaLead) {
  return stageIndex(lead.stage) >= JOB_STAGES.indexOf(QUALIFIED_FROM)
}

function isConfirmed(lead: MetaLead) {
  return stageIndex(lead.stage) >= JOB_STAGES.indexOf(CONFIRMED_FROM)
}

function monthKey(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(key: string) {
  const [year, month] = key.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleDateString('en-SG', { month: 'long', year: 'numeric' })
}

function csvEscape(val: string) {
  if (/[",\n]/.test(val)) return `"${val.replace(/"/g, '""')}"`
  return val
}

const FILENAME_SLUG = SOURCE_LABEL.toLowerCase()

function downloadCsv(filename: string, leads: MetaLead[]) {
  const header = ['Name', 'Phone', 'Created Date', 'Stage', 'Qualified (Site Visit Scheduled+)', 'Confirmed (Job Scheduled+)']
  const rows = leads.map(l => {
    return [
      l.customer_name ?? '',
      l.customer_phone ?? '',
      new Date(l.created_at).toLocaleDateString('en-SG'),
      l.stage,
      isQualified(l) ? 'Yes' : 'No',
      isConfirmed(l) ? 'Yes' : 'No',
    ].map(v => csvEscape(String(v))).join(',')
  })
  const csv = [header.join(','), ...rows].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function MetaLeadsReport({ leads }: { leads: MetaLead[] }) {
  const monthRows = useMemo<MonthRow[]>(() => {
    const byMonth: Record<string, MetaLead[]> = {}
    for (const lead of leads) {
      const key = monthKey(lead.created_at)
      if (!byMonth[key]) byMonth[key] = []
      byMonth[key].push(lead)
    }
    return Object.entries(byMonth)
      .map(([key, monthLeads]) => ({
        key,
        label: monthLabel(key),
        all: monthLeads.length,
        qualified: monthLeads.filter(isQualified).length,
        confirmed: monthLeads.filter(isConfirmed).length,
        leads: monthLeads,
      }))
      .sort((a, b) => b.key.localeCompare(a.key))
  }, [leads])

  return (
    <Card className="overflow-x-auto">
      <CardHeader
        title={`${SOURCE_LABEL} leads`}
        subtitle="By month, for the ad agency."
        actions={leads.length > 0 && <Button size="sm" onClick={() => downloadCsv(`${FILENAME_SLUG}-leads-all.csv`, leads)}>Download all (CSV)</Button>}
      />
      {monthRows.length === 0 ? (
        <EmptyState compact title={`No ${SOURCE_LABEL} leads yet`}>Set a job&apos;s source to {SOURCE_LABEL} and it shows up here.</EmptyState>
      ) : (
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead className="border-y border-line bg-canvas/70 text-xs text-ink-muted">
            <tr>
              <th className="px-5 py-2.5 font-medium">Month</th>
              <th className="px-4 py-2.5 text-right font-medium">Leads</th>
              <th className="px-4 py-2.5 text-right font-medium" title="Reached Site Visit Scheduled or later">Qualified</th>
              <th className="px-4 py-2.5 text-right font-medium" title="Reached Job Scheduled or later">Confirmed</th>
              <th className="px-4 py-2.5 text-right font-medium" title="Confirmed out of all leads">Conversion</th>
              <th className="w-24 px-5 py-2.5"><span className="sr-only">Download</span></th>
            </tr>
          </thead>
          <tbody>
            {monthRows.map(row => (
              <tr key={row.key} className="border-b border-line/70 last:border-0">
                <td className="px-5 py-2.5 font-medium text-ink">{row.label}</td>
                <td className="px-4 py-2.5 text-right text-ink-soft tabular-nums">{row.all}</td>
                <td className="px-4 py-2.5 text-right text-ink-soft tabular-nums">{row.qualified}</td>
                <td className="px-4 py-2.5 text-right text-ink-soft tabular-nums">{row.confirmed}</td>
                <td className="px-4 py-2.5 text-right font-medium text-ink tabular-nums">{row.all > 0 ? Math.round((row.confirmed / row.all) * 100) : 0}%</td>
                <td className="px-5 py-2.5 text-right">
                  <Button size="sm" variant="ghost" aria-label={`Download ${row.label} as CSV`} onClick={() => downloadCsv(`${FILENAME_SLUG}-leads-${row.key}.csv`, row.leads)}>CSV</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  )
}
