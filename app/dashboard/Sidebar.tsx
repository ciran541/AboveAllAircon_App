'use client'

import { useState, useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useSeenRelease } from '@/components/useSeenRelease'
import Link from 'next/link'
import Image from 'next/image'

import type { UserRole } from '@/lib/auth'

interface SidebarProps {
  email: string
  fullName?: string
  role: UserRole
  isOpen?: boolean
  onClose?: () => void
  /** Failed integrations and accepted quotes waiting on a person; the badge on Alerts. */
  alertCount?: number
  /** The current "What's new" guide, when there is one for this person. */
  whatsNew?: { userId: string; releaseId: string }
}

/** Reopens the guide; the dot means it hasn't been seen on this computer. */
function WhatsNewButton({ userId, releaseId }: { userId: string; releaseId: string }) {
  const { seen } = useSeenRelease(userId)
  return (
    <button type="button" data-tour="whats-new" className="nav-item" style={{ marginBottom: 8 }} onClick={() => window.dispatchEvent(new Event('open-whats-new'))}>
      <span className="nav-item-icon">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 16v4M17 18h4" />
        </svg>
      </span>
      <span style={{ flex: 1 }}>What&apos;s new</span>
      {seen !== null && seen !== releaseId && <span title="Not seen yet" style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--color-brand)' }} />}
    </button>
  )
}

// ── SVG Icons ───────────────────────────────────────────────────────────────
function IconDashboard() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  )
}

function IconJobs() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="15" y2="17" />
      <polyline points="9 9 10 9" />
    </svg>
  )
}

function IconTeam() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  )
}

function IconLogout() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  )
}

function IconX() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
}

function IconSnowflake() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="2" x2="12" y2="22" />
      <path d="M17 7l-5-5-5 5" /><path d="M7 17l5 5 5-5" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M17 17l-5 5-5-5" style={{ display: 'none' }} />
      <path d="M7 7l-5 5 5-5" style={{ display: 'none' }} />
      <line x1="4.22" y1="4.22" x2="19.78" y2="19.78" />
      <line x1="4.22" y1="19.78" x2="19.78" y2="4.22" />
    </svg>
  )
}

type NavItem = {
  href: string
  label: string
  icon: React.ReactNode
}

function IconInventory() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
      <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
      <line x1="12" y1="22.08" x2="12" y2="12"></line>
    </svg>
  )
}

function IconSalary() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="1" x2="12" y2="23" />
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
    </svg>
  )
}

function IconAnalytics() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" />
    </svg>
  )
}

function IconBell() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  )
}

function IconCalendar() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  )
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard/overview', label: 'Dashboard', icon: <IconDashboard /> },
  { href: '/dashboard/calendar', label: 'Calendar', icon: <IconCalendar /> },
  { href: '/dashboard/jobs', label: 'Jobs', icon: <IconJobs /> },
  { href: '/dashboard/inventory', label: 'Inventory', icon: <IconInventory /> },
  { href: '/dashboard/salary', label: 'Salary', icon: <IconSalary /> },
  { href: '/dashboard/analytics', label: 'Analytics', icon: <IconAnalytics /> },
  { href: '/dashboard/alerts', label: 'Alerts', icon: <IconBell /> },
]

function getInitials(name: string, email: string) {
  if (name && name.trim()) {
    const parts = name.trim().split(' ')
    return parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : parts[0].substring(0, 2).toUpperCase()
  }
  return email.substring(0, 2).toUpperCase()
}

export default function Sidebar({ email, fullName = '', role, isOpen, onClose, alertCount = 0, whatsNew }: SidebarProps) {
  const router = useRouter()
  const pathname = usePathname()
  // Close sidebar when route changes on mobile
  useEffect(() => {
    if (onClose) onClose()
  }, [pathname])

  const navItems = role === 'staff'
    ? NAV_ITEMS.filter(item => item.href === '/dashboard/salary')
    : NAV_ITEMS
  const initials = getInitials(fullName, email)

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <>
      <div className={`sidebar-overlay ${isOpen ? 'open' : ''}`} onClick={onClose} />
      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        {/* Logo & Close */}
        <div className="sidebar-header" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="sidebar-logo">
            <Image 
              src="/logo.png" 
              alt="Above All Aircon" 
              width={140} 
              height={40} 
              priority
              style={{ objectFit: 'contain' }}
            />
          </div>
          <button className="mobile-menu-btn" onClick={onClose} style={{ padding: 4 }}>
            <IconX />
          </button>
        </div>

      {/* Navigation */}
      <nav className="sidebar-nav">
        <button
          type="button"
          className="nav-item"
          data-tour="search"
          onClick={() => window.dispatchEvent(new Event('open-command-palette'))}
          style={{ marginBottom: 6, border: '1px solid var(--border)', background: 'var(--bg-card)' }}
        >
          <span className="nav-item-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
            </svg>
          </span>
          <span style={{ flex: 1, color: 'var(--text-muted)' }}>Search</span>
          <kbd style={{ fontSize: 11, color: 'var(--text-muted)', border: '1px solid var(--border)', borderRadius: 5, padding: '0 5px' }}>Ctrl K</kbd>
        </button>
        <div className="nav-section-label">Menu</div>
        {navItems.map((item) => {
          // Exact match for /dashboard, prefix match for others
          const isActive =
            item.href === '/dashboard'
              ? pathname === '/dashboard'
              : pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-item ${isActive ? 'active' : ''}`}
              data-tour={item.href === '/dashboard/alerts' ? 'alerts' : undefined}
            >
              <span className="nav-item-icon">{item.icon}</span>
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.href === '/dashboard/alerts' && alertCount > 0 && (
                <span
                  title={`${alertCount} ${alertCount === 1 ? 'thing needs' : 'things need'} you`}
                  style={{ minWidth: 20, height: 20, padding: '0 6px', borderRadius: 999, background: 'var(--color-bad)', color: '#fff', fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center' }}
                >
                  {alertCount > 99 ? '99+' : alertCount}
                </span>
              )}

            </Link>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="sidebar-footer">
        {whatsNew && <WhatsNewButton {...whatsNew} />}
        <div className="user-chip">
          <div className="user-avatar">{initials}</div>
          <div className="user-info">
            <div className="user-name" title={fullName || email}>
              {fullName || email}
            </div>
            <div className="user-role-label">{role === 'admin' ? 'Admin' : 'Staff'}</div>
          </div>
        </div>
        <button id="logout-btn" className="btn-logout" onClick={handleLogout}>
          <IconLogout />
          Sign out
        </button>
      </div>
      </aside>
    </>
  )
}
