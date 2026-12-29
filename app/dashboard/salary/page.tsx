import { cookies } from 'next/headers'
import { getAuthUser } from '@/lib/auth'
import { todayInBusinessTz } from '@/lib/appointments'
import { getPayrollMonth } from '@/app/services/salaryService'
import SalaryClient from './SalaryClient'
import { TAB_COOKIE, isTab } from './shared'

export const dynamic = 'force-dynamic'

export default async function SalaryPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const [user, { month: asked }, jar] = await Promise.all([getAuthUser(), searchParams, cookies()])

  const today = todayInBusinessTz()
  const wanted = typeof asked === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(asked) ? asked : today.slice(0, 7)
  const [year, month] = wanted.split('-').map(Number)

  // Admin and supervisor share a login, so each computer remembers its own tab.
  const lastTab = jar.get(TAB_COOKIE)?.value
  const initialTab = isTab(lastTab) ? lastTab : user.role === 'staff' ? 'time' : 'payroll'

  return (
    <SalaryClient
      isAdmin={user.role === 'admin'}
      today={today}
      month={month}
      year={year}
      initialTab={initialTab}
      initial={await getPayrollMonth(month, year)}
    />
  )
}
