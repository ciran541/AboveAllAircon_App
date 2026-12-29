/**
 * lib/payslip.ts — how a month's pay is worked out.
 *
 * A full month is 26 working days (Mon–Sat), each with 3 hours of built-in
 * overtime. Leave takes away the day's basic pay and its 3 hours; MC takes
 * away the 3 hours only.
 */

export const STANDARD_WORKING_DAYS = 26
export const DAILY_OT_HOURS = 3
const HOURS_PER_DAY = 8
const WEEKDAY_OT_RATE = 1.5

export type PayInput = {
  /** The worker's normal monthly basic, before anything is taken off. */
  fullBasic: number
  /** Below 26 only for someone who wasn't employed for the whole month. */
  workingDays: number
  leaveDays: number
  mcDays: number
  weekdayOtHours: number
  sundayOtHours: number
  sundayMultiplier: number
  bonus: number
  /** Advances and anything else held back. */
  deductions: number
}

export const cents = (n: number) => Math.round(n * 100) / 100

export function calculatePay(input: PayInput) {
  const { fullBasic, workingDays, leaveDays, mcDays, weekdayOtHours, sundayOtHours, sundayMultiplier, bonus, deductions } = input
  const hourly = fullBasic / STANDARD_WORKING_DAYS / HOURS_PER_DAY
  const otPerHour = hourly * WEEKDAY_OT_RATE

  const paidDays = Math.max(0, workingDays - leaveDays)
  const daysAtWork = Math.max(0, paidDays - mcDays)

  const finalBasic = fullBasic * (paidDays / STANDARD_WORKING_DAYS)
  const builtInOtHours = daysAtWork * DAILY_OT_HOURS
  const weekdayOtAmount = weekdayOtHours * otPerHour
  const sundayOtAmount = sundayOtHours * hourly * sundayMultiplier
  const otAmount = builtInOtHours * otPerHour + weekdayOtAmount + sundayOtAmount

  return {
    finalBasic: cents(finalBasic),
    otPerHour: cents(otPerHour),
    builtInOtHours,
    extraOtHours: weekdayOtHours + sundayOtHours,
    totalOtHours: builtInOtHours + weekdayOtHours + sundayOtHours,
    weekdayOtAmount: cents(weekdayOtAmount),
    sundayOtAmount: cents(sundayOtAmount),
    otAmount: cents(otAmount),
    total: cents(finalBasic + otAmount + bonus - deductions),
  }
}

/**
 * The normal monthly basic behind a saved payslip. Payslips made before leave
 * was tracked only kept the pro-rated figure, so theirs is worked back.
 */
export function fullBasicOf(p: { full_basic_salary?: number | string | null; basic_salary: number | string; working_days: number | string }): number {
  if (p.full_basic_salary != null) return Number(p.full_basic_salary)
  const days = Number(p.working_days)
  return days > 0 ? cents((Number(p.basic_salary) * STANDARD_WORKING_DAYS) / days) : Number(p.basic_salary)
}

/** 78 → "78h", 76.5 → "76.5h". */
export const formatHours = (n: number) => `${Number(n.toFixed(1))}h`

// ── Pay changes ──────────────────────────────────────────────────────────────

/** A worker's pay from a month onwards ("2027-01-01"). */
export type PayRate = { worker_id: string; from_month: string; basic_salary: number; sunday_ot_multiplier: number }

/** Stands for "since they joined", for the pay before the first recorded change. */
export const FIRST_MONTH = '2000-01-01'

export const monthKey = (month: number, year: number) => `${year}-${String(month).padStart(2, '0')}`

/** What a worker earned in a given month; the worker's own figures if their pay never changed. */
export function payRateFor(
  worker: { id: string; basic_salary: number | string; sunday_ot_multiplier?: number | string | null },
  rates: PayRate[],
  month: number,
  year: number
): { basic: number; sundayMultiplier: number } {
  const key = monthKey(month, year)
  const rate = rates
    .filter(r => r.worker_id === worker.id && r.from_month.slice(0, 7) <= key)
    .sort((a, b) => b.from_month.localeCompare(a.from_month))[0]
  const from = rate ?? worker
  return { basic: Number(from.basic_salary), sundayMultiplier: Number(from.sunday_ot_multiplier ?? 1.5) }
}

// ── Where a payslip has got to ───────────────────────────────────────────────

/** A payslip as the screens use it. Drafts are worked out on the spot, so most have no id. */
export interface Payslip {
  id: string | null
  worker_id: string | null
  month: number
  year: number
  worker_name: string
  wp_number: string
  bank_account: string
  working_days: number
  full_basic_salary: number | null
  /** The basic actually paid, after leave. */
  basic_salary: number
  leave_days: number
  mc_days: number
  ot_per_hour: number
  additional_3hr_ot: number
  additional_ot: number
  total_ot: number
  total_ot_amount: number
  weekday_ot_hours: number
  weekday_ot_amount: number
  sunday_ot_hours: number
  sunday_ot_multiplier: number
  sunday_ot_amount: number
  total_bonus: number
  total_deductions: number
  total_salary: number
  approved_at: string | null
  paid_on: string | null
  signed_at: string | null
  signature_data?: string | null
}

export type NextStep = 'approve' | 'pay' | 'sign' | 'done'

/** Approve, then pay, then the worker signs for the money. */
export function progressOf(p: Pick<Payslip, 'approved_at' | 'paid_on' | 'signed_at'>) {
  // Payslips signed before approving existed: the signature says the pay was received.
  const signedBefore = !!p.signed_at && !p.approved_at
  const approved = !!p.approved_at || signedBefore
  const paid = !!p.paid_on || signedBefore
  const signed = !!p.signed_at
  const next: NextStep = !approved ? 'approve' : !paid ? 'pay' : !signed ? 'sign' : 'done'
  return { approved, paid, signed, next }
}

// ── Explaining a payslip ─────────────────────────────────────────────────────

export type PayLine = { label: string; hint?: string; amount: number }

const dollars = (n: number) => `$${n.toFixed(2)}`
const days = (n: number) => `${Number(n.toFixed(1))} ${n > 0 && n <= 1 ? 'day' : 'days'}`

/** Basic and overtime in plain words, for the payslip and the screen. Bonuses and deductions are listed separately. */
export function payLines(p: Payslip): PayLine[] {
  const full = fullBasicOf(p)
  const basic = Number(p.basic_salary)
  const leave = Number(p.leave_days ?? 0)
  const mc = Number(p.mc_days ?? 0)
  const missed = STANDARD_WORKING_DAYS - Number(p.working_days)
  const rate = dollars(Number(p.ot_per_hour))
  const lines: PayLine[] = [{ label: 'Basic salary', amount: full }]

  if (Math.abs(full - basic) >= 0.005) {
    const why = [missed > 0 && `${days(missed)} not employed`, leave > 0 && `${days(leave)} leave`].filter(Boolean).join(' + ')
    lines.push({ label: why ? `Less ${why}` : `For ${p.working_days} working days`, hint: `Finalised basic ${dollars(basic)}`, amount: cents(basic - full) })
  }

  const weekday = Number(p.weekday_ot_hours ?? 0)
  const sunday = Number(p.sunday_ot_hours ?? 0)
  const builtIn = Number(p.additional_3hr_ot)
  const extra = Number(p.additional_ot)
  // Payslips from before Sundays were tracked only have one overtime figure.
  if (Math.abs(weekday + sunday - extra) >= 0.01) {
    lines.push({ label: 'Overtime', hint: `${formatHours(Number(p.total_ot))}, ${formatHours(builtIn)} of it daily overtime, at ${rate}`, amount: Number(p.total_ot_amount) })
    return lines
  }
  const off = [leave > 0 && `${days(leave)} leave`, mc > 0 && `${days(mc)} MC`].filter(Boolean).join(' and ')
  // The daily part is whatever isn't extra, so the lines always add up.
  lines.push({
    label: 'Daily overtime',
    hint: `${formatHours(builtIn)} at ${rate} (${DAILY_OT_HOURS}h a day${off ? `, not for ${off}` : ''})`,
    amount: cents(Number(p.total_ot_amount) - Number(p.weekday_ot_amount) - Number(p.sunday_ot_amount)),
  })
  if (weekday) lines.push({ label: 'Extra overtime', hint: `${formatHours(weekday)} at ${rate}`, amount: Number(p.weekday_ot_amount) })
  if (sunday) lines.push({ label: 'Sunday overtime', hint: `${formatHours(sunday)} at ${dollars((full / STANDARD_WORKING_DAYS / HOURS_PER_DAY) * Number(p.sunday_ot_multiplier))} (${Number(p.sunday_ot_multiplier)}×)`, amount: Number(p.sunday_ot_amount) })
  return lines
}
