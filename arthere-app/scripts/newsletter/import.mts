// Adds a contacts CSV to the newsletter list. Dry run unless --apply.
//   npx tsx --env-file=.env.local scripts/newsletter/import.mts <file.csv> [--apply]
import { readFileSync } from 'fs';
import { importContacts } from '@/lib/newsletter-server';
import { prisma } from '@/lib/db';

const file = process.argv[2];
const apply = process.argv.includes('--apply');
if (!file) throw new Error('Which file?');
const r = await importContacts(readFileSync(file, 'utf8'), apply);
if (r.error) console.log(r.error);
else {
  console.log(`${apply ? 'Added' : 'Would add'}: ${r.added}. Already on the list: ${r.alreadyListed}. Unsubscribed or bounced: ${r.suppressed}.`);
  if (r.badRows.length) console.log(`No usable email address on rows: ${r.badRows.join(', ')}`);
}
await prisma.$disconnect();
