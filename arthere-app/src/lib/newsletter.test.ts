import { describe, expect, it } from 'vitest';
import { fillTemplate, htmlToText, maskEmail, mergeAudience, normalizeUrl, readContacts, summarize, type EventRow, allowance, elapsed } from './newsletter';

const at = (s: number) => new Date(Date.UTC(2026, 11, 23, 18, 0, s));
const ev = (eventType: string, recipientEmail: string, s: number, clickedUrl: string | null = null): EventRow =>
  ({ eventType: `email.${eventType}`, recipientEmail, occurredAt: at(s), clickedUrl });

describe('mergeAudience', () => {
  it('gives one copy to someone on several lists, whatever the capitals', () => {
    const r = mergeAudience([
      { email: 'Ana@x.org', source: 'survey' },
      { email: 'ana@x.org ', name: 'Ana', source: 'artist' },
    ], new Set());
    expect(r).toEqual([{ email: 'ana@x.org', name: 'Ana', sources: ['survey', 'artist'] }]);
  });
  it('drops suppressed and unusable addresses, and puts artists first', () => {
    const r = mergeAudience([
      { email: 'c@x.org', source: 'contact' }, { email: 'gone@x.org', source: 'artist' },
      { email: 'nope', source: 'artist' }, { email: null, source: 'place' }, { email: 'z@x.org', source: 'artist' },
    ], new Set(['gone@x.org']));
    expect(r.map((m) => m.email)).toEqual(['z@x.org', 'c@x.org']);
  });
});

describe('readContacts', () => {
  it('reads first/last names, quoted cells and a stray bracket', () => {
    const r = readContacts('\uFEFFFirst,Last,affiliation,email,notes\r\nBo,Lee,"Arts, Inc",<Bo@x.org>,met\r\nNo,Mail,,,\r\nBo,Again,,bo@x.org,\r\n');
    expect(r.contacts).toEqual([{ email: 'bo@x.org', name: 'Bo Lee', note: 'Arts, Inc; met' }]);
    expect(r.badRows).toEqual([3]);
  });
  it('explains a file with no email column', () => {
    expect(readContacts('name\nBo').error).toMatch(/email/);
  });
});

describe('fillTemplate', () => {
  const v = { baseUrl: 'https://a.org', mailingAddress: 'PO Box 1 & Co', unsubscribeUrl: 'https://a.org/u?t=1', shareUrl: 's', signupUrl: 'f', updateUrl: 'https://a.org/my-art-here' };
  it('fills and escapes', () => {
    expect(fillTemplate('{{BASE_URL}} {{MAILING_ADDRESS}}', v)).toBe('https://a.org PO Box 1 &amp; Co');
  });
  it('refuses to leave a placeholder behind', () => {
    expect(() => fillTemplate('{{OOPS}}', v)).toThrow(/OOPS/);
  });
});

it('htmlToText keeps headings that are pictures, once', () => {
  const t = htmlToText('<h2><span><img src="a.png" alt="It&rsquo;s all you"></span><span><img src="b.png" alt="It&rsquo;s all you"></span></h2><p>Thanks <img src="c.png" alt="photo"></p>');
  expect(t).toBe('It’s all you\nThanks');
});

it('htmlToText keeps buttons that are pictures, but not other linked pictures', () => {
  const t = htmlToText('<td><a class="btn" href="https://a.org"><img src="b.png" alt="Get in touch"></a></td><td><a href="https://b.org"><img src="c.png" alt="A map"></a></td>');
  expect(t).toBe('Get in touch (https://a.org)');
});

it('htmlToText keeps words and links, not styles', () => {
  const t = htmlToText('<head><title>x</title></head><style>a{}</style><p>Hi&nbsp;there</p><p><a href="https://a.org/?a=1&amp;b=2"><b>Go</b></a></p>');
  expect(t).toBe('Hi there\nGo (https://a.org/?a=1&b=2)');
});

it('normalizeUrl groups the same link across people', () => {
  expect(normalizeUrl('https://artishere.org/newsletter/yir?me=abc')).toBe('artishere.org/newsletter/yir (share)');
  expect(normalizeUrl('https://artishere.org/newsletter/yir?from=abc#signup')).toBe('artishere.org/newsletter/yir (sign up)');
  expect(normalizeUrl('https://artishere.org/stories/?utm_source=x')).toBe('artishere.org/stories');
  expect(normalizeUrl('https://artishere.org/my-art-here?nl=abc')).toBe('artishere.org/my-art-here');
});

describe('summarize', () => {
  it('counts people, not repeat events, and ranks links by people', () => {
    const s = summarize([
      ev('delivered', 'a', 0), ev('delivered', 'b', 0), ev('opened', 'a', 20), ev('opened', 'a', 30),
      ev('clicked', 'a', 40, 'https://x.org/one'), ev('clicked', 'a', 50, 'https://x.org/one'),
      ev('clicked', 'b', 40, 'https://x.org/two'), ev('clicked', 'a', 60, 'https://x.org/two'),
    ]);
    expect(s).toMatchObject({ delivered: 2, opened: 1, clicked: 2, clickRate: 100 });
    expect(s.links[0]).toEqual({ url: 'x.org/two', people: 2, clicks: 2 });
  });
  it('ignores security scanners and unsubscribe clicks', () => {
    const s = summarize([
      ev('delivered', 'a', 0), ev('clicked', 'a', 2, 'https://x.org/one'),
      ev('delivered', 'b', 0), ev('clicked', 'b', 40, 'https://a.org/newsletter/unsubscribe?token=1'),
      ev('delivered', 'c', 0), ...[1, 2, 3, 4].map((n) => ev('clicked', 'c', 40, `https://x.org/${n}`)),
    ]);
    expect(s.clicked).toBe(0);
    expect(s.scannerClicks).toBe(5);
    expect(s.people.get('a')?.scanner).toBe(true);
  });
});

it('tells a security scan from a person opening it', () => {
  const burst = (who: string) => [1, 2, 3, 4].map((n) => ev('clicked', who, 30, `https://x.org/${n}`));
  const s = summarize([
    ev('delivered', 'scan', 0), ev('opened', 'scan', 8), ...burst('scan'),
    ev('delivered', 'both', 0), ev('opened', 'both', 1600), ev('opened', 'both', 15), ...burst('both'),
    ev('delivered', 'instant', 0), ev('opened', 'instant', 1),
    ev('delivered', 'quick', 0), ev('opened', 'quick', 16),
  ]);
  expect(s).toMatchObject({ opened: 2, scanOnlyOpens: 2 });
  expect(s.people.get('both')).toMatchObject({ opened: true, opens: [{ at: at(15), scan: true }, { at: at(1600), scan: false }] });
  expect(s.people.get('quick')?.opened).toBe(true);
});

it('elapsed reads like a person would say it', () => {
  const after = (s: number) => elapsed(at(0), at(s));
  expect([after(-1), after(59), after(1645), after(7200), after(11100), after(86400), after(200000)])
    .toEqual(['under 1 min', 'under 1 min', '27 min', '2 hr', '3 hr 5 min', '1 day', '2 days']);
});

it('maskEmail shows just enough to recognize your own address', () => {
  expect(maskEmail('ana@gmail.com')).toBe('a••@gmail.com');
});

it('allowance: 20 on day one, 80 on day two, never more on a repeat run', () => {
  expect([allowance(0, 20), allowance(20, 20), allowance(0), allowance(20), allowance(0, 500)]).toEqual([20, 0, 80, 60, 80]);
});
