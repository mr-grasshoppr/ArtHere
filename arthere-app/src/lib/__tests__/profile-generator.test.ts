import { describe, expect, it } from 'vitest';
import { extractImageCandidates, findAboutLinks, linkTypeForUrl, mergeLinks, parseLinkInput, sanitizeArtistDraft } from '../profile-generator';

describe('parseLinkInput', () => {
  it('splits lines, fixes bare domains and handles, dedupes', () => {
    expect(parseLinkInput('example.com\n@maker, https://example.com/\nnot a link')).toEqual(['https://example.com', 'https://instagram.com/maker']);
  });
});

describe('linkTypeForUrl', () => {
  it('classifies by host', () => {
    expect(linkTypeForUrl('https://www.instagram.com/x')).toBe('INSTAGRAM');
    expect(linkTypeForUrl('https://vimeo.com/1')).toBe('VIDEO');
    expect(linkTypeForUrl('https://x.com')).toBe('WEBSITE');
  });
});

describe('extractImageCandidates', () => {
  it('puts og:image first, drops chrome, resolves relative urls', () => {
    const html = '<img src="/logo.png"><img src="/a.jpg" width="50"><img src="/art.jpg"><img srcset="/s.jpg 400w, /l.jpg 1200w">';
    expect(extractImageCandidates(html, 'https://s.com/p', 'https://s.com/og.jpg')).toEqual(['https://s.com/og.jpg', 'https://s.com/art.jpg', 'https://s.com/l.jpg']);
  });
});

describe('findAboutLinks', () => {
  it('finds same-site about pages only', () => {
    const html = '<a href="/about">About</a><a href="https://other.com/about">About</a><a href="/shop">Shop</a>';
    expect(findAboutLinks(html, 'https://s.com/')).toEqual(['https://s.com/about']);
  });
});

describe('mergeLinks', () => {
  it('keeps typed links and only adds model links seen on the pages', () => {
    const sources = [{ url: 'https://s.com', ok: true, text: 'find me at etsy.com/shop/s', images: [] }];
    const out = mergeLinks(['https://s.com'], [{ type: 'SHOP', url: 'https://etsy.com/shop/s' }, { type: 'OTHER', url: 'https://made-up.com' }], sources);
    expect(out.map((l) => l.url)).toEqual(['https://s.com', 'https://etsy.com/shop/s']);
  });
});

describe('sanitizeArtistDraft', () => {
  it('rejects off-list mediums and offerings', () => {
    const d = sanitizeArtistDraft({ medium: ['painting', 'Basketweaving'], offerings: ['classes', 'bogus'], bio: ' hi ' }, [], [], ['Painting']);
    expect(d.medium).toEqual(['Painting']);
    expect(d.offerings).toEqual(['classes']);
    expect(d.bio).toBe('hi');
  });
});
