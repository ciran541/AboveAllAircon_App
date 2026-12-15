"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  APPOINTMENT_META,
  APPOINTMENT_TYPES,
  addDays,
  formatCurrency,
  formatDayLong,
  formatDayShort,
  formatRelativeDay,
  formatTime,
  groupByDate,
  sortAppointments,
  weekdayShort,
  dayOfMonth,
  isWeekend,
  type Appointment,
} from "@/lib/appointments";
import { getStageDisplay } from "@/lib/constants";
import type { AttentionLists } from "@/lib/attention";
import AttentionGrid, { IconCash, IconClock, IconUserX } from "../AttentionGrid";

interface OverviewClientProps {
  /** "Good morning, Ciran" — resolved on the server in the business timezone. */
  greeting: string;
  today: string;
  stripDays: number;
  appointments: Appointment[];
  attention: AttentionLists;
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function IconCalendar() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function IconPhone() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function IconPin() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" />
    </svg>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function mapsHref(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Strips spaces so `tel:` works with numbers stored as "9123 4567". */
function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function OverviewClient({
  greeting,
  today,
  stripDays,
  appointments,
  attention,
}: OverviewClientProps) {
  const [selectedDate, setSelectedDate] = useState(today);

  const byDate = useMemo(() => groupByDate(appointments), [appointments]);
  const stripDates = useMemo(
    () => Array.from({ length: stripDays }, (_, index) => addDays(today, index)),
    [today, stripDays]
  );

  const selectedAppointments = useMemo(
    () => sortAppointments(byDate.get(selectedDate) ?? []),
    [byDate, selectedDate]
  );

  const todaysAppointments = byDate.get(today) ?? [];
  const todaysUnassigned = todaysAppointments.filter((a) => !a.assignee).length;

  // The run sheet reads best with timed work first and "someone needs to book
  // a time for these" collected at the end, rather than interleaved at 00:00.
  const timed = selectedAppointments.filter((a) => a.time);
  const untimed = selectedAppointments.filter((a) => !a.time);

  return (
    <div className="ov-page page-fade-in">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header className="ov-header">
        <div>
          <h1 className="ov-title">{greeting}</h1>
          <p className="ov-subtitle">
            {formatDayLong(today)}
            {" · "}
            {[
              todaysAppointments.length
                ? `${todaysAppointments.length} ${todaysAppointments.length === 1 ? "appointment" : "appointments"} today`
                : "Nothing booked today",
              attention.unpaid.length
                ? `${attention.unpaid.length} ${attention.unpaid.length === 1 ? "payment" : "payments"} to chase`
                : null,
            ].filter(Boolean).join(", ")}
          </p>
        </div>
        <Link href="/dashboard/calendar" className="btn-secondary ov-header-action">
          <IconCalendar />
          Full calendar
        </Link>
      </header>

      {/* ── KPI row ────────────────────────────────────────────────────────── */}
      <div className="stats-grid ov-stats">
        <StatCard
          icon={<IconCalendar />}
          label="Today's appointments"
          value={String(todaysAppointments.length)}
          hint={
            todaysUnassigned > 0
              ? `${todaysUnassigned} with nobody assigned`
              : todaysAppointments.length > 0
                ? "All assigned"
                : "Nothing booked"
          }
          tone={todaysUnassigned > 0 ? "danger" : undefined}
        />
        <StatCard
          icon={<IconClock />}
          label={`Next ${stripDays} days`}
          value={String(appointments.length)}
          hint="Site visits, jobs and second visits"
        />
        <StatCard
          icon={<IconCash />}
          label="Still to collect"
          value={formatCurrency(attention.outstandingTotal)}
          hint={`Across ${attention.unpaid.length} job${attention.unpaid.length === 1 ? "" : "s"}`}
          tone={attention.outstandingTotal > 0 ? "warning" : undefined}
        />
        <StatCard
          icon={<IconUserX />}
          label="Needs attention"
          value={String(attention.total)}
          hint={attention.total === 0 ? "Nothing outstanding" : "Items across the four lists below"}
          tone={attention.total > 0 ? "warning" : undefined}
        />
      </div>

      {/* ── Day strip ──────────────────────────────────────────────────────── */}
      <div className="ov-strip" role="tablist" aria-label="Pick a day">
        {stripDates.map((date) => {
          const dayAppointments = byDate.get(date) ?? [];
          const isSelected = date === selectedDate;
          return (
            <button
              key={date}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls="ov-runsheet-panel"
              className={`ov-strip-day${isSelected ? " selected" : ""}${isWeekend(date) ? " weekend" : ""}`}
              onClick={() => setSelectedDate(date)}
            >
              <span className="ov-strip-weekday">{weekdayShort(date)}</span>
              <span className="ov-strip-date">{dayOfMonth(date)}</span>
              <span className="ov-strip-dots" aria-hidden="true">
                {APPOINTMENT_TYPES.map((type) => {
                  const count = dayAppointments.filter((a) => a.type === type).length;
                  if (count === 0) return null;
                  return (
                    <span key={type} className={`ov-dot tone-${APPOINTMENT_META[type].tone}`} />
                  );
                })}
              </span>
              <span className="ov-strip-count">
                {dayAppointments.length === 0 ? "—" : dayAppointments.length}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── Run sheet ──────────────────────────────────────────────────────── */}
      <section className="ov-section" id="ov-runsheet-panel" role="tabpanel" tabIndex={-1}>
        <div className="ov-section-head">
          <h2 className="ov-section-title">
            Run sheet
            <span className="ov-section-sub">{formatRelativeDay(selectedDate, today)}</span>
          </h2>
          <Legend />
        </div>

        {selectedAppointments.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <IconCalendar />
            </div>
            Nothing scheduled for {formatDayShort(selectedDate)}.
          </div>
        ) : (
          <div className="ov-runsheet">
            {timed.map((appointment) => (
              <RunSheetRow key={appointment.id} appointment={appointment} />
            ))}

            {untimed.length > 0 && (
              <>
                <div className="ov-runsheet-divider">
                  No time set ({untimed.length})
                </div>
                {untimed.map((appointment) => (
                  <RunSheetRow key={appointment.id} appointment={appointment} />
                ))}
              </>
            )}
          </div>
        )}
      </section>

      {/* ── Attention lists ────────────────────────────────────────────────── */}
      <section className="ov-section">
        <div className="ov-section-head">
          <h2 className="ov-section-title">
            Needs attention
            {attention.total > 0 && <span className="ov-section-sub">{attention.total} items</span>}
          </h2>
        </div>

        <AttentionGrid attention={attention} />
      </section>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone?: "warning" | "danger";
}) {
  return (
    <div className={`stat-card ov-stat${tone ? ` tone-${tone}` : ""}`}>
      <div className="ov-stat-icon">{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="ov-stat-hint">{hint}</div>
    </div>
  );
}

function Legend() {
  return (
    <div className="ov-legend">
      {APPOINTMENT_TYPES.map((type) => (
        <span key={type} className="ov-legend-item">
          <span className={`ov-dot tone-${APPOINTMENT_META[type].tone}`} aria-hidden="true" />
          {APPOINTMENT_META[type].label}
        </span>
      ))}
    </div>
  );
}

function RunSheetRow({ appointment }: { appointment: Appointment }) {
  const meta = APPOINTMENT_META[appointment.type];
  const time = formatTime(appointment.time);
  const assignee = appointment.assignee;

  return (
    <div className={`ov-run-row${assignee ? "" : " unassigned"}`}>
      <div className="ov-run-time">{time ?? "—"}</div>

      <div className="ov-run-main">
        <div className="ov-run-line">
          <span className={`ov-type-badge tone-${meta.tone}`}>{meta.label}</span>
          <Link href={`/dashboard/jobs/${appointment.jobId}`} className="ov-run-customer">
            {appointment.customerName}
          </Link>
          <span className="ov-run-stage">{getStageDisplay(appointment.stage)}</span>
        </div>

        <div className="ov-run-meta">
          {appointment.serviceType && (
            <span className="ov-run-service">
              {appointment.serviceType}
              {appointment.unitCount ? ` · ${appointment.unitCount} unit${appointment.unitCount === 1 ? "" : "s"}` : ""}
            </span>
          )}
          {appointment.customerAddress && (
            <a
              className="ov-run-link"
              href={mapsHref(appointment.customerAddress)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <IconPin />
              {appointment.customerAddress}
            </a>
          )}
          {appointment.customerPhone && (
            <a className="ov-run-link" href={telHref(appointment.customerPhone)}>
              <IconPhone />
              {appointment.customerPhone}
            </a>
          )}
        </div>
      </div>

      <div className="ov-run-assignee">
        {assignee ? (
          <span className="ov-assignee-name">{assignee}</span>
        ) : (
          <span className="ov-assignee-none">Unassigned</span>
        )}
      </div>
    </div>
  );
}

/** How many rows a card shows before collapsing the rest behind "view all". */
