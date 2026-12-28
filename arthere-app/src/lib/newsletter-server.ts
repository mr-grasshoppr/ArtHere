// Database side of the newsletter. The rules live in newsletter.ts.
import { Prisma } from '@prisma/client';
import { prisma } from './db';
import { INVOLVEMENT_NEWS } from './survey-constants';
import { maskEmail, mergeAudience, readContacts, type AudienceEntry, type AudienceMember } from './newsletter';

export type SuppressionReason = 'unsubscribed' | 'bounced' | 'complained';

/** Everyone the next newsletter would go to. */
export async function loadAudience(): Promise<AudienceMember[]> {
  const [artists, places, signups, surveys, suppressed] = await Promise.all([
    prisma.artist.findMany({
      where: { isArchived: false, isPlaceholder: false, user: { isNot: null } },
      select: { name: true, user: { select: { email: true } } },
    }),
    prisma.place.findMany({
      where: { isArchived: false, inDirectory: true, user: { isNot: null } },
      select: { name: true, user: { select: { email: true } } },
    }),
    prisma.newsletterSignup.findMany({
      where: { isTest: false },
      select: { email: true, name: true, source: true },
    }),
    // Only the address: survey answers stay out of the newsletter entirely.
    prisma.surveyResponse.findMany({
      where: { isTest: false, email: { not: null }, involvementInterests: { has: INVOLVEMENT_NEWS } },
      select: { email: true },
    }),
    prisma.emailSuppression.findMany({ select: { email: true } }),
  ]);

  const entries: AudienceEntry[] = [
    ...artists.map((a) => ({ email: a.user!.email, name: a.name, source: 'artist' as const })),
    ...places.map((p) => ({ email: p.user!.email, name: p.name, source: 'place' as const })),
    ...signups.map((s) => ({
      email: s.email,
      name: s.name,
      source: s.source === 'contact' ? ('contact' as const) : s.source === 'share' ? ('share' as const) : ('homepage' as const),
    })),
    ...surveys.map((s) => ({ email: s.email, source: 'survey' as const })),
  ];
  return mergeAudience(entries, new Set(suppressed.map((s) => s.email)));
}

/** Never email this address again. A bounce or complaint outranks an unsubscribe. */
export async function suppress(address: string, reason: SuppressionReason): Promise<void> {
  const email = address.trim().toLowerCase();
  await prisma.emailSuppression.upsert({
    where: { email },
    create: { email, reason },
    update: reason === 'unsubscribed' ? {} : { reason },
  });
}

export async function unsubscribeByToken(token: string | null | undefined): Promise<boolean> {
  if (!token) return false;
  const r = await prisma.newsletterRecipient.findUnique({ where: { unsubToken: token }, select: { email: true } });
  if (!r) return false;
  await suppress(r.email, 'unsubscribed');
  return true;
}

export interface Subscription {
  maskedEmail: string;
  stopped: boolean;
  /** Only an unsubscribe can be undone, never a bounce or a complaint. */
  canUndo: boolean;
}

/** Whose copy of the newsletter an unsubscribe link came from. */
export async function subscriptionByToken(token: string | null | undefined): Promise<Subscription | null> {
  if (!token) return null;
  const r = await prisma.newsletterRecipient.findUnique({ where: { unsubToken: token }, select: { email: true } });
  if (!r) return null;
  const stop = await prisma.emailSuppression.findUnique({ where: { email: r.email }, select: { reason: true } });
  return { maskedEmail: maskEmail(r.email), stopped: !!stop, canUndo: stop?.reason === 'unsubscribed' };
}

/** The Undo button. Leaves a bounce or complaint in place. */
export async function resubscribeByToken(token: string | null | undefined): Promise<boolean> {
  if (!token) return false;
  const r = await prisma.newsletterRecipient.findUnique({ where: { unsubToken: token }, select: { email: true } });
  if (!r) return false;
  await prisma.emailSuppression.deleteMany({ where: { email: r.email, reason: 'unsubscribed' } });
  return true;
}

export interface ImportResult {
  added: number;
  alreadyListed: number;
  suppressed: number;
  badRows: number[];
  error?: string;
}

/**
 * Adds people from a contacts CSV. Never re-adds anyone who unsubscribed.
 * Someone already on the list as an artist, place or survey reader is saved
 * too, so they show up in Contact Tracking; each person still gets one copy.
 */
export async function importContacts(csv: string, apply: boolean): Promise<ImportResult> {
  const { contacts, badRows, error } = readContacts(csv);
  if (error) return { added: 0, alreadyListed: 0, suppressed: 0, badRows, error };
  const [audience, signups, blocked] = await Promise.all([
    loadAudience(),
    prisma.newsletterSignup.findMany({ select: { email: true } }),
    prisma.emailSuppression.findMany({ select: { email: true } }),
  ]);
  const listed = new Set([...audience.map((a) => a.email), ...signups.map((s) => s.email.toLowerCase())]);
  const stop = new Set(blocked.map((b) => b.email));
  const saved = new Set(signups.map((s) => s.email.toLowerCase()));
  const fresh = contacts.filter((c) => !stop.has(c.email) && !listed.has(c.email));
  const toSave = contacts.filter((c) => !stop.has(c.email) && !saved.has(c.email));
  if (apply && toSave.length) {
    await prisma.newsletterSignup.createMany({
      data: toSave.map((c) => ({ ...c, source: 'contact' })),
      skipDuplicates: true,
    });
  }
  const suppressed = contacts.filter((c) => stop.has(c.email)).length;
  return { added: fresh.length, alreadyListed: contacts.length - fresh.length - suppressed, suppressed, badRows };
}

export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}
