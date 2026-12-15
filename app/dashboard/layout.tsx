import { getAuthUser } from '@/lib/auth'
import { getCachedAlertCount } from '@/lib/alertCount'
import DashboardShell from './DashboardShell'
import NavigationProgress from '@/components/NavigationProgress'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Shared per request with the page below (see resolveAuthUser), so the
  // layout and the page no longer each pay for their own auth round trip.
  const [{ id, email, fullName, role }, alertCount] = await Promise.all([
    getAuthUser(),
    // Cached for a minute; failures are only worth a badge, not a fresh query per page.
    getCachedAlertCount().catch(() => 0),
  ])

  return (
    <>
      <NavigationProgress />
      <DashboardShell userId={id} email={email} fullName={fullName} role={role} alertCount={role === 'staff' ? 0 : alertCount}>
        {children}
      </DashboardShell>
    </>
  )
}
