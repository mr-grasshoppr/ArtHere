// Following newsletter readers onto the site. Links in an issue carry its name
// (never the reader's), the browser tab remembers it until it is closed, and
// every analytics event from that tab says which issue brought the visit.
// Dependency-free: shared by the emails, the browser tracker and the admin page.

export const VISIT_KEY = 'arthere-newsletter';

const SITE_LINK = /^https:\/\/artishere\.org(?=[/?#]|$)/;
const NAME = /^[a-z0-9-]{1,60}$/;

/**
 * Names the links in an issue. <a data-link="watch-mac" href="https://artishere.org/stories">
 * becomes .../stories?utm_source=newsletter&utm_campaign=<issue>&utm_content=watch-mac.
 * Links to other sites are left alone. Only for emails: on the web version the
 * tab already knows its visit, and clicks are named by data-link instead.
 */
export function nameLinks(html: string, campaign: string): string {
  return html.replace(/<a\b[^>]*>/gi, (tag) => {
    const link = tag.match(/\sdata-link="([a-z0-9-]+)"/)?.[1];
    if (!link) return tag;
    const out = tag.replace(/\shref="([^"]+)"/, (whole, href: string) => {
      if (!SITE_LINK.test(href)) return whole;
      const [base, hash] = href.split('#');
      const params = `utm_source=newsletter&amp;utm_campaign=${campaign}&amp;utm_content=${link}`;
      return ` href="${base}${base.includes('?') ? '&amp;' : '?'}${params}${hash ? `#${hash}` : ''}"`;
    });
    return out.replace(/\sdata-link="[^"]*"/, '');
  });
}

/** email: a link in the email. shared: a friend's share link, or "Sign up here"
 *  in a forwarded copy. web: opened the web version directly. */
export type VisitVia = 'email' | 'shared' | 'web';

export interface NewsletterVisit {
  nl: string;
  nlVia: VisitVia;
  nlLink?: string;
}

/** Whether this address says the visitor came from a newsletter. */
export function visitFromUrl(pathname: string, search: string): NewsletterVisit | null {
  const q = new URLSearchParams(search);
  const campaign = q.get('utm_campaign') ?? '';
  if (q.get('utm_source') === 'newsletter' && NAME.test(campaign)) {
    const link = q.get('utm_content') ?? '';
    return { nl: campaign, nlVia: 'email', ...(NAME.test(link) ? { nlLink: link } : {}) };
  }
  const slug = pathname.match(/^\/newsletter\/([^/]+)\/?$/)?.[1];
  if (!slug || slug === 'unsubscribe' || !NAME.test(slug)) return null;
  if (q.get('from') === 'test' || q.get('me') === 'test') return null; // a test email
  if (q.get('from')) return { nl: slug, nlVia: 'shared' };
  const me = q.get('me');
  if (me && me !== 'web') return { nl: slug, nlVia: 'email', nlLink: 'share-button' };
  return { nl: slug, nlVia: 'web' };
}

/**
 * The visit this tab belongs to. The first arrival from an issue wins, so
 * clicking onward from the web version doesn't turn a shared visit into an
 * emailed one; arriving from a different issue starts a new visit.
 */
export function resolveVisit(stored: NewsletterVisit | null, here: NewsletterVisit | null): { visit: NewsletterVisit | null; isNew: boolean } {
  if (here && here.nl !== stored?.nl) return { visit: here, isNew: true };
  return { visit: stored, isNew: false };
}

// ── Reporting ───────────────────────────────────────────────────────────────

export interface VisitEvent {
  type: string;
  kind: string;
  targetId: string | null;
  path: string;
  meta: unknown;
}

export interface VisitStats {
  visits: Record<VisitVia, number>;
  total: number;
  pageviews: number;
  /** Pages, artists and places seen, most viewed first. */
  viewed: { kind: string; targetId: string; count: number }[];
  /** Forms sent: sign-ups, messages, event submissions. */
  forms: { name: string; count: number }[];
  /** Named links clicked on the issue's own web page. */
  webClicks: { link: string; count: number }[];
  /** Clicks from the rest of the site to other sites, or to email us. */
  outbound: { targetId: string; count: number }[];
}

export function summarizeVisits(events: VisitEvent[]): VisitStats {
  const visits: Record<VisitVia, number> = { email: 0, shared: 0, web: 0 };
  const viewed = new Map<string, number>();
  const forms = new Map<string, number>();
  const webClicks = new Map<string, number>();
  const outbound = new Map<string, number>();
  const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  const ranked = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  let pageviews = 0;
  for (const e of events) {
    const m = (e.meta ?? {}) as { nlNew?: unknown; nlVia?: unknown; webLink?: unknown };
    if (m.nlNew === true && typeof m.nlVia === 'string' && m.nlVia in visits) visits[m.nlVia as VisitVia]++;
    if (e.type === 'pageview') {
      pageviews++;
      if (e.targetId) add(viewed, `${e.kind}\n${e.targetId}`);
    } else if (e.type === 'click') {
      if (typeof m.webLink === 'string') add(webClicks, m.webLink);
      else if (e.kind === 'form' && e.targetId) add(forms, e.targetId);
      else if ((e.kind === 'outbound' || e.kind === 'contact') && e.targetId) add(outbound, e.kind === 'contact' ? 'email or phone link' : e.targetId);
    }
  }
  return {
    visits,
    total: visits.email + visits.shared + visits.web,
    pageviews,
    viewed: ranked(viewed).map(([k, count]) => ({ kind: k.split('\n')[0], targetId: k.split('\n')[1], count })),
    forms: ranked(forms).map(([name, count]) => ({ name, count })),
    webClicks: ranked(webClicks).map(([link, count]) => ({ link, count })),
    outbound: ranked(outbound).map(([targetId, count]) => ({ targetId, count })),
  };
}
