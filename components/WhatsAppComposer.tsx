"use client";

import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { cn } from "@/components/ui/cn";
import { normalizeSgPhone } from "@/lib/phone";
import { templatesFor, type TemplateJob } from "@/lib/messageTemplates";
import { logJobMessage } from "@/app/actions/jobActions";

/**
 * Pick a ready-made message, tweak it, open WhatsApp with it filled in.
 * Uses the visit contact number when there is one, else the customer's.
 */
export default function WhatsAppComposer({
  job,
  open,
  onClose,
}: {
  job: TemplateJob & { id: string; visit_phone?: string | null; customer_phone?: string | null };
  open: boolean;
  onClose: () => void;
}) {
  const options = useMemo(() => templatesFor(job), [job]);
  const [templateId, setTemplateId] = useState(options[0]?.template.id);
  const [edited, setEdited] = useState<Record<string, string>>({});

  const chosen = options.find((o) => o.template.id === templateId)?.template ?? options[0]?.template;
  const text = chosen ? edited[chosen.id] ?? chosen.build(job) : "";

  const rawPhone = job.visit_phone?.trim() || job.customer_phone?.trim() || "";
  const phone = normalizeSgPhone(rawPhone);

  const send = () => {
    if (!phone || !chosen) return;
    window.open(`https://wa.me/${phone.e164.replace("+", "")}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    void logJobMessage(job.id, chosen.label);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Message on WhatsApp"
      description={
        phone ? `To ${job.customer_name || "the customer"} · ${rawPhone}` : "This job has no phone number yet. Add one to send messages."
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={send} disabled={!phone || !text.trim()}>
            Open in WhatsApp
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-[200px_1fr] gap-4">
        <div className="flex flex-col gap-1" role="listbox" aria-label="Message templates">
          {options.map(({ template, suggested }) => (
            <button
              key={template.id}
              type="button"
              role="option"
              aria-selected={template.id === chosen?.id}
              onClick={() => setTemplateId(template.id)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13px] transition-colors",
                template.id === chosen?.id ? "bg-brand-soft font-medium text-brand" : "text-ink-soft hover:bg-surface-muted"
              )}
            >
              {template.label}
              {suggested && <span className="size-1.5 shrink-0 rounded-full bg-good" title="Fits this job's stage" />}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <Textarea
            aria-label="Message"
            rows={9}
            value={text}
            onChange={(e) => chosen && setEdited((prev) => ({ ...prev, [chosen.id]: e.target.value }))}
          />
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Edit anything before sending. WhatsApp opens with this filled in.</span>
            {chosen && edited[chosen.id] !== undefined && (
              <button
                type="button"
                className="font-medium text-brand hover:text-brand-hover"
                onClick={() => setEdited((prev) => {
                  const next = { ...prev };
                  delete next[chosen.id];
                  return next;
                })}
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
