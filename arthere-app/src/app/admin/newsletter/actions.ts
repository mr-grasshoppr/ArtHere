'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { isValidEmail } from '@/lib/email';
import { importContacts, suppress } from '@/lib/newsletter-server';

export interface ActionState { message: string; ok: boolean }

export async function addContacts(_: ActionState | null, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) return { ok: false, message: 'Choose a CSV file first.' };
  if (file.size > 1_000_000) return { ok: false, message: 'That file is too big (1 MB at most).' };
  const r = await importContacts(await file.text(), true);
  if (r.error) return { ok: false, message: r.error };
  revalidatePath('/admin/newsletter');
  return {
    ok: true,
    message: [
      `Added ${r.added}.`,
      r.alreadyListed ? `${r.alreadyListed} already on the list.` : '',
      r.suppressed ? `${r.suppressed} left off because they unsubscribed or bounced.` : '',
      r.badRows.length ? `No usable email address on row ${r.badRows.join(', ')}.` : '',
    ].filter(Boolean).join(' '),
  };
}

export async function unsubscribePerson(_: ActionState | null, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const email = String(form.get('email') ?? '').trim();
  if (!isValidEmail(email)) return { ok: false, message: 'Enter an email address.' };
  await suppress(email, 'unsubscribed');
  revalidatePath('/admin/newsletter');
  return { ok: true, message: `${email} won't get any more newsletters.` };
}
