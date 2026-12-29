import { requireAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import AnalyticsClient from './AnalyticsClient'

export const dynamic = 'force-dynamic'

export default async function AnalyticsPage() {
  await requireAdmin()

  const supabase = await createClient()

  // 13 months back to cover a full rolling year + current month
  const since = new Date()
  since.setMonth(since.getMonth() - 13)
  since.setDate(1)
  since.setHours(0, 0, 0, 0)

  type Pay = { id: string; month: number; year: number; total_salary: number; total_deductions?: number }
  const newestPayslips = { ascending: false }
  const approvedPayslips = async (): Promise<Pay[]> => {
    const { data, error } = await supabase
      .from('salary_payslips')
      .select('id, month, year, total_salary, total_deductions')
      .or('approved_at.not.is.null,signed_at.not.is.null')
      .order('year', newestPayslips)
      .order('month', newestPayslips)
      .limit(200)
    if (!error) return data
    // Until the payroll database update is run, those columns don't exist.
    const before = await supabase
      .from('salary_payslips')
      .select('id, month, year, total_salary')
      .order('year', newestPayslips)
      .order('month', newestPayslips)
      .limit(200)
    return before.data ?? []
  }

  const [
    { data: recentJobs },
    { data: olderOpenJobs },
    payslips,
    { data: pendingPaymentJobs },
    { data: metaLeads },
  ] = await Promise.all([
    // Jobs created in the last 13 months
    supabase
      .from('jobs')
      .select('id, stage, status, service_type, source, final_payment_collected, quoted_amount, payment_status, payment_collected_at, created_at, closed_at, loss_reason, deposit_collected')
      .gte('created_at', since.toISOString())
      .order('created_at'),

    // Open jobs older than 13 months still alive in pipeline
    supabase
      .from('jobs')
      .select('id, stage, status, service_type, source, final_payment_collected, quoted_amount, payment_status, payment_collected_at, created_at, closed_at, loss_reason, deposit_collected')
      .eq('status', 'open')
      .lt('created_at', since.toISOString()),

    // Approved payslips — last 200 records is more than enough for a small team
    approvedPayslips(),

    // Pending payment jobs with customer name
    supabase
      .from('jobs')
      .select('id, service_type, quoted_amount, final_payment_collected, deposit_collected, created_at, customer_name')
      .eq('status', 'open')
      .eq('payment_status', 'Pending')
      .order('created_at', { ascending: true })
      .limit(15),

    // All Meta-sourced leads, for the agency reporting/export section —
    // not time-windowed like the KPIs above, since the agency may ask for
    // any past month.
    supabase
      .from('jobs')
      .select('id, created_at, stage, source, customer_name, customer_phone')
      .eq('source', 'Meta')
      .order('created_at', { ascending: false })
      .limit(2000),
  ])

  // Merge recent + older open jobs, deduplicating by id
  const jobMap = new Map<string, any>()
  for (const j of recentJobs ?? []) jobMap.set(j.id, j)
  for (const j of olderOpenJobs ?? []) jobMap.set(j.id, j)

  return (
    <AnalyticsClient
      jobs={Array.from(jobMap.values())}
      payslips={payslips}
      pendingPaymentJobs={pendingPaymentJobs ?? []}
      metaLeads={metaLeads ?? []}
    />
  )
}
