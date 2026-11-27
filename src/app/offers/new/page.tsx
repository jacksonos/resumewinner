'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function NewOffer() {
  const router = useRouter();
  const [raw, setRaw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setErr('');
    const r = await fetch('/api/offers', { method: 'POST', body: JSON.stringify({ raw }) });
    const j = await r.json();
    setBusy(false);
    if (r.ok) router.push(`/offers/${j.offerId}`);
    else setErr(j.error === 'LLM_NOT_CONFIGURED' ? 'No LLM provider is configured. Set OPENROUTER_API_KEY or ANTHROPIC_API_KEY in .env and restart the server.' : (j.error ?? 'Error'));
  };

  return (
    <main>
      <h1>New offer</h1>
      <textarea rows={16} cols={80} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Paste the job offer here" />
      <div><button onClick={submit} disabled={busy || !raw.trim()}>{busy ? 'Analyzing...' : 'Analyze fit'}</button></div>
      {err && <p role="alert">{err}</p>}
    </main>
  );
}
