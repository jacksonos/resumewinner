'use client';
import Link from 'next/link';
import { useFetch } from '../_lib/useFetch';
import { useT } from '../_lib/LangProvider';
import DownloadButtons from '../_lib/DownloadButtons';
import HealthPanel from './HealthPanel';

interface Row { id: string; offerId: string; createdAt: string; title: string; company: string; dropped: number }

export default function Versions() {
  const { t, tp, lang } = useT();
  const { data } = useFetch<Row[]>('/api/versions');
  const rows = Array.isArray(data) ? data : null;
  const fmt = (iso: string) => new Date(iso).toLocaleString(lang === 'es' ? 'es-ES' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <main id="main" tabIndex={-1} className="page">
      <div className="page-head">
        <h1>{t('versions.title')}</h1>
        <p>{t('versions.lead')}</p>
      </div>
      {!rows ? <p className="muted">{t('common.loading')}</p> : rows.length === 0 ? (
        <section className="card empty">
          <h2>{t('versions.empty.title')}</h2>
          <p className="muted">{t('versions.empty.text')}</p>
          <Link href="/offers/new" className="btn primary">{t('versions.empty.cta')}</Link>
        </section>
      ) : (
        <ul className="version-list">
          {rows.map((v) => (
            <li key={v.id} className="card version">
              <div className="version-info">
                <h2><Link href={`/offers/${v.offerId}`}>{v.title || t('versions.untitled')}</Link></h2>
                <p className="muted small">{[v.company, fmt(v.createdAt)].filter(Boolean).join(' · ')}</p>
                <span className={`chip ${v.dropped ? 'warn' : 'ok'}`}>{v.dropped ? tp('versions.dropped', v.dropped) : t('versions.noDropped')}</span>
              </div>
              <DownloadButtons versionId={v.id} />
              <HealthPanel versionId={v.id} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
