// The unsubscribe page against a stand-in database: Ana's link, which may
// have been forwarded to a friend.
import { writeFileSync } from 'fs';
import React, { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';

const stops = vi.hoisted(() => new Map<string, string>());
vi.mock('@/lib/db', () => ({
  prisma: {
    newsletterRecipient: {
      findUnique: async ({ where }: { where: { unsubToken: string } }) => (where.unsubToken === 'ana' ? { email: 'ana@gmail.com' } : null),
    },
    emailSuppression: {
      findUnique: async ({ where }: { where: { email: string } }) => (stops.has(where.email) ? { reason: stops.get(where.email) } : null),
      upsert: async ({ where, create, update }: { where: { email: string }; create: { reason: string }; update: { reason?: string } }) => {
        stops.set(where.email, stops.has(where.email) ? (update.reason ?? stops.get(where.email)!) : create.reason);
      },
      deleteMany: async ({ where }: { where: { email: string; reason: string } }) => {
        if (stops.get(where.email) === where.reason) stops.delete(where.email);
      },
    },
  },
}));
vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Error(url); } }));

type Props = { children?: ReactNode; action?: unknown };
type Action = (f: FormData) => Promise<void>;

async function open(query: string) {
  const { default: Page } = await import('./page');
  const tree = await Page({ searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(query))) });
  let action: Action | undefined;
  const html = renderToStaticMarkup(React.createElement(React.Fragment, null, render(tree)));
  if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/unsub-${query.replace(/\W+/g, '-')}-${stops.size}.html`, html);
  return { html, press: async () => {
    const f = new FormData();
    f.set('token', new URLSearchParams(query).get('token') ?? '');
    return action!(f).then(() => '', (e: Error) => e.message.split('?')[1]);
  } };

  function render(n: ReactNode): ReactNode {
    if (Array.isArray(n)) return n.map(render);
    if (!isValidElement(n)) return n;
    const el = n as ReactElement<Props>;
    if (typeof el.props.action === 'function') action = el.props.action as Action;
    const extra = el.props.action ? { action: undefined } : {};
    return el.props.children === undefined
      ? el
      : React.cloneElement(el, extra, ...React.Children.toArray(el.props.children).map(render));
  }
}

beforeEach(() => stops.clear());

it('says whose subscription it is, and does nothing until the button', async () => {
  const p = await open('token=ana');
  expect(p.html).toContain('a••@gmail.com');
  expect(p.html).not.toContain('ana@gmail.com');
  expect(p.html).toContain('Not your address?');
  expect(stops.size).toBe(0);
});

it('unsubscribes, then Undo puts them back', async () => {
  const next = await (await open('token=ana')).press();
  expect(stops.get('ana@gmail.com')).toBe('unsubscribed');
  const done = await open(next);
  expect(done.html).toContain('You’re unsubscribed');
  const after = await done.press();
  expect(stops.size).toBe(0);
  expect((await open(after)).html).toContain('back on the list');
});

it('opening an old link later does not offer Undo', async () => {
  stops.set('ana@gmail.com', 'unsubscribed');
  const p = await open('token=ana');
  expect(p.html).toContain('Already unsubscribed');
  expect(p.html).not.toContain('Undo');
});

it('never undoes a spam complaint', async () => {
  stops.set('ana@gmail.com', 'complained');
  expect((await open('token=ana&done=1')).html).not.toContain('Undo');
});

it('explains a link that is missing or wrong', async () => {
  expect((await open('token=nope')).html).toContain('doesn’t work');
  expect((await open('')).html).toContain('hello@artishere.org');
});
