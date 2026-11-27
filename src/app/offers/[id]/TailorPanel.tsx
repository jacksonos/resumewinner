'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '../../_lib/LangProvider';
import DownloadButtons from '../../_lib/DownloadButtons';
import { clock, useElapsed } from '../../_lib/useElapsed';
import type { Key } from '../../_lib/i18n';
import type { TailorJob } from '../../api/_lib/tailorJobs';

const POLL_MS = 2000;
const storeKey = (offerId: string) => `cv.tailorJob.${offerId}`;
const readJobId = (offerId: string) => { try { return sessionStorage.getItem(storeKey(offerId)) ?? ''; } catch { return ''; } };
const writeJobId = (offerId: string, jobId: string) => {
  try { if (jobId) sessionStorage.setItem(storeKey(offerId), jobId); else sessionStorage.removeItem(storeKey(offerId)); } catch { /* storage blocked: the job just is not remembered */ }
};

/** Starts the tailoring job, polls it every 2 s and keeps its id in sessionStorage so leaving the page does not lose it. */
export default function TailorPanel({ offerId }: { offerId: string }) {
  const { t, err } = useT();
  const [jobId, setJobId] = useState(() => readJobId(offerId));
  const [job, setJob] = useState<TailorJob | null>(null);
  const [startErr, setStartErr] = useState('');
  const [starting, setStarting] = useState(false);
  const running = starting || (!!jobId && (!job || job.status === 'running'));
  const elapsed = useElapsed(running && !starting && job ? job.startedAt : null);

  const finished = !!job && job.status !== 'running';

  useEffect(() => {
    if (!jobId || finished) return; // polling stops once the job is done or failed
    let cancelled = false;
    const poll = async () => {
      try {
        const r = await fetch(`/api/tailor-jobs/${jobId}`);
        const j = await r.json();
        if (cancelled) return;
        if (!r.ok) { writeJobId(offerId, ''); setJobId(''); setJob(null); setStartErr(err(j.error)); return; }
        setJob(j);
      } catch { /* transient network error: try again on the next tick */ }
    };
    void poll();
    const id = setInterval(() => void poll(), POLL_MS);
    return () => { cancelled = true; clearInterval(id); };
  }, [jobId, finished, offerId, err]);

  const start = async () => {
    setStarting(true);
    setStartErr('');
    try {
      const r = await fetch(`/api/offers/${offerId}/tailor`, { method: 'POST' });
      const j = await r.json();
      if (r.ok) { writeJobId(offerId, j.jobId); setJob(null); setJobId(j.jobId); } else setStartErr(err(j.error));
    } catch {
      setStartErr(err(null));
    }
    setStarting(false);
  };

  const failed = job?.status === 'error' ? err(job.error) : '';
  const known = !starting && job && job.phase === 'verifying' && job.total > 0;

  return (
    <section className="card stack" aria-labelledby="tailor-h">
      <h2 id="tailor-h">{t('offer.tailor.title')}</h2>
      <p className="muted">{t('offer.tailor.text')}</p>

      {running && (
        <div className="callout info" role="status">
          <p><strong>{starting ? t('offer.tailor.starting') : t(`phase.${job?.phase ?? 'selecting'}` as Key)}</strong>{known ? ` · ${t('phase.count', { done: job.done, total: job.total })}` : ''}</p>
          <div className={`progress${known ? '' : ' indeterminate'}`} {...(known ? { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': job.total, 'aria-valuenow': job.done } : { 'aria-hidden': true })}>
            <span style={known ? { width: `${(job.done / job.total) * 100}%` } : undefined} />
          </div>
          <p className="small" style={{ marginTop: 'var(--space-2)' }}>{t('offer.tailor.elapsed', { time: clock(elapsed) })} · {t('offer.tailor.slow')}</p>
        </div>
      )}

      {!running && job?.status === 'done' && job.versionId && (
        <div className="callout ok" role="status">
          <p><strong>{t('offer.tailor.ready')}</strong></p>
          <div className="row">
            <DownloadButtons versionId={job.versionId} primary />
            <Link href="/versions" className="btn sm">{t('offer.tailor.all')}</Link>
          </div>
        </div>
      )}

      {(failed || startErr) && <div className="callout bad" role="alert"><p>{failed || startErr}</p></div>}

      <div className="row">
        <button className="btn primary lg" onClick={start} disabled={running}>
          {starting ? t('offer.tailor.starting') : running ? t('offer.tailor.working')
            : failed || startErr ? t('offer.tailor.retry') : job?.status === 'done' ? t('offer.tailor.again') : t('offer.tailor.btn')}
        </button>
      </div>
    </section>
  );
}
