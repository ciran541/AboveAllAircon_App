'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/components/ui/cn'

export type AppUser = {
  id: string
  email: string
  full_name: string
  role: 'admin' | 'staff'
  created_at: string
}

const ROLES: { value: AppUser['role']; label: string; detail: string }[] = [
  { value: 'admin', label: 'Admin', detail: 'Sees and changes everything' },
  { value: 'staff', label: 'Staff', detail: 'Salary page only' },
]

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })
}

function CreateUserModal({ onClose, onCreated }: { onClose: () => void; onCreated: (user: AppUser) => void }) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<AppUser['role']>('admin')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, full_name: fullName, role }),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error ?? "Couldn't create the account.")
        return
      }
      onCreated(json.user)
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Add someone"
      description="They sign in with this email and password."
      footer={
        <>
          <Button onClick={onClose} disabled={loading}>Cancel</Button>
          <Button id="create-user-submit" type="submit" form="new-user-form" variant="primary" loading={loading}>Create account</Button>
        </>
      }
    >
      <form id="new-user-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && <div role="alert" className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-[13px] text-bad">{error}</div>}
        <Field label="Full name" htmlFor="new-user-name">
          <Input id="new-user-name" autoFocus autoComplete="off" placeholder="e.g. Ahmad Razali" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </Field>
        <Field label="Email" required htmlFor="new-user-email">
          <Input id="new-user-email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Temporary password" required htmlFor="new-user-password" hint="At least 6 characters.">
          <Input id="new-user-password" type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-[13px] font-medium text-ink-soft">What can they see?</legend>
          <div className="grid grid-cols-2 gap-2">
            {ROLES.map((r) => (
              <label
                key={r.value}
                className={cn(
                  'cursor-pointer rounded-xl border px-4 py-3 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-brand/15',
                  role === r.value ? 'border-brand bg-brand-soft' : 'border-line hover:border-line-strong'
                )}
              >
                <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="sr-only" />
                <span className="block text-sm font-medium text-ink">{r.label}</span>
                <span className="block text-xs text-ink-muted">{r.detail}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}

export default function UsersClient({ initialUsers, currentUserId }: { initialUsers: AppUser[]; currentUserId: string }) {
  const toast = useToast()
  const [users, setUsers] = useState<AppUser[]>(initialUsers)
  const [showModal, setShowModal] = useState(false)

  function handleCreated(user: AppUser) {
    setUsers((prev) => [user, ...prev])
    setShowModal(false)
    toast.success(`Account created for ${user.full_name || user.email}.`)
  }

  return (
    <div className="page-fade-in flex flex-col gap-5 px-7 py-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">Team accounts</h1>
          <p className="mt-0.5 text-[13px] text-ink-muted">{users.length} {users.length === 1 ? 'person' : 'people'} can sign in</p>
        </div>
        <Button id="open-create-user-modal" variant="primary" onClick={() => setShowModal(true)}>Add someone</Button>
      </header>

      <Card className="overflow-x-auto">
        {users.length === 0 ? (
          <EmptyState title="Nobody here yet">Add the first person who should be able to sign in.</EmptyState>
        ) : (
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead className="bg-canvas/70 text-xs text-ink-muted">
              <tr>
                <th className="px-5 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Email</th>
                <th className="px-4 py-2.5 font-medium">Access</th>
                <th className="px-4 py-2.5 font-medium">Joined</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-line/70">
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-2.5 font-medium text-ink">
                      <Avatar name={u.full_name || u.email} size="sm" />
                      {u.full_name || 'No name set'}
                      {u.id === currentUserId && <Badge tone="brand">You</Badge>}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-soft">{u.email}</td>
                  <td className="px-4 py-3"><Badge>{u.role === 'admin' ? 'Admin' : 'Staff'}</Badge></td>
                  <td className="px-4 py-3 text-ink-muted">{formatDate(u.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {showModal && <CreateUserModal onClose={() => setShowModal(false)} onCreated={handleCreated} />}
    </div>
  )
}
