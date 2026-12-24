// Turns a finished design into a newsletter issue the site can send and show.
//   npx tsx scripts/newsletter/prepare.mts <design folder> <slug> "<subject>" "<preheader>"
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';

const [folder, slug, subject, preheader] = process.argv.slice(2);
if (!folder || !/^[a-z0-9-]+$/.test(slug ?? '') || !subject || !preheader) {
  throw new Error('Usage: prepare.mts <design folder> <slug> "<subject>" "<preheader>"');
}
const app = path.resolve(import.meta.dirname, '../..');
const outDir = path.join(app, 'public/newsletters', slug);
mkdirSync(outDir, { recursive: true });

let html = readFileSync(path.join(folder, 'email.html'), 'utf8');
const used = new Set<string>();
html = html.replace(/(?:\.\/)?img\/([\w.-]+)/g, (_, file: string) => {
  if (!existsSync(path.join(folder, 'img', file))) throw new Error(`Missing image: ${file}`);
  used.add(file);
  return `{{BASE_URL}}/newsletters/${slug}/${file}`;
});
for (const t of ['{{UNSUBSCRIBE_URL}}', '{{MAILING_ADDRESS}}', '{{SHARE_URL}}', '{{SIGNUP_URL}}']) {
  if (!html.includes(t)) throw new Error(`The design is missing ${t}`);
}
if (html.includes('—')) throw new Error('The design contains an em dash');
for (const f of used) copyFileSync(path.join(folder, 'img', f), path.join(outDir, f));
writeFileSync(path.join(app, 'src/newsletters', `${slug}.json`), JSON.stringify({ slug, subject, preheader, html }, null, 2) + '\n');
console.log(`Wrote ${slug} with ${used.size} images. Add it to src/newsletters/index.ts.`);
