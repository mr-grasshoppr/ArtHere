import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { resubscribeByToken, subscriptionByToken, unsubscribeByToken } from '@/lib/newsletter-server';

export const metadata: Metadata = { title: 'Unsubscribe | Art Here', robots: { index: false } };

const BUTTON = 'px-7 py-3 rounded-full bg-[#1a1a1a] text-white text-[0.9rem] font-medium hover:opacity-80 cursor-pointer';

async function unsubscribe(formData: FormData) {
  'use server';
  const token = String(formData.get('token') ?? '');
  const ok = await unsubscribeByToken(token);
  redirect(`/newsletter/unsubscribe?${ok ? `token=${encodeURIComponent(token)}&done=1` : 'invalid=1'}`);
}

async function undo(formData: FormData) {
  'use server';
  const token = String(formData.get('token') ?? '');
  const ok = await resubscribeByToken(token);
  redirect(`/newsletter/unsubscribe?${ok ? `token=${encodeURIComponent(token)}&undone=1` : 'invalid=1'}`);
}

// A forwarded newsletter still carries the first reader's link, so the page
// always says whose subscription it is about (partly hidden).
export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; done?: string; undone?: string }>;
}) {
  const { token, done, undone } = await searchParams;
  const sub = await subscriptionByToken(token);
  const who = sub && <strong className="font-semibold text-[#1a1a1a] whitespace-nowrap">{sub.maskedEmail}</strong>;
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
      {!sub ? (
        <>
          <h1 className="text-2xl font-semibold">This link doesn&rsquo;t work</h1>
          <p className="mt-3 text-[#666]">
            Use the unsubscribe link in your own copy of the newsletter, or email{' '}
            <a className="underline" href="mailto:hello@artishere.org">hello@artishere.org</a> and we&rsquo;ll take you off the list.
          </p>
        </>
      ) : sub.stopped ? (
        <>
          <h1 className="text-2xl font-semibold">{done ? 'You’re unsubscribed' : 'Already unsubscribed'}</h1>
          <p className="mt-3 text-[#666]">{who} won&rsquo;t get any more newsletters from Art Here.</p>
          {done && sub.canUndo && (
            <form action={undo} className="mt-6">
              <input type="hidden" name="token" value={token} />
              <p className="mb-3 text-[0.9rem] text-[#666]">Didn&rsquo;t mean to?</p>
              <button className={BUTTON}>Undo</button>
            </form>
          )}
        </>
      ) : undone ? (
        <>
          <h1 className="text-2xl font-semibold">You&rsquo;re back on the list</h1>
          <p className="mt-3 text-[#666]">{who} will keep getting our newsletter.</p>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-semibold">Unsubscribe from Art Here?</h1>
          <p className="mt-3 text-[#666]">{who} will stop getting our newsletter.</p>
          <form action={unsubscribe} className="mt-6">
            <input type="hidden" name="token" value={token} />
            <button className={BUTTON}>Unsubscribe</button>
          </form>
          <p className="mt-6 max-w-[380px] text-[0.9rem] text-[#666]">
            Not your address? This email was probably forwarded to you, so there&rsquo;s nothing you need to do.
          </p>
        </>
      )}
      <Link href="/" className="mt-8 text-sm text-[#666] underline">Go to Art Here</Link>
    </main>
  );
}
