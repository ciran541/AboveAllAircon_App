"use client";

/**
 * The PDF beside the form. Building one takes long enough to feel, so it waits
 * for a pause in typing, and the last page stays up until the new one is ready.
 */

import { useEffect, useRef, useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import { cn } from '@/components/ui/cn';
import InvoicePDF, { type InvoiceData } from './InvoicePDF';

const PAUSE_MS = 450;

export const buildPdf = (data: InvoiceData): Promise<Blob> => pdf(<InvoicePDF data={data} />).toBlob();

type Built = { key: string; url: string };

export function DocumentPreview({ data, title }: { data: InvoiceData; title: string }) {
  const key = JSON.stringify(data);
  const [built, setBuilt] = useState<Built | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      started.current = true;
      try {
        const blob = await buildPdf(JSON.parse(key));
        if (!stale) setBuilt({ key, url: URL.createObjectURL(blob) });
      } catch (err) {
        console.error('PDF preview failed:', err);
        if (!stale) setFailedKey(key);
      }
    }, started.current ? PAUSE_MS : 0);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [key]);

  // Each PDF is held in memory until its address is given up.
  const url = built?.url;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const failed = failedKey === key;
  const updating = !failed && (built?.key !== key || shown !== url);
  // The page on show, and the one loading behind it.
  const frames = [...new Set([shown, url])].filter((u): u is string => !!u);

  return (
    <div className="relative h-full" aria-busy={updating}>
      {frames.map(u => (
        <iframe
          key={u}
          src={`${u}#navpanes=0&view=FitH`}
          title={title}
          onLoad={() => { if (u === url) setShown(u); }}
          className={cn('absolute inset-0 h-full w-full border-0', u !== shown && 'pointer-events-none opacity-0')}
        />
      ))}
      {(updating || failed) && (
        <p role="status" className={cn('absolute rounded-full bg-ink/85 px-3 py-1.5 text-xs font-medium text-white', shown ? 'right-5 bottom-5' : 'top-1/2 left-1/2 -translate-1/2')}>
          {failed ? 'The preview couldn’t be made. Try changing the last thing you typed.' : shown ? 'Updating preview…' : 'Preparing preview…'}
        </p>
      )}
    </div>
  );
}
