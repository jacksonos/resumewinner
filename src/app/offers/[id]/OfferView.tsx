'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import type { Fact, FitReport } from '@/domain/types';
import type { Offer } from '@/application/ports';

export default function OfferView() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{ offer: Offer; fit: FitReport } | null>(null);
  const [facts, setFacts] = useState<Map<string, Fact>>(new Map());
  const [versionId, setVersionId] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const r = await fetch(`/api/offers/${id}`);
      if (!r.ok) return setErr((await r.json()).error);
      setData(await r.json());
      const fs: Fact[] = await (await fetch('/api/facts')).json();
      setFacts(new Map(fs.map((f) => [f.id, f])));
    })();
  }, [id]);

  const tailor = async () => {
    setBusy(true);
    setErr('');
    const r = await fetch(`/api/offers/${id}/tailor`, { method: 'POST' });
    const j = await r.json();
    setBusy(false);
    if (r.ok) setVersionId(j.id);
    else setErr(j.error === 'LLM_NOT_CONFIGURED' ? 'No LLM provider is configured. Set OPENROUTER_API_KEY or ANTHROPIC_API_KEY in .env and restart the server.' : j.error);
  };

  if (!data) return <main><h1>Offer</h1><p>{err || 'Loading...'}</p></main>;
  const { offer, fit } = data;
  const reqs = new Map(offer.requirements.map((r) => [r.id, r]));
  return (
    <main>
      <h1>{offer.title} - {offer.company}</h1>
      <p>Fit score: <strong>{fit.score}/100</strong> | Ceiling: <strong>{fit.ceiling}/100</strong></p>
      {fit.ceiling > fit.score && (
        <p>
          Honest ceiling: only confirmed facts count toward the score. Confirming your unverified facts
          could raise it to at most {fit.ceiling}. <a href="/interview">Go to the interview</a>.
        </p>
      )}
      <table border={1} cellPadding={4}>
        <thead><tr><th>Requirement</th><th>Kind</th><th>Coverage</th><th>Evidence</th></tr></thead>
        <tbody>
          {fit.items.map((it) => (
            <tr key={it.requirementId}>
              <td>{reqs.get(it.requirementId)?.text}</td>
              <td>{reqs.get(it.requirementId)?.kind}</td>
              <td>{it.effective}{it.effective !== it.coverage ? ` (mapped ${it.coverage}, not confirmed)` : ''}</td>
              <td>
                {it.factIds.map((fid) => facts.get(fid)).filter((f): f is Fact => !!f)
                  .map((f) => <div key={f.id}>{f.text} <small>[{f.status}]</small></div>)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p><button onClick={tailor} disabled={busy}>{busy ? 'Tailoring...' : 'Tailor resume'}</button></p>
      {err && <p role="alert">{err}</p>}
      {versionId && (
        <p>
          Version ready:{' '}
          {(['md', 'docx', 'pdf'] as const).map((f) => (
            <span key={f}><a href={`/api/versions/${versionId}/export?format=${f}`}>{f}</a>{' '}</span>
          ))}
          | <a href="/versions">all versions</a>
        </p>
      )}
    </main>
  );
}
