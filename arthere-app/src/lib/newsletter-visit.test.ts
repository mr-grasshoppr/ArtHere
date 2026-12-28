import { describe, expect, it } from 'vitest';
import { nameLinks, resolveVisit, summarizeVisits, visitFromUrl } from './newsletter-visit';
import { normalizeUrl } from './newsletter';
import { NEWSLETTERS } from '@/newsletters';

describe('nameLinks', () => {
  it('names links to our site, before any #anchor, and leaves other links alone', () => {
    const html = '<a data-link="map" href="https://artishere.org/x?v=1#top">a</a><a data-link="ig" href="https://www.instagram.com/x">b</a><a data-link="home" href="https://artishere.org">c</a><a href="https://artishere.org/y">d</a>';
    expect(nameLinks(html, 'i')).toBe(
      '<a href="https://artishere.org/x?v=1&amp;utm_source=newsletter&amp;utm_campaign=i&amp;utm_content=map#top">a</a><a href="https://www.instagram.com/x">b</a><a href="https://artishere.org?utm_source=newsletter&amp;utm_campaign=i&amp;utm_content=home">c</a><a href="https://artishere.org/y">d</a>'
    );
  });
  it('does not touch look-alike hosts', () => {
    const a = '<a data-link="x" href="https://artishere.org.evil.com/">a</a>';
    expect(nameLinks(a, 'i')).toBe('<a href="https://artishere.org.evil.com/">a</a>');
  });
});

it('every link to our site in the newest issue has a name', () => {
  const unnamed = [...NEWSLETTERS[0].html.matchAll(/<a\b[^>]*href="https:\/\/artishere\.org[^>]*>/g)].map((m) => m[0]).filter((t) => !/\sdata-link="[a-z0-9-]+"/.test(t));
  expect(unnamed).toEqual([]);
});

it('normalizeUrl keeps two links to the same page apart', () => {
  expect(normalizeUrl('https://artishere.org/stories?utm_source=newsletter&utm_campaign=i&utm_content=mural-watch')).toBe('artishere.org/stories (mural watch)');
});

describe('visitFromUrl', () => {
  it('reads a named link', () => {
    expect(visitFromUrl('/stories', '?utm_source=newsletter&utm_campaign=2026-in-review&utm_content=mural-watch')).toEqual({ nl: '2026-in-review', nlVia: 'email', nlLink: 'mural-watch' });
  });
  it('tells shared, emailed and direct visits to the web version apart', () => {
    expect(visitFromUrl('/newsletter/i', '?from=abc')).toEqual({ nl: 'i', nlVia: 'shared' });
    expect(visitFromUrl('/newsletter/i', '?me=abc')).toEqual({ nl: 'i', nlVia: 'email', nlLink: 'share-button' });
    expect(visitFromUrl('/newsletter/i', '')).toEqual({ nl: 'i', nlVia: 'web' });
  });
  it('ignores everything else', () => {
    expect(visitFromUrl('/newsletter/i', '?me=test')).toBeNull();
    expect(visitFromUrl('/newsletter/unsubscribe', '?token=x')).toBeNull();
    expect(visitFromUrl('/stories', '?utm_source=newsletter&utm_campaign=<script>')).toBeNull();
    expect(visitFromUrl('/stories', '?utm_source=instagram&utm_campaign=i')).toBeNull();
  });
});

it('the first arrival from an issue wins; another issue starts a new visit', () => {
  const shared = { nl: 'i', nlVia: 'shared' as const };
  expect(resolveVisit(null, shared)).toEqual({ visit: shared, isNew: true });
  expect(resolveVisit(shared, { nl: 'i', nlVia: 'email' })).toEqual({ visit: shared, isNew: false });
  expect(resolveVisit(shared, { nl: 'j', nlVia: 'email' }).isNew).toBe(true);
  expect(resolveVisit(null, null)).toEqual({ visit: null, isNew: false });
});

it('summarizeVisits counts visits, pages, forms and web-page clicks separately', () => {
  const e = (type: string, kind: string, targetId: string, meta: object) => ({ type, kind, targetId, path: '/', meta });
  const s = summarizeVisits([
    e('pageview', 'place', 'imperfecta', { nl: 'i', nlVia: 'email', nlNew: true }),
    e('pageview', 'artist', 'ana', { nl: 'i', nlVia: 'email' }),
    e('pageview', 'page', '/newsletter/i', { nl: 'i', nlVia: 'shared', nlNew: true }),
    e('click', 'contact', 'mailto', { nl: 'i', nlVia: 'shared', webLink: 'contact-button' }),
    e('click', 'form', 'newsletter sign-up', { nl: 'i', nlVia: 'shared' }),
    e('click', 'outbound', 'ana.com', { nl: 'i', nlVia: 'email' }),
  ]);
  expect(s.visits).toEqual({ email: 1, shared: 1, web: 0 });
  expect([s.total, s.pageviews]).toEqual([2, 3]);
  expect(s.webClicks).toEqual([{ link: 'contact-button', count: 1 }]);
  expect(s.forms).toEqual([{ name: 'newsletter sign-up', count: 1 }]);
  expect(s.outbound).toEqual([{ targetId: 'ana.com', count: 1 }]);
});
