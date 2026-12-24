// Sends one look-and-feel copy of an issue before the site part is live: the
// pictures travel inside the email, and pages that don't exist yet point home.
//   node --env-file=.env.newsletter scripts/newsletter/self-test.mjs <design folder> <email> [--send]
// Without --send it only writes self-test.html to the temp folder for checking.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [dir, to, flag] = process.argv.slice(2);
if (!to?.includes('@')) throw new Error('Usage: self-test.mjs <design folder> <email> [--send]');
const SITE = 'https://artishere.org';
let html = fs.readFileSync(path.join(dir, 'email.html'), 'utf8')
  .replaceAll('{{MAILING_ADDRESS}}', process.env.NEWSLETTER_MAILING_ADDRESS ?? '[mailing address goes here]')
  .replaceAll('{{UNSUBSCRIBE_URL}}', SITE).replaceAll('{{SHARE_URL}}', SITE).replaceAll('{{SIGNUP_URL}}', SITE).replaceAll('{{UPDATE_URL}}', SITE).replaceAll('{{BASE_URL}}', SITE)
  // Email apps don't load attached pictures as backgrounds; the coded gradient shows instead.
  .replace(/background-image:url\('img\/[^']+'\);?/g, '');
// The time keeps Gmail from threading tests together and hiding repeats as "quoted text".
const subject = `[Test ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}] ` + html.match(/<title>([^<]+)/)[1].replaceAll('&rsquo;', '\u2019').replaceAll('&amp;', '&');
const names = [...new Set([...html.matchAll(/src="img\/([^"]+)"/g)].map((m) => m[1]))];
const attachments = names.map((n) => ({
  filename: n, content: fs.readFileSync(path.join(dir, 'img', n)).toString('base64'),
  content_id: n.replace(/\W/g, '-'), content_type: { gif: 'image/gif', png: 'image/png', jpg: 'image/jpeg' }[n.split('.').pop()],
}));
const preview = html.replace(/src="img\/([^"]+)"/g, (_, n) => `src="data:${attachments.find((a) => a.filename === n).content_type};base64,${attachments.find((a) => a.filename === n).content}"`);
html = html.replace(/src="img\/([^"]+)"/g, (_, n) => `src="cid:${n.replace(/\W/g, '-')}"`);
const left = html.match(/\{\{[^}]+\}\}|(?:src=|url\()["']?img\//g);
if (left) throw new Error('Still unfilled: ' + left.join(' '));
const text = 'Test copy of the Art Here Year in Review newsletter. Open it in an app that shows pictures to check the design.';
const mb = attachments.reduce((s, a) => s + a.content.length, 0) / 1048576;
console.log(`To ${to} | ${subject} | ${names.length} pictures, ${mb.toFixed(1)} MB | html ${(html.length / 1024).toFixed(0)} KB`);
if (flag !== '--send') {
  const out = path.join(os.tmpdir(), 'self-test.html');
  fs.writeFileSync(out, preview);
  console.log('Not sent. Preview:', out);
} else {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'Art Here <hello@artishere.org>', to: [to], reply_to: 'hello@artishere.org', subject, html, text, attachments }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Not sent (${r.status}): ${j.message}`);
  console.log('Sent. Resend id:', j.id);
}
