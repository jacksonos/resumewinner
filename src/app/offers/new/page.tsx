'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '../../_lib/LangProvider';
import { clock, useElapsed } from '../../_lib/useElapsed';

export default function NewOffer() {
  const { t, tp, err } = useT();
  const router = useRouter();
  const [raw, setRaw] = useState('');
  const [error, setError] = useState('');
  const [since, setSince] = useState<number | null>(null);
  const elapsed = useElapsed(since);
  const busy = since !== null;

  const submit = async () => {
    setSince(Date.now());
    setError('');
    try {
      const r = await fetch('/api/offers', { method: 'POST', body: JSON.stringify({ raw }) });
      const j = await r.json();
      if (r.ok) { router.push(`/offers/${j.offerId}`); return; }
      setError(err(j.error));
    } catch {
      setError(err(null));
    }
    setSince(null);
  };

  return (
    <main id="main" tabIndex={-1} className="page">
      <div className="page-head">
        <h1>{t('offer.new.title')}</h1>
        <p>{t('offer.new.lead')}</p>
      </div>
      <section className="card stack">
        <div className="field">
          <label htmlFor="raw">{t('offer.new.label')}</label>
          <textarea id="raw" className="input" rows={16} value={raw} disabled={busy} onChange={(e) => setRaw(e.target.value)}
            placeholder={t('offer.new.placeholder')} aria-describedby="raw-count" />
          <p id="raw-count" className="small muted" style={{ marginTop: 'var(--space-2)' }}>{tp('offer.new.count', raw.length)}</p>
        </div>
        <div className="row">
          <button className="btn primary lg" onClick={submit} disabled={busy || !raw.trim()}>{busy ? t('offer.new.busy') : t('offer.new.btn')}</button>
        </div>
        {busy && (
          <div className="callout info" role="status">
            <p><strong>{t('offer.new.analyzing', { time: clock(elapsed) })}</strong></p>
            <div className="progress indeterminate" aria-hidden="true"><span /></div>
            <p className="small" style={{ marginTop: 'var(--space-2)' }}>{t('offer.new.wait')}</p>
          </div>
        )}
        {error && <div className="callout bad" role="alert"><p>{error}</p></div>}
      </section>
    </main>
  );
}
