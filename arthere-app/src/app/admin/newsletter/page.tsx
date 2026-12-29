import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requireAdminPage } from '@/lib/admin';
import { SOURCE_LABEL, summarize, type AudienceSource } from '@/lib/newsletter';
import { loadAudience } from '@/lib/newsletter-server';
import { summarizeVisits } from '@/lib/newsletter-visit';
import { ListTools } from './ListTools';
import { OffTheList } from './OffTheList';
import { Opens } from './Opens';

export const dynamic = 'force-dynamic';

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-[#e5e5e5] rounded-lg p-5">
      <h2 className="text-sm font-semibold text-[#1a1a1a]">{title}</h2>
      {note && <p className="text-xs text-[#888] mt-0.5">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Counts({ title, rows, empty }: { title: string; rows: [string, number][]; empty: string }) {
  return (
    <div>
      <h3 className="text-xs font-semibold text-[#666] mb-1.5">{title}</h3>
      {rows.length === 0 ? <p className="text-sm text-[#999] italic">{empty}</p> : (
        <ul className="text-sm">{rows.map(([label, n]) => (
          <li key={label} className="flex justify-between gap-4 py-1 border-b border-[#f5f5f5] last:border-0"><span className="break-all">{label}</span><b className="shrink-0">{n}</b></li>
        ))}</ul>
      )}
    </div>
  );
}

const th = 'py-1.5 pr-3 font-medium';
const td = 'py-2 pr-3 align-top';
const labels = (sources: string[]) => sources.map((s) => SOURCE_LABEL[s as AudienceSource] ?? s).join(', ');

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  await requireAdminPage();
  const { c } = await searchParams;
  const [audience, campaigns, suppressed] = await Promise.all([
    loadAudience(),
    prisma.newsletterCampaign.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.emailSuppression.findMany({ orderBy: { createdAt: 'desc' } }),
  ]);
  const named = await prisma.newsletterRecipient.findMany({
    where: { email: { in: suppressed.map((x) => x.email) }, name: { not: null } },
    select: { email: true, name: true },
  });
  const nameOf = new Map(named.map((r) => [r.email, r.name]));
  const campaign = campaigns.find((x) => x.slug === c) ?? campaigns[0];
  const bySource = new Map<string, number>();
  for (const a of audience) for (const s of a.sources) bySource.set(s, (bySource.get(s) ?? 0) + 1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Newsletter</h1>
        <p className="text-sm text-[#888] mt-1">Who gets it, and what they do with it.</p>
      </div>
      {campaign ? (
        <Campaign campaign={campaign} campaigns={campaigns} />
      ) : (
        <Card title="Results"><p className="text-sm text-[#999] italic">Nothing sent yet. Results show up here after the first send.</p></Card>
      )}
      <Card title={`Mailing list: ${audience.length} people`} note="Some people are on the list for more than one reason, so these can add up to more. Each person gets one copy.">
        <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm mb-6">
          {[...bySource.entries()].map(([s, n]) => (
            <li key={s}><span className="font-semibold">{n}</span> <span className="text-[#666]">{SOURCE_LABEL[s as AudienceSource]}</span></li>
          ))}
          <li><span className="font-semibold">{suppressed.length}</span> <span className="text-[#666]">Unsubscribed or bounced (not emailed)</span></li>
        </ul>
        <ListTools />
      </Card>
      <Card title={`Off the list: ${suppressed.length} ${suppressed.length === 1 ? 'person' : 'people'}`} note="Skipped in every send. Anyone who signs up again after unsubscribing comes off this list.">
        <OffTheList rows={suppressed.map((x) => ({ ...x, name: nameOf.get(x.email) }))} />
      </Card>
    </div>
  );
}

async function Campaign({ campaign, campaigns }: {
  campaign: { id: string; slug: string; subject: string; createdAt: Date };
  campaigns: { slug: string; subject: string }[];
}) {
  const [recipients, events, visits, signups, siteEvents] = await Promise.all([
    prisma.newsletterRecipient.findMany({ where: { campaignId: campaign.id } }),
    prisma.emailEvent.findMany({
      where: { campaignId: campaign.id },
      select: { eventType: true, occurredAt: true, recipientEmail: true, clickedUrl: true },
    }),
    prisma.newsletterShareVisit.groupBy({ by: ['shareCode'], where: { slug: campaign.slug }, _count: { _all: true } }),
    prisma.newsletterSignup.findMany({ where: { source: 'share', isTest: false }, select: { shareCode: true } }),
    // Since the first send, so our own look at the page beforehand isn't counted.
    prisma.analyticsEvent.findMany({
      where: { createdAt: { gte: campaign.createdAt }, meta: { path: ['nl'], equals: campaign.slug } },
      select: { type: true, kind: true, targetId: true, path: true, meta: true },
    }),
  ]);
  const site = summarizeVisits(siteEvents);
  const s = summarize(events);
  const sent = recipients.filter((r) => r.status === 'sent').length;
  const waiting = recipients.filter((r) => r.status === 'queued' || r.status === 'sending').length;
  const unsubscribed = await prisma.emailSuppression.count({
    where: { reason: 'unsubscribed', email: { in: recipients.map((r) => r.email) } },
  });

  const byCode = new Map(recipients.map((r) => [r.shareCode, r]));
  const joined = new Map<string, number>();
  for (const x of signups) if (x.shareCode && byCode.has(x.shareCode)) joined.set(x.shareCode, (joined.get(x.shareCode) ?? 0) + 1);
  const visitCount = new Map(visits.map((v) => [v.shareCode, v._count._all]));
  const sharers = [...new Set([...visitCount.keys(), ...joined.keys()])]
    .filter((code) => byCode.has(code))
    .map((code) => ({ person: byCode.get(code)!, visits: visitCount.get(code) ?? 0, joined: joined.get(code) ?? 0 }))
    .sort((a, b) => b.joined - a.joined || b.visits - a.visits);

  const people = recipients
    .filter((r) => r.status === 'sent')
    .map((r) => ({ r, p: s.people.get(r.email) }))
    .sort((a, b) =>
      (b.p?.urls.length ?? 0) - (a.p?.urls.length ?? 0) || (b.p?.clicks ?? 0) - (a.p?.clicks ?? 0) ||
      Number(b.p?.opened ?? 0) - Number(a.p?.opened ?? 0) || a.r.email.localeCompare(b.r.email));
  const mostPeople = Math.max(1, ...s.links.map((l) => l.people));

  return (
    <>
      {campaigns.length > 1 && (
        <nav className="flex flex-wrap gap-1 text-sm" aria-label="Newsletter issue">
          {campaigns.map((x) => (
            <Link key={x.slug} href={`/admin/newsletter?c=${x.slug}`} aria-current={x.slug === campaign.slug ? 'page' : undefined}
              className={`px-3 py-1 rounded-full border ${x.slug === campaign.slug ? 'bg-[#1a1a1a] text-white border-[#1a1a1a]' : 'border-[#ddd] text-[#666] hover:border-[#999]'}`}>
              {x.subject}
            </Link>
          ))}
        </nav>
      )}
      <Card title={campaign.subject} note={waiting ? `${waiting} people still waiting for the next day's send.` : undefined}>
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <div>
            <div className="text-5xl font-semibold leading-none">{s.clickRate}%</div>
            <div className="text-sm text-[#666] mt-1.5">clicked a link ({s.clicked} of {s.delivered} delivered)</div>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
            {([['Sent', sent], ['Delivered', s.delivered], ['Opened, approx.', s.opened], ['Unsubscribed', unsubscribed], ['Bounced', s.bounced], ['Marked as spam', s.complained]] as const).map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse">
                <dt className="text-xs text-[#888]">{k}</dt><dd className="text-lg font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="text-xs text-[#888] mt-4">
          Opens are a rough guide: Apple Mail opens every email by itself, and some apps block the signal.
          {s.scanOnlyOpens > 0 && ` Left out: ${s.scanOnlyOpens} ${s.scanOnlyOpens === 1 ? 'person whose only open looks' : 'people whose only opens look'} like a security scan.`}
          {s.scannerClicks > 0 && ` Left out: ${s.scannerClicks} ${s.scannerClicks === 1 ? "click that looks" : "clicks that look"} like an automatic security scan.`}
        </p>
      </Card>

      <Card title="Most clicked links" note="Ranked by how many different people clicked.">
        {s.links.length === 0 ? <p className="text-sm text-[#999] italic">No clicks yet.</p> : (
          <ul className="space-y-2.5">
            {s.links.map((l) => (
              <li key={l.url} className="text-sm">
                <div className="flex justify-between gap-4">
                  <span className="break-all">{l.url}</span>
                  <span className="shrink-0 text-[#666]"><b className="text-[#1a1a1a]">{l.people}</b> {l.people === 1 ? 'person' : 'people'}, {l.clicks} {l.clicks === 1 ? 'click' : 'clicks'}</span>
                </div>
                <div className="h-1.5 mt-1 rounded-full bg-[#07b26b]" style={{ width: `${(l.people / mostPeople) * 100}%` }} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={`On the website: ${site.total} ${site.total === 1 ? 'visit' : 'visits'} from this newsletter`} note="Anonymous. Forwarded copies count too: their links carry the newsletter's name. A visit lasts until the browser tab is closed.">
        {site.total === 0 && site.pageviews === 0 ? <p className="text-sm text-[#999] italic">No visits yet.</p> : (
          <>
            <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
              {([['From a link in the email', site.visits.email], ['Shared or forwarded sign-up link', site.visits.shared], ['Opened the web page directly', site.visits.web], ['Pages viewed', site.pageviews]] as const).map(([k, v]) => (
                <div key={k} className="flex flex-col-reverse"><dt className="text-xs text-[#888]">{k}</dt><dd className="text-lg font-semibold">{v}</dd></div>
              ))}
            </dl>
            <div className="grid sm:grid-cols-2 gap-x-10 gap-y-6 mt-6">
              <Counts title="Forms sent" empty="None yet." rows={site.forms.map((x) => [x.name, x.count])} />
              <Counts title="What they looked at" empty="Nothing yet." rows={site.viewed.slice(0, 15).map((x) => [x.kind === 'page' ? x.targetId : `${x.kind}: ${x.targetId}`, x.count])} />
              <Counts title="Clicked on the newsletter's web page" empty="None yet." rows={site.webClicks.map((x) => [x.link.replace(/-/g, ' '), x.count])} />
              <Counts title="Went on to" empty="None yet." rows={site.outbound.slice(0, 15).map((x) => [x.targetId, x.count])} />
            </div>
          </>
        )}
      </Card>

      <Card title="Shares" note="Visits and sign-ups that came through someone's own share link. Plain forwards can't be counted.">
        {sharers.length === 0 ? <p className="text-sm text-[#999] italic">No visits from share links yet.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-[#888] border-b border-[#eee]"><th className={th}>Shared by</th><th className={`${th} text-right`}>Visits</th><th className={`${th} text-right`}>New sign-ups</th></tr></thead>
            <tbody>{sharers.map((x) => (
              <tr key={x.person.id} className="border-b border-[#f5f5f5] last:border-0">
                <td className={td}>{x.person.name ?? x.person.email}</td><td className={`${td} text-right`}>{x.visits}</td><td className={`${td} text-right`}>{x.joined}</td>
              </tr>))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="People" note="Most engaged first.">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-[#888] border-b border-[#eee]"><th className={th}>Person</th><th className={th}>On the list as</th><th className={th}>Opened after send</th><th className={th}>Links clicked</th><th className={th}>Status</th></tr></thead>
            <tbody>{people.map(({ r, p }) => (
              <tr key={r.id} className="border-b border-[#f5f5f5] last:border-0">
                <td className={td}>{r.name && <div>{r.name}</div>}<div className={r.name ? 'text-xs text-[#888]' : ''}>{r.email}</div></td>
                <td className={`${td} text-[#666]`}>{labels(r.sources)}</td>
                <td className={td}><Opens sentAt={r.sentAt} opens={p?.opens ?? []} /></td>
                <td className={td}>{p?.urls.length ? <ul>{p.urls.map((u) => <li key={u} className="break-all">{u}</li>)}</ul> : <span className="text-[#999]">None</span>}</td>
                <td className={`${td} text-[#666]`}>{p?.bounced ? 'Bounced' : p?.clicks ? 'Clicked' : p?.opened ? 'Opened, approx.' : p?.delivered ? 'Delivered' : 'Sent'}{p?.scanner ? ' (scanner clicks ignored)' : ''}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
