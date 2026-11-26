'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Fact, FactStatus } from '@/domain/types';

const GROUPS: { status: FactStatus; label: string }[] = [
  { status: 'unverified', label: 'Unverified' },
  { status: 'confirmed', label: 'Confirmed' },
  { status: 'gap', label: 'Rejected / gap' },
];

export default function Vault() {
  const [facts, setFacts] = useState<Fact[]>([]);
  const [md, setMd] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => setFacts(await (await fetch('/api/facts')).json()), []);
  useEffect(() => { void load(); }, [load]);

  const patch = async (id: string, body: object) => {
    await fetch(`/api/facts/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
    await load();
  };
  const edit = (f: Fact) => {
    const text = window.prompt('Edit fact', f.text);
    if (text?.trim()) void patch(f.id, { text, status: 'confirmed' });
  };
  const doImport = async () => {
    const r = await fetch('/api/import', { method: 'POST', body: JSON.stringify({ markdown: md }) });
    const j = await r.json();
    setMsg(r.ok ? `Imported: ${j.added} new, ${j.kept} kept` : `Error: ${j.error}`);
    await load();
  };
  const wipe = async () => {
    if (!window.confirm('Delete ALL local data (facts, offers, versions, exports)?')) return;
    await fetch('/api/data', { method: 'DELETE' });
    setMsg('All data deleted');
    await load();
  };

  return (
    <main>
      <h1>Vault</h1>
      <details>
        <summary>Import master markdown</summary>
        <textarea rows={8} cols={80} value={md} onChange={(e) => setMd(e.target.value)} />
        <div><button onClick={doImport} disabled={!md.trim()}>Import</button></div>
      </details>
      {msg && <p>{msg}</p>}
      {GROUPS.map(({ status, label }) => (
        <section key={status}>
          <h2>{label} ({facts.filter((f) => f.status === status).length})</h2>
          <ul>
            {facts.filter((f) => f.status === status).map((f) => (
              <li key={f.id}>
                <small>[{f.type}]</small> {f.text}{' '}
                <button onClick={() => patch(f.id, { status: 'confirmed' })}>confirm</button>{' '}
                <button onClick={() => patch(f.id, { status: 'gap' })}>reject</button>{' '}
                <button onClick={() => edit(f)}>edit</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p><button onClick={wipe}>Delete all data</button></p>
    </main>
  );
}
