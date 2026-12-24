/**
 * app/services/salaryService.ts
 *
 * Server-only domain service for salary module.
 * All direct Supabase mutations for workers, OT entries, bonus entries, leave/MC, and payslips live here.
 */

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { STANDARD_WORKING_DAYS, calculatePay } from '@/lib/payslip'
import { timeOffProblem, type TimeOffKind } from '@/lib/timeOff'

type Supabase = Awaited<ReturnType<typeof createClient>>

/** First day of the month, and of the one after it. */
function monthRange(month: number, year: number) {
  const iso = (m: number, y: number) => `${y}-${String(m).padStart(2, '0')}-01`
  return { start: iso(month, year), end: month === 12 ? iso(1, year + 1) : iso(month + 1, year) }
}

/** The leave/MC migration is applied by hand, so the app may briefly be ahead of it. */
const isMissingTable = (error: { code?: string } | null) => error?.code === 'PGRST205' || error?.code === '42P01'

function invalidateSalaryCaches() {
  revalidatePath('/dashboard/salary')
}

// ── Workers ───────────────────────────────────────────────────────────────────

export async function getWorkers() {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('workers')
    .select('*')
    .eq('is_active', true)
    .order('name', { ascending: true })

  if (error) return { error: error.message, workers: [] }
  return { workers: data ?? [] }
}

export async function createWorker(worker: {
  name: string
  wp_number?: string
  basic_salary: number
  bank_account?: string
  fin_no?: string
  levy?: number
  sunday_ot_multiplier?: number
}) {
  const supabase = await createClient()
  const insertPayload: Record<string, any> = {
    name: worker.name,
    wp_number: worker.wp_number ?? '',
    basic_salary: worker.basic_salary,
    bank_account: worker.bank_account ?? '',
    fin_no: worker.fin_no ?? '',
    levy: worker.levy ?? 0,
    sunday_ot_multiplier: worker.sunday_ot_multiplier ?? 1.5,
  }

  let { data, error } = await supabase
    .from('workers')
    .insert([insertPayload])
    .select()
    .single()

  // Fallback if migration hasn't been run yet
  if (error && error.code === 'PGRST204') {
    delete insertPayload.sunday_ot_multiplier
    const retry = await supabase
      .from('workers')
      .insert([insertPayload])
      .select()
      .single()
    data = retry.data
    error = retry.error
  }

  if (error) return { error: error.message }
  invalidateSalaryCaches()
  return { worker: data }
}

export async function updateWorker(
  id: string,
  updates: Partial<{
    name: string
    wp_number: string
    basic_salary: number
    bank_account: string
    fin_no: string
    levy: number
    sunday_ot_multiplier: number
  }>
) {
  const supabase = await createClient()
  const updatePayload: Record<string, any> = { ...updates, updated_at: new Date().toISOString() }

  let { data, error } = await supabase
    .from('workers')
    .update(updatePayload)
    .eq('id', id)
    .select()
    .single()

  // Fallback if migration hasn't been run yet
  if (error && error.code === 'PGRST204') {
    delete updatePayload.sunday_ot_multiplier
    const retry = await supabase
      .from('workers')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single()
    data = retry.data
    error = retry.error
  }

  if (error) return { error: error.message }
  invalidateSalaryCaches()
  return { worker: data }
}

export async function deleteWorker(id: string) {
  const supabase = await createClient()
  // Soft-delete
  const { error } = await supabase
    .from('workers')
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (error) return { error: error.message }
  invalidateSalaryCaches()
  return { success: true }
}

// ── OT Entries ────────────────────────────────────────────────────────────────

export async function getOtEntries(month: number, year: number) {
  const supabase = await createClient()

  // Calculate date range for the month
  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const endMonth = month === 12 ? 1 : month + 1
  const endYear = month === 12 ? year + 1 : year
  const endDate = `${endYear}-${String(endMonth).padStart(2, '0')}-01`

  const { data, error } = await supabase
    .from('ot_entries')
    .select('*')
    .gte('entry_date', startDate)
    .lt('entry_date', endDate)
    .order('entry_date', { ascending: true })

  if (error) return { error: error.message, entries: [] }
  return { entries: data ?? [] }
}

export async function addOtEntry(entry: {
  worker_id: string
  entry_date: string
  hours: number
  notes?: string
}, userId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('ot_entries')
    .insert([{
      worker_id: entry.worker_id,
      entry_date: entry.entry_date,
      hours: entry.hours,
      notes: entry.notes ?? '',
      created_by: userId,
    }])
    .select()
    .single()

  if (error) return { error: error.message }
  invalidateSalaryCaches()
  return { entry: data }
}

export async function addBulkOtEntries(entries: Array<{
  worker_id: string
  entry_date: string
  hours: number
  notes?: string
}>, userId: string) {
  if (entries.length === 0) return { success: true }
  
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('ot_entries')
    .insert(entries.map(e => ({
      worker_id: e.worker_id,
      entry_date: e.entry_date,
      hours: e.hours,
      notes: e.notes ?? '',
      created_by: userId,
    })))
    .select()

  if (error) return { error: error.message }
  const sync = await syncPayslips(entries)
  invalidateSalaryCaches()
  return { entries: data, ...sync }
}

export async function deleteOtEntry(id: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('ot_entries')
    .delete()
    .eq('id', id)
    .select('worker_id, entry_date')

  return afterDelete(data, error)
}

// ── Bonus Entries ─────────────────────────────────────────────────────────────

export async function getBonusEntries(month: number, year: number) {
  const supabase = await createClient()

  const startDate = `${year}-${String(month).padStart(2, '0')}-01`
  const endMonth = month === 12 ? 1 : month + 1
  const endYear = month === 12 ? year + 1 : year
  const endDate = `${endYear}-${String(endMonth).padStart(2, '0')}-01`

  const { data, error } = await supabase
    .from('bonus_entries')
    .select('*')
    .gte('entry_date', startDate)
    .lt('entry_date', endDate)
    .order('entry_date', { ascending: true })

  if (error) return { error: error.message, entries: [] }
  return { entries: data ?? [] }
}

export async function addBonusEntry(entry: {
  worker_id: string
  entry_date: string
  amount: number
  notes?: string
}, userId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('bonus_entries')
    .insert([{
      worker_id: entry.worker_id,
      entry_date: entry.entry_date,
      amount: entry.amount,
      notes: entry.notes ?? '',
      created_by: userId,
    }])
    .select()
    .single()

  if (error) return { error: error.message }
  invalidateSalaryCaches()
  return { entry: data }
}

export async function addBulkBonusEntries(entries: Array<{
  worker_id: string
  entry_date: string
  amount: number
  notes?: string
}>, userId: string) {
  if (entries.length === 0) return { success: true }
  
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('bonus_entries')
    .insert(entries.map(e => ({
      worker_id: e.worker_id,
      entry_date: e.entry_date,
      amount: e.amount,
      notes: e.notes ?? '',
      created_by: userId,
    })))
    .select()

  if (error) return { error: error.message }
  const sync = await syncPayslips(entries)
  invalidateSalaryCaches()
  return { entries: data, ...sync }
}

export async function deleteBonusEntry(id: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('bonus_entries')
    .delete()
    .eq('id', id)
    .select('worker_id, entry_date')

  return afterDelete(data, error)
}

/** A delete the database refuses comes back as no rows rather than an error. */
async function afterDelete(rows: EntryRef[] | null, error: { message: string } | null) {
  if (error) return { error: error.message }
  if (!rows?.length) return { error: 'Only an admin or the person who added it can delete this.' }
  const sync = await syncPayslips(rows)
  invalidateSalaryCaches()
  return { success: true, ...sync }
}

// ── Leave and MC ──────────────────────────────────────────────────────────────

export async function getTimeOffEntries(month: number, year: number) {
  const supabase = await createClient()
  const { start, end } = monthRange(month, year)
  const { data, error } = await supabase
    .from('time_off_entries')
    .select('*')
    .gte('entry_date', start)
    .lt('entry_date', end)
    .order('entry_date', { ascending: true })

  if (isMissingTable(error)) return { entries: [] }
  if (error) return { error: error.message, entries: [] }
  return { entries: data ?? [] }
}

export async function addBulkTimeOffEntries(kind: TimeOffKind, entries: Array<{
  worker_id: string
  entry_date: string
  days: number
  notes?: string
}>, userId: string) {
  if (kind !== 'leave' && kind !== 'mc') return { error: 'Choose leave or MC.' }
  if (entries.length === 0) return { success: true }

  const supabase = await createClient()
  const workerIds = entries.map(e => e.worker_id)

  // Checked here rather than in the form: the date can be in a month the
  // screen hasn't loaded, or someone else may have just added the same day.
  const dates = entries.map(e => e.entry_date).sort()
  const from = `${dates[0].slice(0, 7)}-01`
  const [{ data: workers, error: workersError }, { data: existing, error: existingError }] = await Promise.all([
    supabase.from('workers').select('id, name').in('id', workerIds),
    supabase.from('time_off_entries').select('worker_id, entry_date, days').in('worker_id', workerIds).gte('entry_date', from),
  ])
  if (isMissingTable(existingError)) return { error: 'Leave and MC need a database update first. Please ask your admin.' }
  if (workersError || existingError) return { error: (workersError ?? existingError)!.message }

  for (const e of entries) {
    const own = (existing ?? []).filter(x => x.worker_id === e.worker_id).map(x => ({ entry_date: x.entry_date, days: Number(x.days) }))
    const problem = timeOffProblem(e, own)
    if (problem) return { error: `${workers?.find(w => w.id === e.worker_id)?.name ?? 'Worker'}: ${problem}` }
  }

  const { data, error } = await supabase
    .from('time_off_entries')
    .insert(entries.map(e => ({
      worker_id: e.worker_id,
      kind,
      entry_date: e.entry_date,
      days: e.days,
      notes: e.notes ?? '',
      created_by: userId,
    })))
    .select()

  if (error) return { error: error.message }
  const sync = await syncPayslips(entries)
  invalidateSalaryCaches()
  return { entries: data, ...sync }
}

export async function deleteTimeOffEntry(id: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('time_off_entries')
    .delete()
    .eq('id', id)
    .select('worker_id, entry_date')

  return afterDelete(data, error)
}

// ── Payslips ──────────────────────────────────────────────────────────────────

export async function getPayslips(month: number, year: number) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('salary_payslips')
    .select('*')
    .eq('month', month)
    .eq('year', year)
    .order('worker_name', { ascending: true })

  if (error) return { error: error.message, payslips: [] }
  return { payslips: data ?? [] }
}

/** Returns true if a YYYY-MM-DD date string falls on a Sunday. */
function isSunday(dateStr: string): boolean {
  // Parse as local date to avoid timezone shifts changing the day
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d).getDay() === 0
}

type MonthTotals = { weekdayOt: number; sundayOt: number; bonus: number; leave: number; mc: number }

/** Everything logged in a month, added up per worker. */
async function loadMonthTotals(supabase: Supabase, month: number, year: number): Promise<{ error: string } | { totalsFor: (workerId: string) => MonthTotals }> {
  const { start, end } = monthRange(month, year)
  const inMonth = (table: string) => supabase.from(table).select('*').gte('entry_date', start).lt('entry_date', end)
  const [ot, bonus, timeOff] = await Promise.all([inMonth('ot_entries'), inMonth('bonus_entries'), inMonth('time_off_entries')])
  const error = ot.error ?? bonus.error ?? (isMissingTable(timeOff.error) ? null : timeOff.error)
  if (error) return { error: error.message }

  const byWorker = new Map<string, MonthTotals>()
  const totalsFor = (workerId: string) => {
    let t = byWorker.get(workerId)
    if (!t) byWorker.set(workerId, (t = { weekdayOt: 0, sundayOt: 0, bonus: 0, leave: 0, mc: 0 }))
    return t
  }
  for (const e of ot.data ?? []) totalsFor(e.worker_id)[isSunday(e.entry_date) ? 'sundayOt' : 'weekdayOt'] += Number(e.hours)
  for (const e of bonus.data ?? []) totalsFor(e.worker_id).bonus += Number(e.amount)
  for (const e of timeOff.data ?? []) totalsFor(e.worker_id)[e.kind === 'mc' ? 'mc' : 'leave'] += Number(e.days)
  return { totalsFor }
}

/** A payslip row: the worker's details as they are now, and the month worked out. */
function buildPayslipRow(w: any, month: number, year: number, workingDays: number, t: MonthTotals) {
  const fullBasic = Number(w.basic_salary)
  const sundayMultiplier = Number(w.sunday_ot_multiplier ?? 1.5)
  const pay = calculatePay({
    fullBasic,
    workingDays,
    leaveDays: t.leave,
    mcDays: t.mc,
    weekdayOtHours: t.weekdayOt,
    sundayOtHours: t.sundayOt,
    sundayMultiplier,
    bonus: t.bonus,
  })
  const cents = (n: number) => Math.round(n * 100) / 100
  return {
    worker_id: w.id,
    month,
    year,
    worker_name: w.name,
    wp_number: w.wp_number ?? '',
    bank_account: w.bank_account ?? '',
    working_days: workingDays,
    // The basic actually paid; the normal monthly one is full_basic_salary.
    basic_salary: pay.finalBasic,
    full_basic_salary: fullBasic,
    leave_days: t.leave,
    mc_days: t.mc,
    ot_per_hour: pay.otPerHour,
    additional_3hr_ot: pay.builtInOtHours,
    additional_ot: pay.extraOtHours,
    total_ot: pay.totalOtHours,
    total_ot_amount: pay.otAmount,
    total_bonus: cents(t.bonus),
    total_salary: pay.total,
    weekday_ot_hours: cents(t.weekdayOt),
    weekday_ot_amount: pay.weekdayOtAmount,
    sunday_ot_hours: cents(t.sundayOt),
    sunday_ot_multiplier: sundayMultiplier,
    sunday_ot_amount: pay.sundayOtAmount,
  }
}
type PayslipRow = ReturnType<typeof buildPayslipRow>

/** Columns added by later migrations, newest first. */
const LATER_COLUMNS: (keyof PayslipRow)[][] = [
  ['full_basic_salary', 'leave_days', 'mc_days'],
  ['weekday_ot_hours', 'weekday_ot_amount', 'sunday_ot_hours', 'sunday_ot_multiplier', 'sunday_ot_amount'],
]

/** Saves payslip rows, leaving out columns whose migration hasn't been run yet. */
async function writePayslips<R extends { error: { code?: string; message: string } | null }>(
  rows: PayslipRow[],
  write: (rows: Partial<PayslipRow>[]) => PromiseLike<R>
): Promise<R> {
  let current: Partial<PayslipRow>[] = rows
  let result = await write(current)
  for (const columns of LATER_COLUMNS) {
    if (result.error?.code !== 'PGRST204') break
    // Never drop the reason someone's pay is lower.
    if (current.some(r => r.leave_days || r.mc_days)) break
    current = current.map(r => Object.fromEntries(Object.entries(r).filter(([k]) => !columns.includes(k as keyof PayslipRow))))
    result = await write(current)
  }
  return result
}

type EntryRef = { worker_id: string; entry_date: string }

/**
 * Brings unsigned payslips up to date after overtime, a bonus, leave or MC is
 * added or removed. Signed ones never change; their workers' names come back so
 * the screen can say so. Months without payslips have nothing to update.
 *
 * Updates in place, which staff are allowed to do, unlike making payslips.
 * The entry itself is already saved, so problems are returned separately.
 */
async function syncPayslips(entries: EntryRef[]) {
  const supabase = await createClient()
  const payslips: any[] = []
  const signed: string[] = []
  try {
    const workerIds = [...new Set(entries.map(e => e.worker_id))]
    const { data: workers, error: workersError } = await supabase.from('workers').select('*').in('id', workerIds)
    if (workersError) throw new Error(workersError.message)

    for (const key of new Set(entries.map(e => e.entry_date.slice(0, 7)))) {
      const [year, month] = key.split('-').map(Number)
      const affected = new Set(entries.filter(e => e.entry_date.startsWith(key)).map(e => e.worker_id))
      const { data: existing, error } = await supabase
        .from('salary_payslips')
        .select('id, worker_id, worker_name, working_days, signed_at')
        .eq('month', month)
        .eq('year', year)
        .in('worker_id', [...affected])
      if (error) throw new Error(error.message)

      signed.push(...(existing ?? []).filter(p => p.signed_at).map(p => p.worker_name))
      const open = (existing ?? []).filter(p => !p.signed_at)
      if (!open.length) continue

      const totals = await loadMonthTotals(supabase, month, year)
      if ('error' in totals) throw new Error(totals.error)

      await Promise.all(open.map(async p => {
        const worker = workers?.find(w => w.id === p.worker_id)
        if (!worker) return
        const row = buildPayslipRow(worker, month, year, Number(p.working_days), totals.totalsFor(worker.id))
        const { data, error } = await writePayslips([row], ([r]) =>
          supabase.from('salary_payslips').update(r).eq('id', p.id).is('signed_at', null).select().maybeSingle()
        )
        if (error) throw new Error(error.message)
        // Signed in the moment between reading and writing.
        if (data) payslips.push(data)
        else signed.push(p.worker_name)
      }))
    }
    return { payslips, signed }
  } catch (err) {
    console.error('[salary] payslips not updated:', err)
    return { payslips, signed, payslipError: err instanceof Error ? err.message : 'Unknown error' }
  }
}

/**
 * Core function: Creates monthly payslips for all active workers.
 * Snapshots worker data and calculates pay (see lib/payslip.ts).
 * Sunday OT entries use each worker's configured sunday_ot_multiplier;
 * weekday OT always uses 1.5×.
 *
 * workingDaysByWorker maps worker_id -> days employed that month. Workers not
 * in it keep the days on their current payslip, or get a full month.
 */
export async function createMonthlyPayslips(
  month: number,
  year: number,
  workingDaysByWorker: Record<string, number> = {}
) {
  const supabase = await createClient()

  // 1. Get all active workers
  const { data: workers, error: workersError } = await supabase
    .from('workers')
    .select('*')
    .eq('is_active', true)
    .order('name')

  if (workersError) return { error: workersError.message }
  if (!workers || workers.length === 0) return { error: 'No active workers found.' }

  // 2. Overtime, bonuses, leave and MC for the month
  const totals = await loadMonthTotals(supabase, month, year)
  if ('error' in totals) return { error: totals.error }

  // 3. Fetch existing payslips for the month
  const { data: existingPayslips, error: existingError } = await supabase
    .from('salary_payslips')
    .select('id, worker_id, working_days, signed_at')
    .eq('month', month)
    .eq('year', year)

  if (existingError) return { error: existingError.message }
  const existingByWorker = new Map((existingPayslips ?? []).map(p => [p.worker_id, p]))

  // 4. Build payslip rows (skipping workers with signed payslips)
  const payslipRows = workers
    .filter(w => !existingByWorker.get(w.id)?.signed_at)
    .map(w => {
      const workingDays = workingDaysByWorker[w.id] ?? Number(existingByWorker.get(w.id)?.working_days ?? STANDARD_WORKING_DAYS)
      return buildPayslipRow(w, month, year, workingDays, totals.totalsFor(w.id))
    })

  // 5. Delete existing UNSIGNED payslips for this month
  const unsignedPayslipIds = (existingPayslips ?? [])
    .filter(p => p.signed_at === null)
    .map(p => p.id)

  if (unsignedPayslipIds.length > 0) {
    await supabase
      .from('salary_payslips')
      .delete()
      .in('id', unsignedPayslipIds)
  }

  // 6. Insert new payslips
  if (payslipRows.length > 0) {
    const { error: insertError } = await writePayslips(payslipRows, rows =>
      supabase.from('salary_payslips').insert(rows)
    )

    if (insertError) return { error: insertError.message }
  }

  // Refetch all to return the updated list including preserved signed ones
  const { data: finalPayslips } = await supabase
    .from('salary_payslips')
    .select('*')
    .eq('month', month)
    .eq('year', year)
    .order('worker_name', { ascending: true })

  invalidateSalaryCaches()
  return { payslips: finalPayslips ?? [] }
}

export async function signPayslip(payslipId: string, signatureData?: string) {
  const supabase = await createClient()
  const updateData: Record<string, any> = { signed_at: new Date().toISOString() }
  if (signatureData) updateData.signature_data = signatureData

  const { data, error } = await supabase
    .from('salary_payslips')
    .update(updateData)
    .eq('id', payslipId)
    .select()
    .single()

  if (error) return { error: error.message }
  invalidateSalaryCaches()
  return { payslip: data }
}
