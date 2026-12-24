import { NextRequest, NextResponse } from 'next/server';
import { unsubscribeByToken } from '@/lib/newsletter-server';

// Target of the List-Unsubscribe header (the "Unsubscribe" button Gmail and
// Apple Mail show). Mail apps POST here with no cookies and expect a 2xx. A
// GET must not unsubscribe: link scanners open every URL in an email.
export async function POST(req: NextRequest) {
  await unsubscribeByToken(req.nextUrl.searchParams.get('token'));
  return NextResponse.json({ ok: true });
}

export function GET(req: NextRequest) {
  return NextResponse.redirect(new URL(`/newsletter/unsubscribe${req.nextUrl.search}`, req.url));
}
