import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { resend } from '@/lib/resend';
import { isUniqueViolation, suppress } from '@/lib/newsletter-server';

// Delivery, open and click reports from Resend. Only mail tagged with a
// newsletter campaign is recorded; sign-in links and other site mail share
// the same Resend account and are ignored. Resend also sends the reader's IP
// address, which is deliberately not stored.
export async function POST(req: NextRequest) {
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  if (!webhookSecret) return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 });

  const id = req.headers.get('svix-id') ?? '';
  const payload = await req.text(); // the signature covers the raw body
  let event;
  try {
    event = resend.webhooks.verify({
      payload,
      headers: {
        id,
        timestamp: req.headers.get('svix-timestamp') ?? '',
        signature: req.headers.get('svix-signature') ?? '',
      },
      webhookSecret,
    });
  } catch {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  if (!event.type.startsWith('email.') || !('email_id' in event.data)) return NextResponse.json({ ok: true });
  const data = event.data as {
    email_id: string;
    to?: string[];
    subject?: string;
    tags?: Record<string, string>;
    click?: { link?: string; userAgent?: string; timestamp?: string };
    open?: { userAgent?: string; timestamp?: string };
    bounce?: { type?: string; subType?: string; message?: string };
    failed?: { reason?: string };
  };
  const campaignId = data.tags?.campaign_id;
  const recipientEmail = data.to?.[0]?.trim().toLowerCase();
  if (!campaignId || !recipientEmail) return NextResponse.json({ ok: true });

  // Before the event row: if this fails, Resend retries the whole delivery.
  if (event.type === 'email.complained') await suppress(recipientEmail, 'complained');
  // A transient bounce (full mailbox, server down) may work next time.
  if (event.type === 'email.bounced' && data.bounce?.type === 'Permanent') await suppress(recipientEmail, 'bounced');

  try {
    await prisma.emailEvent.create({
      data: {
        svixId: id,
        eventType: event.type,
        occurredAt: new Date(data.click?.timestamp ?? data.open?.timestamp ?? event.created_at),
        resendEmailId: data.email_id,
        recipientEmail,
        campaignId,
        subject: data.subject ?? null,
        clickedUrl: data.click?.link ?? null,
        userAgent: data.click?.userAgent ?? data.open?.userAgent ?? null,
        detail: data.bounce ? [data.bounce.type, data.bounce.message].filter(Boolean).join(': ') : data.failed?.reason ?? null,
      },
    });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e; // a repeat delivery is already recorded
  }
  return NextResponse.json({ ok: true });
}
