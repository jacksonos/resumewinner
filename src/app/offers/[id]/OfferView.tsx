'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useT } from '../../_lib/LangProvider';
import DownloadButtons from '../../_lib/DownloadButtons';
import type { Key } from '../../_lib/i18n';
import type { Fact, FitReport } from '@/domain/types';
import type { Offer } from '@/application/ports';

const COVERAGE: Record<'covered' | 'partial' | 'gap', { tone: string; label: Key }> = {
  covered: { tone: 'ok', label: 'coverage.covered' },
  partial: { tone: 'warn', label: 'coverage.partial' },
  gap: { tone: 'bad', label: 'coverage.gap' },
};
const STATUS_TONE = { confirmed: 'ok', unverified: 'warn', gap: 'bad' } as const;

export default function OfferView() {
  const { t, err } = useT();
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<{ offer: Offer; fit: FitReport } | null>(null);
  const [facts, setFacts] = useState<Map<string, Fact>>(new Map());
  const [versionId, setVersionId] = useState('');
  const [errCode, setErrCode] = useState('');
  const [tailorErr, setTailorErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const r = await fetch(`/api/offers/${id}`);
      if (!r.ok) return setErrCode((await r.json().catch(() => ({}))).error ?? 'UNKNOWN');
      setData(await r.json());
      const fs: Fact[] = await (await fetch('/api/facts')).json();
      setFacts(new Map(fs.map((f) => [f.id, f])));
    })();
  }, [id]);

  const tailor = async () => {
    setBusy(true);
    setTailorErr('');
    try {
      const r = await fetch(`/api/offers/${id}/tailor`, { method: 'POST' });
      const j = await r.json();
      if (r.ok) setVersionId(j.id); else setTailorErr(err(j.error));
    } catch {
      setTailorErr(err(null));
    }
    setBusy(false);
  };

  if (errCode) {
    return (
      <main className="page">
        <section className="card empty">
          <h1>{t('offer.notFound.title')}</h1>
          <p className="muted">{err(errCode)}</p>
          <Link href="/offers/new" className="btn primary">{t('offer.notFound.cta')}</Link>
        </section>
      </main>
    );
  }
  if (!data) return <main className="page"><p className="muted">{t('common.loading')}</p></main>;

  const { offer, fit } = data;
  const reqs = new Map(offer.requirements.map((r) => [r.id, r]));
  return (
    <main className="page stack">
      <div className="page-head">
        <h1>{offer.title}</h1>
        <p>{offer.company}</p>
      </div>

      <section className="card score-block" aria-labelledby="score-h">
        <h2 id="score-h" className="sr-only">{t('offer.score.title')}</h2>
        <div className="score-top">
          <div>
            <div className="score-num" aria-hidden="true">{fit.score}<small>/100</small></div>
            <div className="small muted">{t('offer.score.label')}</div>
          </div>
          <div className="score-side small muted">
            <strong>{t('offer.score.ceiling', { n: fit.ceiling })}</strong>
            <p>{t('offer.score.explain')}</p>
          </div>
        </div>
        <div className="score-bar" role="img" aria-label={t('offer.score.bar', { score: fit.score, ceiling: fit.ceiling })}>
          <div className="score-fill" style={{ width: `${fit.score}%` }} />
          <div className="score-marker" style={{ left: `${fit.ceiling}%` }} />
        </div>
        <div className="score-legend small muted" aria-hidden="true">
          <span><i className="swatch fill" /> {t('offer.score.legend.score')}</span>
          <span><i className="swatch mark" /> {t('offer.score.legend.ceiling')}</span>
        </div>
      </section>

      {fit.ceiling > fit.score && (
        <div className="callout info">
          <p>{t('offer.ceiling.note', { n: fit.ceiling })}</p>
          <Link href="/interview" className="btn primary">{t('offer.ceiling.cta')}</Link>
        </div>
      )}

      <table className="req-table">
        <caption>{t('offer.req.caption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('offer.req.requirement')}</th>
            <th scope="col">{t('offer.req.kind')}</th>
            <th scope="col">{t('offer.req.coverage')}</th>
            <th scope="col">{t('offer.req.evidence')}</th>
          </tr>
        </thead>
        <tbody>
          {fit.items.map((it) => {
            const req = reqs.get(it.requirementId);
            const cov = COVERAGE[it.effective];
            const ev = it.factIds.map((fid) => facts.get(fid)).filter((f): f is Fact => !!f);
            return (
              <tr key={it.requirementId}>
                <td data-label={t('offer.req.requirement')}>{req?.text}</td>
                <td data-label={t('offer.req.kind')}>{req && t(req.kind === 'must' ? 'offer.req.must' : 'offer.req.nice')}</td>
                <td data-label={t('offer.req.coverage')}>
                  <span className={`chip ${cov.tone}`}>{t(cov.label)}</span>
                  {it.effective !== it.coverage && (
                    <div className="unconfirmed">
                      <span className="chip dashed">{t('offer.req.mapped', { cov: t(COVERAGE[it.coverage].label).toLowerCase() })}</span>
                      <span className="small muted">{t('offer.req.mapped.note')}</span>
                    </div>
                  )}
                </td>
                <td data-label={t('offer.req.evidence')}>
                  {ev.length ? ev.map((f) => (
                    <div key={f.id} className="evidence">
                      <span>{f.text}</span> <span className={`chip ${STATUS_TONE[f.status]}`}>{t(`status.${f.status}` as Key)}</span>
                    </div>
                  )) : <span className="muted">—</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <section className="card stack">
        <h2>{t('offer.tailor.title')}</h2>
        <p className="muted">{t('offer.tailor.text')}</p>
        <div className="row">
          <button className="btn primary lg" onClick={tailor} disabled={busy}>{busy ? t('offer.tailor.busy') : t('offer.tailor.btn')}</button>
        </div>
        {tailorErr && <div className="callout bad" role="alert"><p>{tailorErr}</p></div>}
        {versionId && (
          <div className="callout ok" role="status">
            <p><strong>{t('offer.tailor.ready')}</strong></p>
            <div className="row">
              <DownloadButtons versionId={versionId} primary />
              <Link href="/versions" className="btn sm">{t('offer.tailor.all')}</Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
