/**
 * app/services/salaryService.ts
 *
 * Server-only domain service for the Salary page.
 *
 * A month's pay is worked out from what was logged (overtime, leave, MC,
 * bonuses, deductions) every time it's read, so there is nothing to
 * "recalculate". Approving a worker's pay saves it as a payslip, which then
 * never changes unless it's reopened.
 */

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { todayInBusinessTz } from '@/lib/appointments'
import { FIRST_MONTH, STANDARD_WORKING_DAYS, calculatePay, cents, monthKey, payRateFor, progressOf, type PayRate, type Payslip } from '@/lib/payslip'
import { isSunday, type TimeOffKind } from '@/lib/timeOff'

type Supabase = Awaited<ReturnType<typeof createClient>>
type Result = { error: string } | { success: true }

export interface Worker {
  id: string
  name: string
  wp_number: string
  basic_salary: number
  bank_account: string
  fin_no: string
  levy: number
  sunday_ot_multiplier: number
  is_active: boolean
  start_date: string | null
  created_at: string
}
export interface OtEntry { id: string; worker_id: string; entry_date: string; hours: number; notes: string }
export interface TimeOffEntry { id: string; worker_id: string; kind: TimeOffKind; entry_date: string; days: number; notes: string }
export type PayItemKind = 'bonus' | 'deduction'
export interface PayItem { id: string; worker_id: string; entry_date: string; amount: number; notes: string }
export interface PayslipVersion { id: string; worker_id: string | null; reason: string; created_at: string; total: string }

export interface PayrollMonth {
  month: number
  year: number
  /** Everyone, including people who have left, for names on old records. */
  workers: Worker[]
  rates: PayRate[]
  payslips: Payslip[]
  ot: OtEntry[]
  timeOff: TimeOffEntry[]
  bonuses: PayItem[]
  deductions: PayItem[]
  versions: PayslipVersion[]
  /** The month before's total, once all of it was approved. */
  previousTotal: number | null
  /** Earlier months with something still to do. */
  unfinished: { month: number; year: number }[]
}
export type PayrollMonthResult = PayrollMonth | { error: string; needsDatabaseUpdate?: boolean }

const PAY_ITEM_TABLE: Record<PayItemKind, string> = { bonus: 'bonus_entries', deduction: 'deduction_entries' }

const done = (error: { message: string } | null): Result => {
  if (error) return { error: error.message }
  revalidatePath('/dashboard/salary')
  return { success: true }
}

/** First day of the month, and of the one after it. */
function monthRange(month: number, year: number) {
  return { start: `${monthKey(month, year)}-01`, end: month === 12 ? `${monthKey(1, year + 1)}-01` : `${monthKey(month + 1, year)}-01` }
}

/** Database updates are applied by hand, so the app can briefly be ahead of them. */
const isMissingFromDatabase = (error: { code?: string } | null) => ['PGRST205', 'PGRST204', 'PGRST202', '42P01', '42703'].includes(error?.code ?? '')

// ── A month ───────────────────────────────────────────────────────────────────

/** One worker's pay for the month, worked out from what's logged. */
function draftPayslip(w: Worker, month: number, year: number, workingDays: number, data: Pick<PayrollMonth, 'rates' | 'ot' | 'timeOff' | 'bonuses' | 'deductions'>): Payslip {
  const sum = <T extends { worker_id: string }>(rows: T[], value: (row: T) => number) =>
    rows.reduce((total, row) => (row.worker_id === w.id ? total + value(row) : total), 0)

  const { basic, sundayMultiplier } = payRateFor(w, data.rates, month, year)
  const leaveDays = sum(data.timeOff, e => (e.kind === 'leave' ? Number(e.days) : 0))
  const mcDays = sum(data.timeOff, e => (e.kind === 'mc' ? Number(e.days) : 0))
  const weekdayOtHours = sum(data.ot, e => (isSunday(e.entry_date) ? 0 : Number(e.hours)))
  const sundayOtHours = sum(data.ot, e => (isSunday(e.entry_date) ? Number(e.hours) : 0))
  const bonus = cents(sum(data.bonuses, e => Number(e.amount)))
  const deductions = cents(sum(data.deductions, e => Number(e.amount)))
  const pay = calculatePay({ fullBasic: basic, workingDays, leaveDays, mcDays, weekdayOtHours, sundayOtHours, sundayMultiplier, bonus, deductions })

  return {
    id: null,
    worker_id: w.id,
    month,
    year,
    worker_name: w.name,
    wp_number: w.wp_number ?? '',
    bank_account: w.bank_account ?? '',
    working_days: workingDays,
    full_basic_salary: basic,
    basic_salary: pay.finalBasic,
    leave_days: leaveDays,
    mc_days: mcDays,
    ot_per_hour: pay.otPerHour,
    additional_3hr_ot: pay.builtInOtHours,
    additional_ot: pay.extraOtHours,
    total_ot: pay.totalOtHours,
    total_ot_amount: pay.otAmount,
    weekday_ot_hours: cents(weekdayOtHours),
    weekday_ot_amount: pay.weekdayOtAmount,
    sunday_ot_hours: cents(sundayOtHours),
    sunday_ot_multiplier: sundayMultiplier,
    sunday_ot_amount: pay.sundayOtAmount,
    total_bonus: bonus,
    total_deductions: deductions,
    total_salary: pay.total,
    approved_at: null,
    paid_on: null,
    signed_at: null,
  }
}

async function loadMonth(supabase: Supabase, month: number, year: number): Promise<PayrollMonthResult> {
  const { start, end } = monthRange(month, year)
  const inMonth = (table: string) =>
    supabase.from(table).select('*').gte('entry_date', start).lt('entry_date', end).order('entry_date', { ascending: true })

  const results = await Promise.all([
    supabase.from('workers').select('*').order('name', { ascending: true }),
    supabase.from('worker_pay_rates').select('worker_id, from_month, basic_salary, sunday_ot_multiplier'),
    supabase.from('salary_payslips').select('*').eq('month', month).eq('year', year),
    inMonth('ot_entries'),
    inMonth('time_off_entries'),
    inMonth('bonus_entries'),
    inMonth('deduction_entries'),
    supabase.from('payslip_versions').select('id, worker_id, reason, created_at, total:payslip->>total_salary').eq('month', month).eq('year', year).order('created_at', { ascending: false }),
    supabase.from('salary_payslips').select('month, year, total_salary, approved_at, paid_on, signed_at').gte('year', year - 1),
  ])
  const failed = results.find(r => r.error)?.error
  if (failed) return { error: failed.message, needsDatabaseUpdate: isMissingFromDatabase(failed) }

  const [workers, rates, saved, ot, timeOff, bonuses, deductions, versions, recent] = results.map(r => r.data ?? []) as [
    Worker[], PayRate[], Payslip[], OtEntry[], TimeOffEntry[], PayItem[], PayItem[], PayslipVersion[],
    Pick<Payslip, 'month' | 'year' | 'total_salary' | 'approved_at' | 'paid_on' | 'signed_at'>[],
  ]
  const logged = { rates, ot, timeOff, bonuses, deductions }

  const savedByWorker = new Map(saved.map(p => [p.worker_id, p]))
  const approved = saved.filter(p => progressOf(p).approved)
  const settled = new Set(approved.map(p => p.worker_id))
  const hasEntries = new Set([...ot, ...timeOff, ...bonuses, ...deductions].map(e => e.worker_id))

  // Someone who has left, or hadn't started yet, only appears if there's something to pay.
  const key = monthKey(month, year)
  const drafts = workers
    .filter(w => !settled.has(w.id))
    .filter(w => savedByWorker.has(w.id) || hasEntries.has(w.id) || (w.is_active && (w.start_date ?? w.created_at).slice(0, 7) <= key))
    .map(w => {
      // Unapproved rows are only kept for their number of working days.
      const row = savedByWorker.get(w.id)
      return { ...draftPayslip(w, month, year, Number(row?.working_days ?? STANDARD_WORKING_DAYS), logged), id: row?.id ?? null }
    })

  // Earlier months to go back to: anything unapproved, unpaid or unsigned, or
  // last month if nobody has started on it.
  const today = todayInBusinessTz().slice(0, 7)
  const [thisYear, thisMonth] = today.split('-').map(Number)
  const lastMonth = thisMonth === 1 ? monthKey(12, thisYear - 1) : monthKey(thisMonth - 1, thisYear)
  const open = new Set(recent.filter(p => progressOf(p).next !== 'done').map(p => monthKey(p.month, p.year)))
  const wasEmployed = workers.some(w => w.is_active && (w.start_date ?? w.created_at).slice(0, 7) <= lastMonth)
  if (wasEmployed && !recent.some(p => monthKey(p.month, p.year) === lastMonth)) open.add(lastMonth)
  const unfinished = [...open].filter(k => k < today && k !== key).sort().map(k => ({ year: Number(k.slice(0, 4)), month: Number(k.slice(5)) }))

  const before = recent.filter(p => (month === 1 ? p.month === 12 && p.year === year - 1 : p.month === month - 1 && p.year === year))
  const previousTotal = before.length && before.every(p => progressOf(p).approved) ? cents(before.reduce((s, p) => s + Number(p.total_salary), 0)) : null

  return {
    month,
    year,
    workers,
    ...logged,
    payslips: [...approved, ...drafts].sort((a, b) => a.worker_name.localeCompare(b.worker_name)),
    versions,
    previousTotal,
    unfinished,
  }
}

export async function getPayrollMonth(month: number, year: number): Promise<PayrollMonthResult> {
  if (!(month >= 1 && month <= 12) || !(year >= 2020 && year <= 2100)) return { error: 'That month isn’t valid.' }
  return loadMonth(await createClient(), month, year)
}

/** Leave and MC for the whole year, for the year view. */
export async function getTimeOffYear(year: number): Promise<{ error: string } | { entries: Pick<TimeOffEntry, 'worker_id' | 'kind' | 'entry_date' | 'days'>[] }> {
  const supabase = await createClient()
  const entries: Pick<TimeOffEntry, 'worker_id' | 'kind' | 'entry_date' | 'days'>[] = []
  const page = 1000 // the most the database returns at once
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from('time_off_entries')
      .select('worker_id, kind, entry_date, days')
      .gte('entry_date', `${year}-01-01`)
      .lt('entry_date', `${year + 1}-01-01`)
      .order('id')
      .range(from, from + page - 1)
    if (error) return { error: error.message }
    entries.push(...(data as typeof entries))
    if (data.length < page) return { entries }
  }
}

// ── Overtime, leave and MC ────────────────────────────────────────────────────

/** What a day should hold. A part that's left out stays as it is. */
export type DayChange = { worker_id: string; date: string; ot_hours?: number; leave?: number; mc?: number; note?: string }

/** Saves all of the days or none; the checks live in the database function. */
export async function saveDays(days: DayChange[]): Promise<Result> {
  if (!days.length) return { success: true }
  const supabase = await createClient()
  const { error } = await supabase.rpc('save_salary_days', { p_days: days })
  return done(error)
}

// ── Bonuses and deductions ────────────────────────────────────────────────────

/** Approved pay is final, so nothing may be added to or taken from its month. */
async function whyLocked(supabase: Supabase, workerIds: string[], date: string): Promise<string | null> {
  const [year, month] = date.split('-').map(Number)
  const { data, error } = await supabase
    .from('salary_payslips')
    .select('worker_name, approved_at, paid_on, signed_at')
    .eq('month', month)
    .eq('year', year)
    .in('worker_id', workerIds)
  if (error) return error.message
  const names = data.filter(p => progressOf(p).approved).map(p => p.worker_name)
  return names.length ? `Already approved for that month: ${names.join(', ')}. Reopen it first to make changes.` : null
}

export async function addPayItems(kind: PayItemKind, items: { worker_id: string; amount: number }[], date: string, notes: string, userId: string): Promise<Result> {
  if (!PAY_ITEM_TABLE[kind]) return { error: 'Choose a bonus or a deduction.' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Please pick a date.' }
  if (!items.length || items.some(i => !(i.amount > 0))) return { error: 'Enter an amount above zero.' }

  const supabase = await createClient()
  const locked = await whyLocked(supabase, items.map(i => i.worker_id), date)
  if (locked) return { error: locked }
  const { error } = await supabase
    .from(PAY_ITEM_TABLE[kind])
    .insert(items.map(i => ({ worker_id: i.worker_id, amount: cents(i.amount), entry_date: date, notes, created_by: userId })))
  return done(error)
}

export async function deletePayItem(kind: PayItemKind, id: string): Promise<Result> {
  const supabase = await createClient()
  const table = PAY_ITEM_TABLE[kind]
  const { data: item } = await supabase.from(table).select('worker_id, entry_date').eq('id', id).maybeSingle()
  if (!item) return { error: 'It has already been removed.' }
  const locked = await whyLocked(supabase, [item.worker_id], item.entry_date)
  if (locked) return { error: locked }
  const { data, error } = await supabase.from(table).delete().eq('id', id).select('id')
  // A delete the database refuses comes back as no rows rather than an error.
  if (!error && !data.length) return { error: 'Only an admin or the person who added it can remove this.' }
  return done(error)
}

// ── Payslips ──────────────────────────────────────────────────────────────────

/** Everything on a draft except its id, ready to save. */
function toRow(p: Payslip) {
  const row: Partial<Payslip> = { ...p }
  delete row.id
  delete row.signature_data
  return row
}

/**
 * Saves these workers' pay as final. `total` is what the approver saw: if
 * someone has logged something since, nothing is approved and they look again.
 */
export async function approvePayslips(month: number, year: number, seen: { worker_id: string; total: number }[]): Promise<Result> {
  const supabase = await createClient()
  const data = await loadMonth(supabase, month, year)
  if ('error' in data) return { error: data.error }

  const rows: Payslip[] = []
  const changed: string[] = []
  for (const { worker_id, total } of seen) {
    const p = data.payslips.find(x => x.worker_id === worker_id)
    if (!p || progressOf(p).approved) continue
    if (Math.abs(p.total_salary - total) >= 0.005) changed.push(p.worker_name)
    if (p.total_salary < 0) return { error: `${p.worker_name}'s deductions are more than their pay. Lower them first.` }
    rows.push(p)
  }
  if (changed.length) return { error: `Pay has just changed for ${changed.join(', ')}. Check the new amount, then approve again.` }
  if (!rows.length) return { error: 'These are already approved.' }

  const approved_at = new Date().toISOString()
  const { error } = await supabase.from('salary_payslips').upsert(rows.map(p => ({ ...toRow(p), approved_at })), { onConflict: 'worker_id,month,year' })
  return done(error)
}

/** For someone who joined or left partway: fewer days, so less basic and less daily overtime. */
export async function setWorkingDays(workerId: string, month: number, year: number, days: number): Promise<Result> {
  if (!Number.isInteger(days) || days < 1 || days > 31) return { error: 'Enter a whole number of days from 1 to 31.' }
  const supabase = await createClient()
  const data = await loadMonth(supabase, month, year)
  if ('error' in data) return { error: data.error }
  const worker = data.workers.find(w => w.id === workerId)
  const current = data.payslips.find(p => p.worker_id === workerId)
  if (!worker || !current) return { error: 'That worker isn’t on this month’s payroll.' }
  if (progressOf(current).approved) return { error: 'This payslip is approved. Reopen it first.' }
  const { error } = await supabase
    .from('salary_payslips')
    .upsert(toRow(draftPayslip(worker, month, year, days, data)), { onConflict: 'worker_id,month,year' })
  return done(error)
}

/** `paidOn` null undoes it. */
export async function setPaid(ids: string[], paidOn: string | null): Promise<Result> {
  if (paidOn !== null && !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) return { error: 'Please pick the payment date.' }
  const supabase = await createClient()
  const { data, error } = await supabase.from('salary_payslips').update({ paid_on: paidOn }).in('id', ids).not('approved_at', 'is', null).select('id')
  if (!error && data.length < ids.length) return { error: 'Some of these aren’t approved any more. Check the list and try again.' }
  return done(error)
}

export async function signPayslip(id: string, signatureData: string): Promise<Result> {
  if (!signatureData.startsWith('data:image/')) return { error: 'The signature didn’t come through. Please sign again.' }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('salary_payslips')
    .update({ signed_at: new Date().toISOString(), signature_data: signatureData })
    .eq('id', id)
    .is('signed_at', null)
    .not('approved_at', 'is', null)
    .select('id')
  if (!error && !data.length) return { error: 'This payslip is already signed, or isn’t approved yet.' }
  return done(error)
}

/** Back to a draft for a correction. A copy of the approved payslip is kept. */
export async function reopenPayslip(id: string, reason: string): Promise<Result> {
  const supabase = await createClient()
  const { error } = await supabase.rpc('reopen_payslip', { p_id: id, p_reason: reason })
  return done(error)
}

// ── Workers ───────────────────────────────────────────────────────────────────

export type WorkerDetails = { name: string; wp_number: string; bank_account: string; fin_no: string; levy: number; start_date: string | null }
export type WorkerPay = { basic_salary: number; sunday_ot_multiplier: number }

export async function createWorker(details: WorkerDetails, pay: WorkerPay): Promise<Result> {
  const supabase = await createClient()
  const { error } = await supabase.from('workers').insert([{ ...details, ...pay }])
  return done(error)
}

/** `pay` applies from `fromMonth` ("2027-01"); earlier months keep the old figures. */
export async function updateWorker(id: string, details: WorkerDetails, pay?: WorkerPay & { fromMonth: string }): Promise<Result> {
  const supabase = await createClient()
  const update: Partial<Worker> & { updated_at: string } = { ...details, updated_at: new Date().toISOString() }

  if (pay) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(pay.fromMonth)) return { error: 'Choose the month the new pay starts.' }
    const [{ data: worker, error: workerError }, { data: rates, error: ratesError }] = await Promise.all([
      supabase.from('workers').select('id, basic_salary, sunday_ot_multiplier').eq('id', id).single(),
      supabase.from('worker_pay_rates').select('worker_id, from_month, basic_salary, sunday_ot_multiplier').eq('worker_id', id),
    ])
    if (workerError || ratesError) return { error: (workerError ?? ratesError)!.message }

    const change: PayRate = { worker_id: id, from_month: `${pay.fromMonth}-01`, basic_salary: pay.basic_salary, sunday_ot_multiplier: pay.sunday_ot_multiplier }
    // The first change also records what the pay was until now.
    const first: PayRate[] = rates.length ? [] : [{ worker_id: id, from_month: FIRST_MONTH, basic_salary: Number(worker.basic_salary), sunday_ot_multiplier: Number(worker.sunday_ot_multiplier) }]
    const { error } = await supabase.from('worker_pay_rates').upsert([...first, change], { onConflict: 'worker_id,from_month' })
    if (error) return { error: error.message }

    // The worker's own record holds what they earn today.
    const [year, month] = todayInBusinessTz().split('-').map(Number)
    const now = payRateFor(worker, [...(rates as PayRate[]).filter(r => r.from_month !== change.from_month), ...first, change], month, year)
    update.basic_salary = now.basic
    update.sunday_ot_multiplier = now.sundayMultiplier
  }

  const { error } = await supabase.from('workers').update(update).eq('id', id)
  return done(error)
}

/** Kept on record for past payslips; just not on the payroll any more. */
export async function setWorkerActive(id: string, active: boolean): Promise<Result> {
  const supabase = await createClient()
  const { error } = await supabase.from('workers').update({ is_active: active, updated_at: new Date().toISOString() }).eq('id', id)
  return done(error)
}
