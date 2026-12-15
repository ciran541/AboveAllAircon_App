'use client'

import { useState, memo } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { Field, Input, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'

interface Worker {
  id: string
  name: string
  basic_salary: number
  levy: number
  bank_account: string
  wp_number: string
  fin_no: string
  sunday_ot_multiplier?: number
}

interface WorkersTabProps {
  workers: Worker[]
  role: 'admin' | 'staff'
  onCreateWorker: (data: { name: string; wp_number: string; basic_salary: number; bank_account: string; fin_no: string; levy: number; sunday_ot_multiplier?: number }) => Promise<any>
  onUpdateWorker: (id: string, data: Partial<Worker>) => Promise<any>
  onDeleteWorker: (id: string) => Promise<any>
}

function IconPlus() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

function IconEdit() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  )
}

function IconTrash() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  )
}

function formatCurrency(n: number) {
  return new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD' }).format(n)
}

const WorkersTab = memo(function WorkersTab({ workers, role, onCreateWorker, onUpdateWorker, onDeleteWorker }: WorkersTabProps) {
  const [showModal, setShowModal] = useState(false)
  const [editWorker, setEditWorker] = useState<Worker | null>(null)
  const [form, setForm] = useState({ name: '', basic_salary: '', levy: '', bank_account: '', wp_number: '', fin_no: '', sunday_ot_multiplier: '1.5' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Custom confirm state
  const [confirmDialog, setConfirmDialog] = useState<{ isOpen: boolean, title: string, message: string, onConfirm: () => void } | null>(null)

  function openCreate() {
    setEditWorker(null)
    setForm({ name: '', basic_salary: '', levy: '', bank_account: '', wp_number: '', fin_no: '', sunday_ot_multiplier: '1.5' })
    setError(null)
    setShowModal(true)
  }

  function openEdit(w: Worker) {
    setEditWorker(w)
    setForm({
      name: w.name,
      basic_salary: String(w.basic_salary),
      levy: String(w.levy ?? 0),
      bank_account: w.bank_account,
      wp_number: w.wp_number,
      fin_no: w.fin_no ?? '',
      sunday_ot_multiplier: String(w.sunday_ot_multiplier ?? 1.5)
    })
    setError(null)
    setShowModal(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const salary = parseFloat(form.basic_salary)
    if (isNaN(salary) || salary <= 0) { setError('Invalid salary'); setLoading(false); return }
    const levy = parseFloat(form.levy) || 0
    const sundayMultiplier = parseFloat(form.sunday_ot_multiplier) || 1.5

    let result
    if (editWorker) {
      result = await onUpdateWorker(editWorker.id, {
        name: form.name,
        basic_salary: salary,
        levy,
        bank_account: form.bank_account,
        wp_number: form.wp_number,
        fin_no: form.fin_no,
        sunday_ot_multiplier: sundayMultiplier
      })
    } else {
      result = await onCreateWorker({
        name: form.name,
        basic_salary: salary,
        levy,
        bank_account: form.bank_account,
        wp_number: form.wp_number,
        fin_no: form.fin_no,
        sunday_ot_multiplier: sundayMultiplier
      })
    }
    setLoading(false)
    if (result?.error) { setError(result.error); return }
    setShowModal(false)
  }

  function handleDelete(id: string) {
    setConfirmDialog({
      isOpen: true,
      title: 'Remove Worker',
      message: 'Are you sure you want to remove this worker? Previous payslip data will be preserved.',
      onConfirm: async () => {
        setConfirmDialog(null)
        await onDeleteWorker(id)
      }
    })
  }

  const isAdmin = role === 'admin'
  const isPreset = ['1.5', '2', '2.0'].includes(form.sunday_ot_multiplier)
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [key]: e.target.value }))

  return (
    <>
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-ink">Workers</h2>
          <p className="mt-0.5 text-[13px] text-ink-muted">{workers.length} on the payroll</p>
        </div>
        {isAdmin && (
          <Button id="add-worker-btn" variant="primary" onClick={openCreate} icon={<IconPlus />}>Add worker</Button>
        )}
      </div>

      <Card className="overflow-x-auto">
        {workers.length === 0 ? (
          <EmptyState title="No workers yet" action={isAdmin && <Button variant="primary" onClick={openCreate}>Add your first worker</Button>}>
            Add the team here, then log overtime and bonuses and make payslips each month.
          </EmptyState>
        ) : (
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead className="bg-canvas/70">
              <tr className="text-xs text-ink-muted">
                <th className="px-5 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 text-right font-medium">Salary</th>
                <th className="px-4 py-2.5 text-right font-medium">Levy</th>
                <th className="px-4 py-2.5 font-medium">Bank account</th>
                <th className="px-4 py-2.5 font-medium">Work permit</th>
                <th className="px-4 py-2.5 font-medium">FIN</th>
                <th className="px-4 py-2.5 font-medium">Sunday OT</th>
                {isAdmin && <th className="w-24 px-4 py-2.5" />}
              </tr>
            </thead>
            <tbody>
              {workers.map(w => {
                const sunday = Number(w.sunday_ot_multiplier ?? 1.5)
                return (
                  <tr key={w.id} className="group border-t border-line/70 hover:bg-canvas/60">
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-2.5 text-sm font-medium text-ink">
                        <Avatar name={w.name} size="sm" />
                        {w.name}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-sm font-medium text-ink tabular-nums">{formatCurrency(w.basic_salary)}</td>
                    <td className="px-4 py-3 text-right text-sm text-ink-soft tabular-nums">{w.levy ? formatCurrency(w.levy) : '—'}</td>
                    <td className="px-4 py-3 text-sm text-ink-soft">{w.bank_account || '—'}</td>
                    <td className="px-4 py-3 font-mono text-[13px] text-ink-soft">{w.wp_number || '—'}</td>
                    <td className="px-4 py-3 font-mono text-[13px] text-ink-soft">{w.fin_no || '—'}</td>
                    <td className="px-4 py-3"><Badge tone={sunday >= 2 ? 'brand' : 'neutral'}>{sunday.toFixed(1)}×</Badge></td>
                    {isAdmin && (
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1 opacity-60 transition-opacity group-hover:opacity-100">
                          <button onClick={() => openEdit(w)} title={`Edit ${w.name}`} className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-surface-muted hover:text-ink"><IconEdit /></button>
                          <button onClick={() => handleDelete(w.id)} title={`Remove ${w.name}`} className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-bad-soft hover:text-bad"><IconTrash /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editWorker ? `Edit ${editWorker.name}` : 'Add a worker'}
        footer={
          <>
            <Button onClick={() => setShowModal(false)} disabled={loading}>Cancel</Button>
            <Button type="submit" form="worker-form" variant="primary" loading={loading}>{editWorker ? 'Save changes' : 'Add worker'}</Button>
          </>
        }
      >
        <form id="worker-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
          {error && <div role="alert" className="rounded-xl border border-bad/25 bg-bad-soft px-4 py-3 text-[13px] text-bad">{error}</div>}
          <Field label="Full name" required htmlFor="w-name">
            <Input id="w-name" required autoFocus value={form.name} onChange={set('name')} placeholder="e.g. Ahmad Razali" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Basic salary (SGD)" required htmlFor="w-salary">
              <Input id="w-salary" type="number" step="0.01" min="0" required value={form.basic_salary} onChange={set('basic_salary')} placeholder="2000" />
            </Field>
            <Field label="Levy (SGD)" htmlFor="w-levy">
              <Input id="w-levy" type="number" step="0.01" min="0" value={form.levy} onChange={set('levy')} placeholder="300" />
            </Field>
          </div>
          <Field label="Bank account" htmlFor="w-bank">
            <Input id="w-bank" value={form.bank_account} onChange={set('bank_account')} placeholder="e.g. POSB 123-45678-9" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Work permit no." htmlFor="w-wp">
              <Input id="w-wp" value={form.wp_number} onChange={set('wp_number')} />
            </Field>
            <Field label="FIN" htmlFor="w-fin">
              <Input id="w-fin" value={form.fin_no} onChange={set('fin_no')} placeholder="e.g. G1234567X" />
            </Field>
          </div>
          <Field label="Sunday overtime rate" htmlFor="w-sunday">
            <div className="flex gap-2">
              <Select
                id="w-sunday"
                value={isPreset ? (Number(form.sunday_ot_multiplier) === 2 ? '2.0' : '1.5') : 'custom'}
                onChange={e => setForm(f => ({ ...f, sunday_ot_multiplier: e.target.value !== 'custom' ? e.target.value : '2.5' }))}
                className="flex-1"
              >
                <option value="1.5">Normal rate (1.5×)</option>
                <option value="2.0">Double (2.0×)</option>
                <option value="custom">Something else</option>
              </Select>
              {!isPreset && (
                <div className="flex items-center gap-1">
                  <Input type="number" step="0.1" min="1" max="5" aria-label="Custom multiplier" className="w-20 text-center" value={form.sunday_ot_multiplier} onChange={set('sunday_ot_multiplier')} />
                  <span className="text-sm text-ink-muted">×</span>
                </div>
              )}
            </div>
          </Field>
        </form>
      </Modal>

      <Modal
        open={!!confirmDialog?.isOpen}
        onClose={() => setConfirmDialog(null)}
        size="sm"
        tone="danger"
        title="Remove this worker?"
        description="Their past payslips are kept. They just won't appear for new months."
        footer={
          <>
            <Button onClick={() => setConfirmDialog(null)}>Keep</Button>
            <Button variant="danger" onClick={() => confirmDialog?.onConfirm()}>Remove worker</Button>
          </>
        }
      />
    </>
  )
})

export default WorkersTab
