'use client'

import { useMemo, useState } from 'react'
import Sidebar from './Sidebar'
import type { UserRole } from '@/lib/auth'
import Image from 'next/image'
import { ToastProvider } from '@/components/ui/Toast'
import CommandPalette from '@/components/CommandPalette'
import LiveUpdates from '@/components/LiveUpdates'
import UpdateNotice from '@/components/UpdateNotice'
import WhatsNew from '@/components/WhatsNew'
import { releasesFor } from '@/lib/releases'

interface DashboardShellProps {
  children: React.ReactNode
  email: string
  fullName: string
  role: UserRole
  alertCount?: number
  userId?: string
}

export default function DashboardShell({ children, email, fullName, role, alertCount = 0, userId }: DashboardShellProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const releases = useMemo(() => releasesFor(role), [role])

  return (
    <ToastProvider>
    <div className="dashboard-shell">
      {/* Mobile Topbar */}
      <header className="mobile-topbar">
        <button className="mobile-menu-btn" onClick={() => setIsSidebarOpen(true)}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
        <div className="mobile-logo">
          <Image src="/logo.png" alt="Logo" width={100} height={30} style={{ objectFit: 'contain' }} />
        </div>
        <div style={{ width: 40 }} /> {/* Spacer to center logo */}
      </header>

      <Sidebar 
        email={email} 
        fullName={fullName} 
        role={role} 
        alertCount={alertCount}
        whatsNew={userId && releases.length ? { userId, releaseId: releases[0].id } : undefined}
        isOpen={isSidebarOpen} 
        onClose={() => setIsSidebarOpen(false)} 
      />
      
      <main className="dashboard-main">
        {children}
      </main>
      <CommandPalette isAdmin={role !== 'staff'} />
      {userId && role !== 'staff' && <LiveUpdates userId={userId} />}
      {userId && releases.length > 0 && <WhatsNew userId={userId} releases={releases} />}
      <UpdateNotice />
    </div>
    </ToastProvider>
  )
}
