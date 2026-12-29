// Sending to named people only, against a stand-in database.
import { beforeEach, expect, it, vi } from 'vitest';

type Row = { id: string; email: string; sources: string[]; status: string; batchId: string | null; unsubToken: string; shareCode: string };
const { rows } = vi.hoisted(() => ({ rows: [] as Row[] }));

vi.mock('./newsletter-server', () => ({ loadAudience: async () => [] }));
vi.mock('./db', () => ({
  prisma: {
    newsletterCampaign: { upsert: async () => ({ id: 'c1' }) },
    emailSuppression: { findMany: async () => [] },
    $transaction: (all: Promise<unknown>[]) => Promise.all(all),
    newsletterRecipient: {
      createMany: async () => ({}),
      count: async () => 0,
      groupBy: async ({ by }: { by: string[] }) => by[0] === 'batchId' ? [] :
        [...new Set(rows.map((r) => r.status))].map((status) => ({ status, _count: { _all: rows.filter((r) => r.status === status).length } })),
      findMany: async ({ where }: { where: { batchId?: string; status?: string } }) =>
        rows.filter((r) => (where.batchId ? r.batchId === where.batchId : r.status === where.status)),
      update: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => Object.assign(rows.find((r) => r.id === where.id)!, data),
      updateMany: async ({ where, data }: { where: { id?: { in: string[] } }; data: Partial<Row> }) => {
        const hit = rows.filter((r) => where.id?.in.includes(r.id));
        hit.forEach((r) => Object.assign(r, data));
        return { count: hit.length };
      },
    },
  },
}));

import { sendCampaign } from './newsletter-send';

const issue = { slug: 's', subject: 'Hi', html: '<p>Hi</p>' } as Parameters<typeof sendCampaign>[0];
const send = vi.fn(async (mail: { to: string[] }[]) => ({ data: { data: mail.map((_, i) => ({ id: `r${i}` })) }, error: null }));
const go = (only: string[]) => sendCampaign(issue, 'me', { resend: { batch: { send } } as never, from: 'f', mailingAddress: 'm', only });

beforeEach(() => {
  send.mockClear();
  rows.splice(0, rows.length, ...['a', 'b', 'c'].map((x) => ({ id: x, email: `${x}@x.org`, sources: ['contact'], status: 'queued', batchId: null, unsubToken: x, shareCode: x })));
});

it('sends to the named people and leaves the rest queued', async () => {
  const r = await go(['b@x.org', 'c@x.org']);
  expect(send.mock.calls[0][0].flatMap((m) => m.to)).toEqual(['b@x.org', 'c@x.org']);
  expect(r).toMatchObject({ sent: 2, remaining: 1 });
});

it('sends nothing at all if one of them is not waiting', async () => {
  const r = await go(['b@x.org', 'nobody@x.org']);
  expect(send).not.toHaveBeenCalled();
  expect(r.sent).toBe(0);
  expect(r.stopped).toContain('nobody@x.org');
});
