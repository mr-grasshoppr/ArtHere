'use client';

import { useEffect, useRef, useState } from 'react';
import { StayInTouchForm } from '@/components/StayInTouchForm';
import { classifyHref } from '@/lib/analytics';
import { track } from '@/lib/analytics-client';

interface Props {
  slug: string;
  subject: string;
  html: string;
  me?: string;
  from?: string;
}

// On the web the page around the newsletter is black, in light and dark mode.
const WEB_CSS = '<style>.bg.bg { background-color:#000 !important; }</style>';

/** Clicks inside the framed email, which the site-wide tracker can't see. */
function trackFrameClick(e: Event) {
  const a = (e.target as Element | null)?.closest?.('a[href]');
  const dest = a && classifyHref(a.getAttribute('href') ?? '', window.location.origin);
  if (dest) track({ type: 'click', kind: dest.kind, targetId: dest.targetId, meta: { webLink: a.getAttribute('data-link') ?? 'other' } });
}

export function NewsletterWebView({ slug, subject, html, me, from }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const signup = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(2400);
  const [copied, setCopied] = useState(false);
  // The newsletter's footer goes below the sign-up form, at the very bottom.
  const [, footer = ''] = html.match(/<!--footer-->([\s\S]*?)<!--\/footer-->/) ?? [];
  const main = html.replace(footer, '');

  useEffect(() => {
    if (!from) return;
    const key = `newsletter-visit:${slug}:${from}`;
    try {
      if (sessionStorage.getItem(key)) return; // a reload isn't a new visit
      sessionStorage.setItem(key, '1');
    } catch {
      // Private browsing: count it anyway.
    }
    void fetch('/api/newsletter/share-visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, shareCode: from }),
    }).catch(() => {});
  }, [slug, from]);

  // The email keeps its own styles inside a frame that is as tall as it is.
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let watch: ResizeObserver | undefined;
    const attach = () => {
      const body = el.contentDocument?.body;
      if (!body) return;
      watch?.disconnect();
      watch = new ResizeObserver(() => setHeight(body.scrollHeight));
      watch.observe(body);
      setHeight(body.scrollHeight);
      body.addEventListener('click', trackFrameClick, true); // adding it twice is a no-op
    };
    attach();
    el.addEventListener('load', attach);
    return () => {
      el.removeEventListener('load', attach);
      watch?.disconnect();
    };
  }, []);

  // The page grows as the frame is measured, so a #signup link has to find the
  // form again each time, until the reader scrolls.
  useEffect(() => {
    if (window.location.hash !== '#signup') return;
    let moved = false;
    const stop = () => { moved = true; };
    window.addEventListener('wheel', stop, { once: true, passive: true });
    window.addEventListener('touchstart', stop, { once: true, passive: true });
    const t = setTimeout(() => { if (!moved) signup.current?.scrollIntoView({ block: 'center' }); }, 50);
    return () => {
      clearTimeout(t);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
    };
  }, [height]);

  const link = () => `${window.location.origin}/newsletter/${slug}${me ? `?from=${encodeURIComponent(me)}` : ''}`;

  async function share() {
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title: subject, url: link() }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(link());
    setCopied(true);
  }

  return (
    // One 600px column on black: the framed email, then the parts below it.
    <main className="min-h-screen bg-black">
      {me && (
        <div className="bg-[#1a1a1a] text-white px-6 py-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-center">
          <p className="text-[0.95rem]">Thanks for sharing! Send this page to a friend.</p>
          <button onClick={share} className="px-6 py-2.5 rounded-full bg-white text-[#1a1a1a] text-[0.9rem] font-medium hover:opacity-80 cursor-pointer">
            {copied ? 'Link copied' : 'Share the link'}
          </button>
          <a
            className="text-[0.9rem] underline"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(link())}`;
            }}
          >
            Email it
          </a>
        </div>
      )}
      <iframe
        ref={frame}
        title={subject}
        srcDoc={main.replace(/<head([^>]*)>/i, '<head$1><base target="_top">').replace(/<\/head>/i, `${WEB_CSS}</head>`)}
        sandbox="allow-same-origin allow-popups allow-top-navigation-by-user-activation"
        className="block w-full border-0"
        style={{ height }}
      />
      <div ref={signup} id="signup" className="max-w-[600px] mx-auto bg-[#1a1a1a] px-5 sm:px-6 py-10">
        {/* A friend may also sign up from the sharer's own page (?me=). */}
        <StayInTouchForm shareCode={from ?? (me === 'web' ? undefined : me)} />
      </div>
      {/* Our own template from src/newsletters, not reader input. The part after
          the marker is the dark strip. */}
      {footer.split('<!--bar-->').filter(Boolean).map((part, i) => (
        <div
          key={i}
          className={`${i ? 'bg-[#1a1a1a]' : 'bg-[#f4f4f4]'} max-w-[600px] mx-auto max-sm:[&_.st]:block max-sm:[&_.st]:w-auto! max-sm:[&_.st]:px-0! max-sm:[&_.s4]:pt-3.5! max-sm:[&_.s4_p]:text-[11px]! max-sm:[&_.s4_p]:leading-4! max-sm:[&_.px]:px-5! max-sm:[&_.fc]:text-center! max-sm:[&_.ft]:text-center! max-sm:[&_.ft]:pl-0! max-sm:[&_.fc_img]:mx-auto! max-sm:[&_.fl]:block! max-sm:[&_.fb]:hidden! max-sm:[&_.fw]:w-full! max-sm:[&_.fs]:block! max-sm:[&_.fs]:text-center!`}
          dangerouslySetInnerHTML={{ __html: part }}
        />
      ))}
    </main>
  );
}
