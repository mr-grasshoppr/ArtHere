// Sending. Every person has one row per issue, claimed before the API call
// and sent under an idempotency key, so a crash or a re-run can't email
// anyone twice.
import { randomBytes } from 'crypto';
import type { Resend } from 'resend';
import { prisma } from './db';
import { TEST_CAMPAIGN_ID, allowance, fillTemplate, htmlToText, rank } from './newsletter';
import { loadAudience } from './newsletter-server';
import { nameLinks } from './newsletter-visit';
import type { Newsletter } from '@/newsletters';

const SITE = 'https://artishere.org';
const REPLY_TO = 'hello@artishere.org';
const BATCH = 40; // well under Resend's 100 per call
const PAUSE_MS = 1000; // well under Resend's 10 calls a second
const KEY_LIFETIME_MS = 23 * 60 * 60 * 1000; // Resend forgets idempotency keys after 24h

export interface SendOptions {
  resend: Pick<Resend, 'batch' | 'emails'>;
  from: string;
  mailingAddress: string;
  /** Send fewer than the daily cap, e.g. a small first day. */
  limit?: number;
  /** Send to exactly these addresses and nobody else in the queue. */
  only?: string[];
  log?: (line: string) => void;
}

const token = (bytes: number) => randomBytes(bytes).toString('base64url');

export function buildEmail(
  n: Newsletter,
  to: { email: string; unsubToken: string; shareCode: string; sources?: string[] },
  campaignId: string,
  o: Pick<SendOptions, 'from' | 'mailingAddress'>
) {
  const filled = fillTemplate(n.html, {
    baseUrl: SITE,
    mailingAddress: o.mailingAddress,
    unsubscribeUrl: `${SITE}/newsletter/unsubscribe?token=${to.unsubToken}`,
    shareUrl: `${SITE}/newsletter/${n.slug}?me=${to.shareCode}`,
    signupUrl: `${SITE}/newsletter/${n.slug}?from=${to.shareCode}#signup`,
    // People with a page get a one-tap version of the sign-in form. The link
    // never signs anyone in: it only has a sign-in link emailed to the
    // address on file, so a forwarded newsletter can't open their profile.
    updateUrl: `${SITE}/my-art-here${to.sources?.some((s) => s === 'artist' || s === 'place') ? `?nl=${to.unsubToken}` : ''}`,
  });
  // Tests get their own name so they never count as readers.
  const html = nameLinks(filled, campaignId === TEST_CAMPAIGN_ID ? 'test' : n.slug);
  return {
    from: o.from,
    to: [to.email],
    replyTo: REPLY_TO,
    subject: n.subject,
    html,
    text: htmlToText(filled), // plain addresses: nobody wants to read the link names
    headers: {
      'List-Unsubscribe': `<${SITE}/api/newsletter/unsubscribe?token=${to.unsubToken}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
    tags: [{ name: 'campaign_id', value: campaignId }],
  };
}

export async function sendTest(n: Newsletter, email: string, o: SendOptions) {
  const mail = buildEmail(n, { email, unsubToken: 'test', shareCode: 'test' }, TEST_CAMPAIGN_ID, o);
  // The time keeps Gmail from threading tests and hiding repeats as "quoted text".
  const time = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const { error } = await o.resend.emails.send({ ...mail, subject: `[Test ${time}] ${mail.subject}` });
  if (error) throw new Error(error.message);
}

export interface SendResult { sent: number; remaining: number; skipped: number; stopped?: string }

export async function sendCampaign(n: Newsletter, sentBy: string, o: SendOptions): Promise<SendResult> {
  const log = o.log ?? (() => {});
  const campaign = await prisma.newsletterCampaign.upsert({
    where: { slug: n.slug },
    create: { slug: n.slug, subject: n.subject, sentBy },
    update: {},
  });
  const audience = await loadAudience();
  await prisma.newsletterRecipient.createMany({
    data: audience.map((a) => ({
      campaignId: campaign.id, email: a.email, name: a.name, sources: a.sources,
      shareCode: token(9), unsubToken: token(24),
    })),
    skipDuplicates: true, // already queued or sent
  });

  let sent = 0;
  const finish = async (stopped?: string): Promise<SendResult> => {
    const by = await prisma.newsletterRecipient.groupBy({ by: ['status'], where: { campaignId: campaign.id }, _count: { _all: true } });
    const count = (s: string) => by.find((b) => b.status === s)?._count._all ?? 0;
    return { sent, remaining: count('queued') + count('sending'), skipped: count('skipped'), stopped };
  };

  const deliver = async (batchId: string): Promise<string | undefined> => {
    // Same order every time: a retry must send exactly the same request.
    const rows = await prisma.newsletterRecipient.findMany({ where: { batchId }, orderBy: { id: 'asc' } });
    let res;
    try {
      res = await o.resend.batch.send(rows.map((r) => buildEmail(n, r, campaign.id, o)), { idempotencyKey: `newsletter/${batchId}` });
    } catch (e) {
      return `No answer from Resend (${e instanceof Error ? e.message : e}). Run the same command again to retry safely.`;
    }
    if (res.error) {
      const status = res.error.statusCode ?? 0;
      // Refused outright, so nothing went out: put them back in the queue.
      if (status >= 400 && status < 500 && status !== 409) {
        await prisma.newsletterRecipient.updateMany({ where: { batchId }, data: { status: 'queued', batchId: null, batchAt: null, error: res.error.message } });
        return `Resend refused the batch: ${res.error.message}`;
      }
      return `Resend had a problem (${res.error.message}). Run the same command again to retry safely.`;
    }
    const ids = res.data.data;
    const now = new Date();
    await prisma.$transaction(rows.map((r, i) =>
      prisma.newsletterRecipient.update({ where: { id: r.id }, data: { status: 'sent', sentAt: now, resendEmailId: ids[i]?.id ?? null, error: null } })
    ));
    sent += rows.length;
    log(`Sent ${rows.length}.`);
  };

  // Batches a previous run never got an answer for.
  const stuck = await prisma.newsletterRecipient.groupBy({ by: ['batchId'], where: { campaignId: campaign.id, status: 'sending' }, _min: { batchAt: true } });
  for (const s of stuck) {
    if (!s.batchId || Date.now() - +(s._min.batchAt ?? 0) > KEY_LIFETIME_MS) {
      return finish('An earlier batch never got an answer and is too old to retry safely. Check it in Resend before sending more.');
    }
    const stop = await deliver(s.batchId);
    if (stop) return finish(stop);
  }

  // People who unsubscribed since they were queued.
  const blocked = (await prisma.emailSuppression.findMany({ select: { email: true } })).map((b) => b.email);
  await prisma.newsletterRecipient.updateMany({ where: { campaignId: campaign.id, status: 'queued', email: { in: blocked } }, data: { status: 'skipped' } });

  const midnightUtc = new Date();
  midnightUtc.setUTCHours(0, 0, 0, 0);
  const today = await prisma.newsletterRecipient.count({ where: { status: { in: ['sent', 'sending'] }, batchAt: { gte: midnightUtc } } });
  const queued = await prisma.newsletterRecipient.findMany({ where: { campaignId: campaign.id, status: 'queued' }, select: { id: true, sources: true, email: true } });
  if (o.only) {
    const waiting = new Set(queued.map((q) => q.email));
    const missing = o.only.filter((e) => !waiting.has(e));
    if (missing.length) return finish(`Nothing sent. Not waiting for this issue (not on the list, unsubscribed, or already sent): ${missing.join(', ')}`);
  }
  const next = queued
    .filter((q) => !o.only || o.only.includes(q.email))
    .sort((a, b) => rank(a.sources) - rank(b.sources) || a.email.localeCompare(b.email))
    .slice(0, allowance(today, o.limit));

  for (let i = 0; i < next.length; i += BATCH) {
    if (i) await new Promise((r) => setTimeout(r, PAUSE_MS));
    const batchId = token(12);
    const claimed = await prisma.newsletterRecipient.updateMany({
      where: { id: { in: next.slice(i, i + BATCH).map((r) => r.id) }, status: 'queued' },
      data: { status: 'sending', batchId, batchAt: new Date() },
    });
    if (!claimed.count) continue; // another run took them
    const stop = await deliver(batchId);
    if (stop) return finish(stop);
  }
  return finish();
}
