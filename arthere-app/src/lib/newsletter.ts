// The newsletter's pure logic: who gets it, filling in the
// template, and turning webhook events into numbers. No database or network
// here, so all of it is unit tested. The I/O lives in newsletter-server.ts.
import { isValidEmail } from './email';

export const TEST_CAMPAIGN_ID = 'test';

/**
 * Newsletter emails per UTC day. Resend's free tier allows 100 a day for the
 * whole account, sign-in links included, so this leaves room for those.
 */
export const DAILY_CAP = 80;

/** How many more may go out today. A smaller limit lowers the cap for the whole
 *  day, so running the same command twice can't send a second helping. */
export function allowance(sentToday: number, limit = DAILY_CAP): number {
  return Math.max(0, Math.min(DAILY_CAP, limit) - sentToday);
}

export type AudienceSource = 'artist' | 'place' | 'homepage' | 'survey' | 'share' | 'contact';

export const SOURCE_LABEL: Record<AudienceSource, string> = {
  artist: 'Artist',
  place: 'Place',
  homepage: 'Homepage sign-up',
  survey: 'Survey opt-in',
  share: 'Shared newsletter',
  contact: 'Your contacts',
};

/** Who goes first when a send has to be split over two days. */
const PRIORITY: AudienceSource[] = ['artist', 'place', 'homepage', 'share', 'survey', 'contact'];

export interface AudienceEntry {
  email: string | null;
  name?: string | null;
  source: AudienceSource;
}

export interface AudienceMember {
  email: string;
  name: string | null;
  sources: AudienceSource[];
}

/** One row per address, however many lists it is on, minus anyone suppressed. */
export function mergeAudience(entries: AudienceEntry[], suppressed: Set<string>): AudienceMember[] {
  const byEmail = new Map<string, AudienceMember>();
  for (const e of entries) {
    const email = (e.email ?? '').trim().toLowerCase();
    if (!isValidEmail(email) || suppressed.has(email)) continue;
    const m = byEmail.get(email) ?? { email, name: null, sources: [] };
    if (!m.sources.includes(e.source)) m.sources.push(e.source);
    m.name ??= e.name?.trim() || null;
    byEmail.set(email, m);
  }
  return [...byEmail.values()].sort(
    (a, b) => rank(a.sources) - rank(b.sources) || a.email.localeCompare(b.email)
  );
}

export function rank(sources: string[]): number {
  const found = sources.map((s) => PRIORITY.indexOf(s as AudienceSource)).filter((i) => i >= 0);
  return found.length ? Math.min(...found) : PRIORITY.length;
}

/** "ana@gmail.com" as "a••@gmail.com": enough to recognize your own. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  return `${email.slice(0, 1)}••${email.slice(at)}`;
}

// ── Contacts file ───────────────────────────────────────────────────────────

/** Minimal CSV reader: quoted cells, doubled quotes, CRLF, BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const t = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

export interface ContactRow { email: string; name: string | null; note: string | null }

/**
 * Reads a contacts CSV. Needs an "email" column; picks up name (or first and
 * last), affiliation, notes and how_i_know_them when present. Stray
 * punctuation pasted around an address ("<a@b.org>") is dropped.
 */
export function readContacts(text: string): { contacts: ContactRow[]; badRows: number[]; error?: string } {
  const rows = parseCsv(text);
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const at = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
  const iEmail = col('email', 'email_address', 'e-mail');
  if (iEmail < 0) return { contacts: [], badRows: [], error: 'The file needs a column called "email".' };
  const iName = col('name', 'full_name');
  const iFirst = col('first', 'first_name');
  const iLast = col('last', 'last_name');
  const notes = [col('affiliation', 'organization'), col('notes', 'note'), col('how_i_know_them')];

  const seen = new Map<string, ContactRow>();
  const badRows: number[] = [];
  rows.slice(1).forEach((r, i) => {
    const email = at(r, iEmail).toLowerCase().replace(/^[<"'\s]+|[>"'\s,;]+$/g, '');
    if (!isValidEmail(email)) { badRows.push(i + 2); return; }
    if (seen.has(email)) return;
    seen.set(email, {
      email,
      name: at(r, iName) || [at(r, iFirst), at(r, iLast)].filter(Boolean).join(' ') || null,
      note: notes.map((n) => at(r, n)).filter(Boolean).join('; ') || null,
    });
  });
  return { contacts: [...seen.values()], badRows };
}

// ── Template ────────────────────────────────────────────────────────────────

export interface TemplateValues {
  baseUrl: string;
  mailingAddress: string;
  unsubscribeUrl: string;
  shareUrl: string;
  /** "Did a friend send you this?": the web version, at the sign-up form. */
  signupUrl: string;
  /** Where "Update your profile" goes. */
  updateUrl: string;
}

const escapeAttr = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function fillTemplate(html: string, v: TemplateValues): string {
  const out = html
    .replaceAll('{{BASE_URL}}', escapeAttr(v.baseUrl))
    .replaceAll('{{MAILING_ADDRESS}}', escapeAttr(v.mailingAddress))
    .replaceAll('{{UNSUBSCRIBE_URL}}', escapeAttr(v.unsubscribeUrl))
    .replaceAll('{{SHARE_URL}}', escapeAttr(v.shareUrl))
    .replaceAll('{{SIGNUP_URL}}', escapeAttr(v.signupUrl))
    .replaceAll('{{UPDATE_URL}}', escapeAttr(v.updateUrl));
  const left = out.match(/\{\{[A-Z_]+\}\}/);
  if (left) throw new Error(`Newsletter template has an unfilled ${left[0]}`);
  return out;
}

/** Plain-text part, from the finished HTML. Links keep their address. */
export function htmlToText(html: string): string {
  const decode = (s: string) =>
    s.replace(/&nbsp;|&#160;/g, ' ').replace(/&zwnj;|&#8204;|&#847;|&shy;/g, '')
      .replace(/&rsquo;|&#8217;|&#39;/g, '’').replace(/&middot;|&#183;/g, '·').replace(/&rarr;|&#8594;/g, '→').replace(/&copy;/g, '©')
      .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return decode(
    html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(head|style|script|title)\b[\s\S]*?<\/\1>/gi, '')
      // A heading or line made only of pictures becomes its first picture's alt text.
      .replace(/<(h[1-3]|p)\b[^>]*>(?:\s*<(?!\/\1>)[^>]*>)+\s*<\/\1>/gi, (block) => `${block.match(/\balt="([^"]+)"/)?.[1] ?? ''}\n`)
      .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (tag, href: string, inner: string) => {
        // Buttons are pictures, so their words are in the alt text.
        const alt = tag.startsWith('<a class="btn"') ? inner.match(/\balt="([^"]+)"/)?.[1] : '';
        const label = inner.replace(/<[^>]+>/g, '').trim() || alt;
        return label ? `${label} (${href})` : '';
      })
      .replace(/<br\s*\/?>|<\/(p|h\d|tr|li|div|td)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ── Reporting ───────────────────────────────────────────────────────────────

export interface EventRow {
  eventType: string;
  occurredAt: Date;
  recipientEmail: string;
  clickedUrl: string | null;
}

/**
 * Clicks that look like a mail security scanner following every link rather
 * than a person: within 10 seconds of delivery, or four or more different
 * links inside three seconds. Returns the suspicious events.
 */
export function scannerClicks<T extends EventRow>(events: T[]): Set<T> {
  const flagged = new Set<T>();
  const byPerson = new Map<string, T[]>();
  for (const e of events) byPerson.set(e.recipientEmail, [...(byPerson.get(e.recipientEmail) ?? []), e]);
  for (const list of byPerson.values()) {
    const delivered = list.filter((e) => e.eventType === 'email.delivered').map((e) => +e.occurredAt);
    const deliveredAt = delivered.length ? Math.min(...delivered) : null;
    const clicks = list.filter((e) => e.eventType === 'email.clicked').sort((a, b) => +a.occurredAt - +b.occurredAt);
    for (const c of clicks) {
      if (deliveredAt !== null && +c.occurredAt - deliveredAt < 10_000) flagged.add(c);
      const burst = clicks.filter((o) => +o.occurredAt >= +c.occurredAt && +o.occurredAt - +c.occurredAt <= 3_000);
      if (new Set(burst.map((o) => o.clickedUrl)).size >= 4) burst.forEach((o) => flagged.add(o));
    }
  }
  return flagged;
}

/**
 * Opens that look like a security scanner loading the pictures: within five
 * seconds of delivery, or within a minute of a scanner's burst of clicks.
 * A person who opens it later still counts.
 */
export function scannerOpens<T extends EventRow>(events: T[], clicks: Set<T> = scannerClicks(events)): Set<T> {
  const deliveredAt = new Map<string, number>();
  for (const e of events) {
    if (e.eventType === 'email.delivered') deliveredAt.set(e.recipientEmail, Math.min(+e.occurredAt, deliveredAt.get(e.recipientEmail) ?? Infinity));
  }
  return new Set(events.filter((e) => {
    if (e.eventType !== 'email.opened') return false;
    const d = deliveredAt.get(e.recipientEmail);
    return (d !== undefined && +e.occurredAt - d <= 5_000) ||
      [...clicks].some((c) => c.recipientEmail === e.recipientEmail && Math.abs(+c.occurredAt - +e.occurredAt) <= 60_000);
  }));
}

/** "27 min", "3 hr 5 min", "2 days": how long after the send something happened. */
export function elapsed(from: Date, to: Date): string {
  const min = Math.floor(Math.max(0, +to - +from) / 60_000);
  if (min < 1) return 'under 1 min';
  if (min < 60) return `${min} min`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return min % 60 ? `${hr} hr ${min % 60} min` : `${hr} hr`;
  const days = Math.floor(hr / 24);
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** Unsubscribing is a click too, but not interest. */
export function isUnsubscribeUrl(url: string | null): boolean {
  return !!url && /\/newsletter\/unsubscribe/.test(url);
}

/** Groups the same link across people: drops tracking params and share codes. */
export function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.pathname.startsWith('/newsletter/')) return `${u.host}${u.pathname} (${u.searchParams.has('from') ? 'sign up' : 'share'})`;
    const link = u.searchParams.get('utm_content');
    for (const k of [...u.searchParams.keys()]) if (/^utm_|^me$|^from$|^nl$/.test(k)) u.searchParams.delete(k);
    return `${u.host.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}${u.search}${link ? ` (${link.replace(/-/g, ' ')})` : ''}`;
  } catch {
    return url;
  }
}

export interface PersonStats {
  delivered: boolean;
  bounced: boolean;
  /** Opened by a person, as far as we can tell. */
  opened: boolean;
  /** Every open in time order, scans marked. */
  opens: { at: Date; scan: boolean }[];
  clicks: number;
  urls: string[];
  scanner: boolean;
}

export interface CampaignStats {
  delivered: number;
  bounced: number;
  complained: number;
  opened: number;
  clicked: number;
  /** Share of delivered, 0 to 100. */
  clickRate: number;
  scannerClicks: number;
  /** People whose only opens look like security scans; not in `opened`. */
  scanOnlyOpens: number;
  links: { url: string; people: number; clicks: number }[];
  people: Map<string, PersonStats>;
}

export function summarize(events: EventRow[]): CampaignStats {
  const suspicious = scannerClicks(events);
  const scans = scannerOpens(events, suspicious);
  const people = new Map<string, PersonStats>();
  const links = new Map<string, { people: Set<string>; clicks: number }>();
  const complained = new Set<string>();
  for (const e of events) {
    const p = people.get(e.recipientEmail) ??
      { delivered: false, bounced: false, opened: false, opens: [], clicks: 0, urls: [], scanner: false };
    people.set(e.recipientEmail, p);
    if (e.eventType === 'email.delivered') p.delivered = true;
    else if (e.eventType === 'email.bounced') p.bounced = true;
    else if (e.eventType === 'email.opened') {
      const scan = scans.has(e);
      p.opens.push({ at: e.occurredAt, scan });
      if (!scan) p.opened = true;
    }
    else if (e.eventType === 'email.complained') complained.add(e.recipientEmail);
    else if (e.eventType === 'email.clicked' && !isUnsubscribeUrl(e.clickedUrl)) {
      if (suspicious.has(e)) { p.scanner = true; continue; }
      p.clicks++;
      const url = normalizeUrl(e.clickedUrl ?? 'unknown');
      if (!p.urls.includes(url)) p.urls.push(url);
      const l = links.get(url) ?? { people: new Set<string>(), clicks: 0 };
      l.people.add(e.recipientEmail);
      l.clicks++;
      links.set(url, l);
    }
  }
  const all = [...people.values()];
  for (const p of all) p.opens.sort((a, b) => +a.at - +b.at);
  // A click proves delivery even if the delivered event never arrived.
  const delivered = all.filter((p) => p.delivered || p.clicks > 0).length;
  const clicked = all.filter((p) => p.clicks > 0).length;
  return {
    delivered,
    bounced: all.filter((p) => p.bounced).length,
    complained: complained.size,
    opened: all.filter((p) => p.opened).length,
    clicked,
    clickRate: delivered ? Math.round((clicked / delivered) * 100) : 0,
    scannerClicks: suspicious.size,
    scanOnlyOpens: all.filter((p) => p.opens.length > 0 && !p.opened).length,
    links: [...links.entries()]
      .map(([url, l]) => ({ url, people: l.people.size, clicks: l.clicks }))
      .sort((a, b) => b.people - a.people || b.clicks - a.clicks),
    people,
  };
}
