import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { parseBody } from '@/lib/schemas';

const schema = z.object({ slug: z.string().max(100), shareCode: z.string().max(40) });

// Someone opened a newsletter through a friend's share link. Records the
// friend's code and nothing about the visitor.
export async function POST(req: NextRequest) {
  const limited = rateLimit(req, 'share-visit', { limit: 20, windowSeconds: 600 });
  if (limited) return limited;
  const body = parseBody(schema, await req.json().catch(() => null));
  if (!body) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  const known = await prisma.newsletterRecipient.findUnique({ where: { shareCode: body.shareCode }, select: { id: true } });
  if (known) await prisma.newsletterShareVisit.create({ data: body });
  return new NextResponse(null, { status: 204 });
}
