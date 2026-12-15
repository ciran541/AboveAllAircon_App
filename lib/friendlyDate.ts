/**
 * lib/friendlyDate.ts
 *
 * Dates the way people say them: "Today", "Tomorrow, 2pm", "Thu 18 Dec",
 * instead of "2026-12-18 14:00". Pure functions; "today" is passed in (or
 * resolved in the business timezone) so they are testable and never drift
 * with the server's or browser's own timezone.
 */

import { diffDays, todayInBusinessTz } from "@/lib/appointments";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "14:30" | "14:30:00" | "2:30 PM" -> "2:30pm"; "14:00" -> "2pm". Null when unreadable. */
export function friendlyTime(time: string | null | undefined): string | null {
  const raw = time?.trim();
  if (!raw) return null;
  const ampm = raw.match(/^(\d{1,2}):(\d{2})\s*([ap])\.?m\.?$/i);
  const hhmm = raw.match(/^(\d{1,2}):(\d{2})/);
  let hour: number;
  let minute: number;
  if (ampm) {
    hour = (Number(ampm[1]) % 12) + (ampm[3].toLowerCase() === "p" ? 12 : 0);
    minute = Number(ampm[2]);
  } else if (hhmm) {
    hour = Number(hhmm[1]);
    minute = Number(hhmm[2]);
  } else {
    return null;
  }
  if (hour > 23 || minute > 59) return null;
  const suffix = hour >= 12 ? "pm" : "am";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return minute === 0 ? `${h12}${suffix}` : `${h12}:${String(minute).padStart(2, "0")}${suffix}`;
}

/**
 * "Today" / "Tomorrow" / "Yesterday" / "Thu" (within the coming week) /
 * "Thu 18 Dec" / "Thu 18 Dec 2027" (another year). Null for a missing date.
 */
export function friendlyDay(date: string | null | undefined, today: string = todayInBusinessTz()): string | null {
  const iso = date?.trim().slice(0, 10);
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;

  const days = diffDays(today, iso);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";

  const [year, month, day] = iso.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  if (days > 1 && days < 7) return weekday;

  const sameYear = iso.slice(0, 4) === today.slice(0, 4);
  return `${weekday} ${day} ${MONTHS[month - 1]}${sameYear ? "" : ` ${year}`}`;
}

/**
 * For messages to customers, where "Sun" on its own is too vague:
 * "tomorrow (Wed 16 Dec) at 2pm", "on Sun 20 Dec at 2pm". Reads on from "…the
 * site visit". Null for a missing date.
 */
export function dateForCustomer(
  date: string | null | undefined,
  time?: string | null,
  today: string = todayInBusinessTz()
): string | null {
  const day = friendlyDay(date, today);
  if (!day) return null;
  const [year, month, dayOfMonth] = date!.trim().slice(0, 10).split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, dayOfMonth)).getUTCDay()];
  const full = `${weekday} ${dayOfMonth} ${MONTHS[month - 1]}${String(year) === today.slice(0, 4) ? "" : ` ${year}`}`;
  const t = friendlyTime(time);
  return `${day === "Today" || day === "Tomorrow" ? `${day.toLowerCase()} (${full})` : `on ${full}`}${t ? ` at ${t}` : ""}`;
}

/** Day and time together: "Tomorrow, 2pm". */
export function friendlyDateTime(
  date: string | null | undefined,
  time?: string | null,
  today: string = todayInBusinessTz()
): string | null {
  const day = friendlyDay(date, today);
  if (!day) return null;
  const t = friendlyTime(time);
  return t ? `${day}, ${t}` : day;
}

/** "Good morning" / "Good afternoon" / "Good evening" for an hour 0–23. */
export function greetingFor(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
