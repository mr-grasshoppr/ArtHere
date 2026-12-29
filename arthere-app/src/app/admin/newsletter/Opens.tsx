import { elapsed } from '@/lib/newsletter';

const SHOWN = 3;

/** When someone opened their copy, counted from when it was sent. */
export function Opens({ sentAt, opens }: { sentAt: Date | null; opens: { at: Date; scan: boolean }[] }) {
  if (!sentAt || opens.length === 0) return <span className="text-[#999]">None</span>;
  const people = opens.filter((o) => !o.scan);
  return (
    <ul className="whitespace-nowrap">
      {people.slice(0, SHOWN).map((o, i) => <li key={i}>{elapsed(sentAt, o.at)}</li>)}
      {people.length > SHOWN && <li className="text-[#666]">and {people.length - SHOWN} more</li>}
      {people.length < opens.length && <li className="text-xs text-[#888]">Likely security scan, {elapsed(sentAt, opens.find((o) => o.scan)!.at)}</li>}
    </ul>
  );
}
