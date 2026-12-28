'use client';

import { useState } from 'react';

// A real link to the video's anchor, so it still works (and can be
// right-clicked) where the clipboard is unavailable.
export function CopyVideoLink({ anchor, title }: { anchor: string; title: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/stories#${anchor}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  return (
    <a
      href={`#${anchor}`}
      onClick={copy}
      aria-label={`Copy link to ${title || 'this video'}`}
      className="inline-block mt-2 py-1 text-[0.9rem] font-light underline underline-offset-[3px] decoration-[#1a1a1a]/40 hover:decoration-[#1a1a1a] transition-colors"
    >
      <span aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span>
    </a>
  );
}
