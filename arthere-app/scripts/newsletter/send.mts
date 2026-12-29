// Sends a newsletter issue. Does nothing but report unless told to.
//   npx tsx --env-file=.env.local --env-file=.env.newsletter scripts/newsletter/send.mts <slug>                  dry run
//   npx tsx --env-file=.env.local --env-file=.env.newsletter scripts/newsletter/send.mts <slug> --test <email>   one test copy
//   npx tsx --env-file=.env.local --env-file=.env.newsletter scripts/newsletter/send.mts <slug> --send           the real thing
// Add --limit 20 to send to only 20 people today (dry run: shows who).
// Add --only a@x.org,b@x.org to send to just those people, who must be on the list.
// Over the daily cap it sends the first part; run --send again the next day.
import { prisma } from '@/lib/db';
import { resend } from '@/lib/resend';
import { DAILY_CAP, SOURCE_LABEL, allowance, rank, type AudienceSource } from '@/lib/newsletter';
import { loadAudience } from '@/lib/newsletter-server';
import { buildEmail, sendCampaign, sendTest } from '@/lib/newsletter-send';
import { getNewsletter } from '@/newsletters';

const [slug, ...flags] = process.argv.slice(2);
const n = getNewsletter(slug ?? '');
if (!n) throw new Error(`No newsletter called "${slug}"`);

const from = process.env.NEWSLETTER_FROM ?? 'Art Here <hello@news.artishere.org>';
const mailingAddress = process.env.NEWSLETTER_MAILING_ADDRESS ?? '';
const limitAt = flags.indexOf('--limit');
const limit = limitAt >= 0 ? Number(flags[limitAt + 1]) : undefined;
if (limit !== undefined && !(Number.isInteger(limit) && limit > 0)) throw new Error('--limit needs a whole number, like --limit 20');
const onlyAt = flags.indexOf('--only');
const only = onlyAt >= 0 ? (flags[onlyAt + 1] ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean) : undefined;
if (only && (!only.length || only.some((e) => !e.includes('@')))) throw new Error('--only needs email addresses, like --only a@x.org,b@x.org');
const options = { resend, from, mailingAddress, limit, only, log: console.log };

// Every image has to be live before the email that points at it goes out.
async function checkImages() {
  const { html } = buildEmail(n!, { email: 'x@example.com', unsubToken: 'x', shareCode: 'x' }, 'test', options);
  const urls = [...new Set([...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]))];
  const bad: string[] = [];
  for (const u of urls) if (!(await fetch(u, { method: 'HEAD' }).catch(() => null))?.ok) bad.push(u);
  return bad;
}

const testAt = flags.indexOf('--test');
const live = flags.includes('--send');
try {
  if (testAt >= 0 || live) {
    if (!mailingAddress) throw new Error('Set NEWSLETTER_MAILING_ADDRESS first: the law requires a postal address in the footer.');
    const missing = await checkImages();
    if (missing.length) throw new Error(`These images are not live yet:\n${missing.join('\n')}`);
  }
  if (testAt >= 0) {
    const to = flags[testAt + 1];
    if (!to?.includes('@')) throw new Error('--test needs an email address');
    await sendTest(n, to, options);
    console.log('Test sent.');
  } else if (live) {
    const r = await sendCampaign(n, process.env.USER ?? 'script', options);
    console.log(`Sent now: ${r.sent}. Still to go: ${r.remaining}. Skipped (unsubscribed): ${r.skipped}.`);
    if (r.stopped) { console.log(r.stopped); process.exitCode = 1; }
    else if (r.remaining) console.log('Daily limit reached. Run the same command after 4pm Pacific or tomorrow.');
  } else if (only) {
    const listed = new Set((await loadAudience()).map((p) => p.email));
    const sent = new Set((await prisma.newsletterRecipient.findMany({ where: { campaign: { slug }, status: { not: 'queued' } }, select: { email: true } })).map((r) => r.email));
    console.log(`DRY RUN. "${n.subject}" from ${from}, only to:`);
    for (const e of only) console.log(`  ${e}: ${!listed.has(e) ? 'NOT ON THE LIST' : sent.has(e) ? 'ALREADY SENT OR SKIPPED' : 'ready'}`);
  } else {
    const people = await loadAudience();
    const counts = new Map<string, number>();
    for (const p of people) for (const s of p.sources) counts.set(s, (counts.get(s) ?? 0) + 1);
    console.log(`DRY RUN. "${n.subject}" from ${from}`);
    const first = Math.min(allowance(0, limit), people.length);
    const second = Math.min(DAILY_CAP, people.length - first);
    console.log(`${people.length} people: ${first} on day one, ${second} on day two, ${people.length - first - second} after that.`);
    if (limit) {
      const order = [...people].sort((a, b) => rank(a.sources) - rank(b.sources) || a.email.localeCompare(b.email));
      console.log('Day one:');
      for (const p of order.slice(0, first)) console.log(`  ${p.name ?? '(no name)'} <${p.email}> ${p.sources.map((s) => SOURCE_LABEL[s]).join(', ')}`);
    }
    for (const [s, c] of counts) console.log(`  ${SOURCE_LABEL[s as AudienceSource]}: ${c}`);
    if (!mailingAddress) console.log('Still needed: NEWSLETTER_MAILING_ADDRESS');
  }
} finally {
  await prisma.$disconnect();
}
