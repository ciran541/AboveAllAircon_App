"use client";

/**
 * The four "needs attention" cards, shared by the Today page and Alerts.
 */

import { useState } from "react";
import Link from "next/link";
import { formatCurrency } from "@/lib/appointments";
import { getStageDisplay } from "@/lib/constants";
import type { AttentionItem, AttentionLists } from "@/lib/attention";

// ── Icons ─────────────────────────────────────────────────────────────────────

export function IconUserX() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" /><line x1="17" y1="8" x2="22" y2="13" /><line x1="22" y1="8" x2="17" y2="13" />
    </svg>
  );
}

export function IconClock() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

export function IconCash() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="5" width="20" height="14" rx="2" /><circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function IconQuote() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  );
}

export function IconCheckCircle() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

export default function AttentionGrid({ attention }: { attention: AttentionLists }) {
  return (
    <>
          {attention.total === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon ov-all-clear">
                <IconCheckCircle />
              </div>
              Nothing needs chasing. Every booked job has someone assigned, no dates have slipped,
              and there is no money outstanding.
            </div>
          ) : (
            <div className="ov-attention-grid">
              <AttentionCard
                title="Nobody assigned"
                blurb="Booked in the next 7 days with no staff on it"
                icon={<IconUserX />}
                items={attention.unassigned}
                emptyText="Every upcoming appointment has someone on it."
                viewAllHref="/dashboard/jobs"
              />
              <AttentionCard
                title="Dates that slipped"
                blurb="The date passed but the stage never moved"
                icon={<IconClock />}
                items={attention.stalled}
                emptyText="Every job is where its dates say it should be."
                viewAllHref="/dashboard/jobs"
              />
              <AttentionCard
                title="Money to chase"
                blurb="Work done or deposits agreed, payment not in"
                icon={<IconCash />}
                items={attention.unpaid}
                emptyText="Nothing outstanding."
                viewAllHref="/dashboard/jobs?stage=Job%20Done%20(Payment%20Pending)"
                showAmount
              />
              <AttentionCard
                title="Quotes going cold"
                blurb="Expired, expiring, or sent with no reply"
                icon={<IconQuote />}
                items={attention.quotes}
                emptyText="No quotations need a follow-up."
                viewAllHref="/dashboard/jobs?stage=Quotation%20Sent"
                showAmount
              />
            </div>
          )}
    </>
  );
}

// ── Card ──────────────────────────────────────────────────────────────────────

const ATTENTION_PREVIEW = 5;

function AttentionCard({
  title,
  blurb,
  icon,
  items,
  emptyText,
  viewAllHref,
  showAmount = false,
}: {
  title: string;
  blurb: string;
  icon: React.ReactNode;
  items: AttentionItem[];
  emptyText: string;
  viewAllHref: string;
  showAmount?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? items : items.slice(0, ATTENTION_PREVIEW);
  const hidden = items.length - visible.length;
  const worst = items.some((item) => item.severity === "danger");

  return (
    <div className={`ov-attn-card${items.length === 0 ? " resolved" : ""}`}>
      <div className="ov-attn-head">
        <span className={`ov-attn-icon${worst ? " danger" : ""}`}>{icon}</span>
        <div className="ov-attn-headings">
          <h3 className="ov-attn-title">{title}</h3>
          <p className="ov-attn-blurb">{blurb}</p>
        </div>
        <span className={`ov-attn-count${worst ? " danger" : ""}`}>{items.length}</span>
      </div>

      {items.length === 0 ? (
        <p className="ov-attn-empty">{emptyText}</p>
      ) : (
        <>
          <ul className="ov-attn-list">
            {visible.map((item) => (
              <li key={item.key} className={`ov-attn-item severity-${item.severity}`}>
                <Link href={`/dashboard/jobs/${item.jobId}`} className="ov-attn-link">
                  <span className="ov-attn-customer">{item.customerName}</span>
                  <span className="ov-attn-detail">{item.detail}</span>
                  <span className="ov-attn-tail">
                    {showAmount && item.amount ? (
                      <span className="ov-attn-amount">{formatCurrency(item.amount)}</span>
                    ) : (
                      <span className="ov-attn-stage">{getStageDisplay(item.stage)}</span>
                    )}
                    {item.assignee && <span className="ov-attn-staff">{item.assignee}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="ov-attn-foot">
            {hidden > 0 && (
              <button type="button" className="ov-attn-more" onClick={() => setExpanded(true)}>
                Show {hidden} more
              </button>
            )}
            {expanded && items.length > ATTENTION_PREVIEW && (
              <button type="button" className="ov-attn-more" onClick={() => setExpanded(false)}>
                Show less
              </button>
            )}
            <Link href={viewAllHref} className="ov-attn-viewall">
              Open in Jobs →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
