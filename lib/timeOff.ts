/**
 * lib/timeOff.ts — leave and MC, logged as a first day and a number of days.
 *
 * Days are counted Monday to Saturday, the same 26-day month pay is based on.
 * Public holidays aren't known here, so a stretch may really end a day later.
 */

export type TimeOffKind = 'leave' | 'mc'
export type TimeOff = { entry_date: string; days: number }

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)

/** The dates a stretch covers, and how much of each (0.5 for a half day). */
function spread({ entry_date, days }: TimeOff): { date: string; amount: number }[] {
  const out: { date: string; amount: number }[] = []
  const day = utc(entry_date)
  for (let left = days; left > 0; day.setUTCDate(day.getUTCDate() + 1)) {
    if (day.getUTCDay() === 0) continue
    out.push({ date: day.toISOString().slice(0, 10), amount: Math.min(1, left) })
    left -= 1
  }
  return out
}

/** Why this can't be added, or null. `existing` is the worker's leave and MC that month. */
export function timeOffProblem(entry: TimeOff, existing: TimeOff[]): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.entry_date) || isNaN(utc(entry.entry_date).getTime())) return 'Please pick a date.'
  if (!(entry.days > 0) || entry.days > 31 || entry.days * 2 !== Math.floor(entry.days * 2)) return 'Use whole or half days, like 1 or 0.5.'

  const month = entry.entry_date.slice(0, 7)
  const covered = spread(entry)
  const inMonth = covered.filter(c => c.date.startsWith(month)).length
  if (inMonth < covered.length) {
    // Each payslip is one month, so a stretch across two has to be split.
    return `Only ${inMonth} working ${inMonth === 1 ? 'day is' : 'days are'} left that month from this date. Add the rest from the 1st of the next month.`
  }

  const taken = new Map<string, number>()
  for (const c of existing.flatMap(spread)) taken.set(c.date, (taken.get(c.date) ?? 0) + c.amount)
  const clash = covered.find(c => (taken.get(c.date) ?? 0) + c.amount > 1)
  if (clash) {
    const when = utc(clash.date).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    return `Leave or MC is already added for ${when}.`
  }
  return null
}

/** 1 → "1 day", 2.5 → "2.5 days". */
export const formatDays = (n: number) => `${Number(n.toFixed(1))} ${n > 0 && n <= 1 ? 'day' : 'days'}`
