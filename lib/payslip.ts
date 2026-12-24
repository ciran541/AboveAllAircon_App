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
}

const cents = (n: number) => Math.round(n * 100) / 100

export function calculatePay(input: PayInput) {
  const { fullBasic, workingDays, leaveDays, mcDays, weekdayOtHours, sundayOtHours, sundayMultiplier, bonus } = input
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
    total: cents(finalBasic + otAmount + bonus),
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
