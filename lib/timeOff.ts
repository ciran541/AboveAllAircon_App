/**
 * lib/timeOff.ts — leave and MC, kept as one entry per day (a full or a half).
 *
 * The working week is Monday to Saturday, the same 26-day month pay is based
 * on, so Sundays never count. Dates are "2026-12-07" strings throughout.
 */

export type TimeOffKind = 'leave' | 'mc'

export const TIME_OFF_LABEL: Record<TimeOffKind, string> = { leave: 'Leave', mc: 'MC' }

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)

export const isSunday = (iso: string) => utc(iso).getUTCDay() === 0

/** Every date from one to the other, both included. Empty when they're missing or the wrong way round. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = []
  if (!from || !to || isNaN(utc(from).getTime()) || isNaN(utc(to).getTime())) return out
  for (const day = utc(from); day <= utc(to) && out.length < 400; day.setUTCDate(day.getUTCDate() + 1)) out.push(day.toISOString().slice(0, 10))
  return out
}

export const workingDates = (from: string, to: string) => datesBetween(from, to).filter(d => !isSunday(d))

export function monthDates(month: number, year: number): string[] {
  const start = `${year}-${String(month).padStart(2, '0')}`
  return datesBetween(`${start}-01`, `${start}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}`)
}

/** "Mon, 7 Dec" */
export const formatDay = (iso: string) =>
  utc(iso).toLocaleDateString('en-SG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

/** 1 → "1 day", 2.5 → "2.5 days". */
export const formatDays = (n: number) => `${Number(n.toFixed(1))} ${n > 0 && n <= 1 ? 'day' : 'days'}`
