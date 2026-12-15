"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { accept, markViewed } from "./actions";

/** Counts a view once the page is really open in a browser. */
export function ViewMarker({ token }: { token: string }) {
  useEffect(() => {
    void markViewed(token);
  }, [token]);
  return null;
}

export function AcceptForm({ token, total }: { token: string; total: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await accept(token, name).catch(() => ({ ok: false, error: "No connection. Please try again." }));
      if (result.error) setError(result.error);
      else router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Your full name" htmlFor="accept-name" required error={error}>
        <Input id="accept-name" required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="h-12 text-base" />
      </Field>
      <Button type="submit" variant="primary" loading={pending} className="h-12 w-full text-base">
        Accept quote for {total}
      </Button>
      <p className="text-center text-[13px] leading-relaxed text-ink-muted">
        By accepting, you agree to the price, what&apos;s included and the terms on this page.
      </p>
    </form>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {})}
      aria-label={`Copy ${label}`}
    >
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}
