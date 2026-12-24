import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fillTemplate } from '@/lib/newsletter';
import { getNewsletter } from '@/newsletters';
import { NewsletterWebView } from './NewsletterWebView';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ me?: string; from?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = getNewsletter((await params).slug);
  if (!n) return {};
  return { title: `${n.subject} | Art Here`, description: n.preheader, alternates: { canonical: `/newsletter/${n.slug}` } };
}

// The newsletter as a web page. ?me=CODE is the reader's own "Share" button
// and shows share tools; ?from=CODE is what they pass on, and is counted.
export default async function NewsletterPage({ params, searchParams }: Props) {
  const n = getNewsletter((await params).slug);
  if (!n) notFound();
  const { me, from } = await searchParams;
  // The sign-up form is right there on the page, so the "Did a friend send you
  // this?" line is only in the emails.
  const html = fillTemplate(n.html.replace(/<!--fwd-->[\s\S]*?<!--\/fwd-->/, ''), {
    baseUrl: '',
    mailingAddress: '', // only the emails need the postal address
    unsubscribeUrl: '/newsletter/unsubscribe',
    shareUrl: `/newsletter/${n.slug}?me=${encodeURIComponent(me ?? from ?? 'web')}`,
    signupUrl: '#signup',
    updateUrl: '/my-art-here',
  });
  return <NewsletterWebView slug={n.slug} subject={n.subject} html={html} me={me} from={from} />;
}
