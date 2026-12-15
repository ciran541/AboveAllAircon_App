/**
 * lib/auth.ts
 *
 * Server-side auth helpers for role-based access control.
 * Import only from server components and API routes.
 */

import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { getCachedStaffProfiles } from '@/lib/staffCache'

export type UserRole = 'admin' | 'staff'

export interface AuthUser {
  id: string
  email: string
  role: UserRole
  fullName: string
}

/**
 * Resolves the current user + role, or null if not authenticated.
 * A missing profile row defaults to 'admin': this is an admin-only app, so
 * anyone who can authenticate is a trusted operator, and a missing/broken
 * profile row must never silently lock the real user out of admin surfaces.
 * (Staff accounts, if reintroduced, get role='staff' written explicitly in
 * profiles and are gated correctly regardless of this default.)
 *
 * Wrapped in React cache() so the layout and the page share one result per
 * request — they used to each call the Supabase auth server and re-read the
 * profile, two to three serial round trips on every navigation.
 *
 * getClaims() verifies the session JWT; with asymmetric signing keys it does
 * so locally (no network), and otherwise it falls back to the auth server
 * just like getUser(). The profile comes from the shared staff cache, which
 * /api/users invalidates immediately whenever a role or name changes.
 */
const resolveAuthUser = cache(async (): Promise<AuthUser | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  const claims = data?.claims

  if (error || !claims?.sub) return null

  const profiles = await getCachedStaffProfiles()
  const profile = profiles.find((p: { id: string }) => p.id === claims.sub) as
    | { role?: string | null; full_name?: string | null }
    | undefined

  return {
    id: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : '',
    role: (profile?.role as UserRole) ?? 'admin',
    fullName: profile?.full_name ?? '',
  }
})

/**
 * Returns the currently authenticated user with their role.
 * Redirects to /login if not authenticated. Use in Server Components / pages.
 */
export async function getAuthUser(): Promise<AuthUser> {
  const authUser = await resolveAuthUser()
  if (!authUser) {
    redirect('/login')
  }
  return authUser
}

/**
 * Like getAuthUser but returns null instead of redirecting — for API routes,
 * where a thrown redirect would produce a bogus response instead of clean JSON.
 */
export async function getApiAuthUser(): Promise<AuthUser | null> {
  return resolveAuthUser()
}

/**
 * Throws a redirect to /dashboard if the current user is not an admin.
 * Use at the top of admin-only pages/API routes.
 */
export async function requireAdmin(): Promise<AuthUser> {
  const authUser = await getAuthUser()
  if (authUser.role !== 'admin') {
    redirect('/dashboard/salary')
  }
  return authUser
}
