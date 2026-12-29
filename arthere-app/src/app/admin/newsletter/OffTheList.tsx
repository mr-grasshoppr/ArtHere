const REASON: Record<string, string> = {
  unsubscribed: 'Unsubscribed',
  bounced: 'Bounced',
  complained: 'Marked as spam',
};

const th = 'py-1.5 pr-3 font-medium';
const td = 'py-2 pr-3 align-top';

/** Everyone the newsletter skips, newest first, and why. */
export function OffTheList({ rows }: { rows: { email: string; name?: string | null; reason: string; createdAt: Date }[] }) {
  if (rows.length === 0) return <p className="text-sm text-[#999] italic">Nobody has unsubscribed or bounced.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-[#888] border-b border-[#eee]"><th className={th}>Person</th><th className={th}>Why</th><th className={th}>Date</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.email} className="border-b border-[#f5f5f5] last:border-0">
            <td className={td}>{r.name && <div>{r.name}</div>}<div className={`break-all ${r.name ? 'text-xs text-[#888]' : ''}`}>{r.email}</div></td>
            <td className={`${td} text-[#666]`}>{REASON[r.reason] ?? r.reason}</td>
            <td className={`${td} text-[#666] whitespace-nowrap`}>{r.createdAt.toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric' })}</td>
          </tr>))}
        </tbody>
      </table>
    </div>
  );
}
