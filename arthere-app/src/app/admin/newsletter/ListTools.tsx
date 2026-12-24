'use client';

import { useActionState } from 'react';
import { addContacts, unsubscribePerson } from './actions';

const input = 'border border-[#ddd] rounded-md px-3 py-1.5 text-sm bg-white';
const button = 'px-4 py-1.5 rounded-full bg-[#1a1a1a] text-white text-sm hover:opacity-80 disabled:opacity-40 cursor-pointer';

function Note({ state }: { state: { ok: boolean; message: string } | null }) {
  if (!state) return null;
  return <p role="status" className={`text-sm mt-2 ${state.ok ? 'text-[#07803f]' : 'text-[#b3261e]'}`}>{state.message}</p>;
}

export function ListTools() {
  const [added, add, adding] = useActionState(addContacts, null);
  const [removed, remove, removing] = useActionState(unsubscribePerson, null);
  return (
    <div className="grid md:grid-cols-2 gap-6">
      <form action={add}>
        <label htmlFor="contacts" className="block text-sm font-medium mb-2">Add contacts from a CSV</label>
        <div className="flex gap-2 items-center">
          <input id="contacts" type="file" name="file" accept=".csv,text/csv" className={`${input} min-w-0 flex-1`} />
          <button className={button} disabled={adding}>{adding ? 'Adding…' : 'Add'}</button>
        </div>
        <p className="text-xs text-[#888] mt-1.5">Needs an &ldquo;email&rdquo; column. Duplicates are skipped.</p>
        <Note state={added} />
      </form>
      <form action={remove}>
        <label htmlFor="unsub" className="block text-sm font-medium mb-2">Unsubscribe someone who asked you</label>
        <div className="flex gap-2 items-center">
          <input id="unsub" type="email" name="email" placeholder="name@example.com" className={`${input} min-w-0 flex-1`} />
          <button className={button} disabled={removing}>Unsubscribe</button>
        </div>
        <Note state={removed} />
      </form>
    </div>
  );
}
