'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useFetch } from '../_lib/useFetch';
import { useT } from '../_lib/LangProvider';
import { promptText } from '../_lib/i18n';
import type { Question } from '@/application/interview';
import type { Fact } from '@/domain/types';

export default function Interview() {
  const { t, err, lang } = useT();
  const { data, setData: setQs } = useFetch<Question[]>('/api/interview');
  const { data: facts } = useFetch<Fact[]>('/api/facts');
  const qs = Array.isArray(data) ? data : null;
  const [skipped, setSkipped] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [total, setTotal] = useState(0);
  if (qs && qs.length > total) setTotal(qs.length); // peak count = the size of this session

  const q = qs?.find((x) => !skipped.includes(x.id));
  const answer = async (body: object) => {
    if (!q) return;
    setError('');
    const r = await fetch('/api/interview/answer', { method: 'POST', body: JSON.stringify({ questionId: q.id, ...body }) });
    if (r.ok) { setQs(await r.json()); setText(''); } else setError(err((await r.json().catch(() => ({}))).error));
  };

  const head = <div className="page-head"><h1>{t('interview.title')}</h1></div>;
  if (!qs || !facts) return <main id="main" tabIndex={-1} className="page">{head}<p className="muted">{t('common.loading')}</p></main>;
  if (!q) {
    const empty = facts.length === 0;
    return (
      <main id="main" tabIndex={-1} className="page">
        {head}
        <section className="card interview center">
          <h2>{t(empty ? 'interview.empty.title' : 'interview.done.title')}</h2>
          <p className="muted">{t(empty ? 'interview.empty.text' : 'interview.done.text')}</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Link href={empty ? '/vault' : '/offers/new'} className="btn primary lg">{t(empty ? 'interview.empty.next' : 'interview.done.next')}</Link>
            {!empty && <Link href="/vault" className="btn lg">{t('interview.done.vault')}</Link>}
          </div>
        </section>
      </main>
    );
  }

  const done = total - qs.length + skipped.length;
  const metric = q.kind === 'metric';
  return (
    <main id="main" tabIndex={-1} className="page">
      {head}
      <section className="card interview" aria-labelledby="q-h">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="small muted">{t('interview.progress', { n: done + 1, m: total })}</span>
        </div>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={t('interview.progressLabel')}>
          <span style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
        <h2 id="q-h" className="question">{promptText(lang, q.prompt)}</h2>
        {metric && <p className="callout info small">{t('interview.metric.hint')}</p>}
        {!metric && (
          <div className="row">
            <button className="btn primary lg" onClick={() => answer({ action: 'confirm' })}>{t('interview.confirm')}</button>
            <button className="btn lg" onClick={() => answer({ action: 'reject' })}>{t('interview.reject')}</button>
          </div>
        )}
        <div className="field">
          <label htmlFor="ans">{metric ? t('interview.metric.label') : t('interview.edit.label')}</label>
          <div className="row">
            <input id="ans" className="input" style={{ flex: 1, minWidth: 200 }} value={text} onChange={(e) => setText(e.target.value)}
              placeholder={metric ? t('interview.metric.placeholder') : t('interview.edit.placeholder')} aria-describedby="save-hint"
              onKeyDown={(e) => { if (e.key === 'Enter' && text.trim()) void answer({ action: 'edit', text }); }} />
            <button className={`btn${metric ? ' primary lg' : ''}`} disabled={!text.trim()} onClick={() => answer({ action: 'edit', text })}>{t('action.save')}</button>
          </div>
          <p id="save-hint" className="small muted" style={{ marginTop: 'var(--space-2)' }}>
            {text.trim() ? (metric ? t('interview.save.metric') : t('interview.save.edit')) : t('interview.save.disabled')}
          </p>
        </div>
        {error && <div className="callout bad" role="alert"><p>{error}</p></div>}
        <div className="row">
          <button className="btn ghost" onClick={() => { setSkipped([...skipped, q.id]); setText(''); }}>{t('interview.skip')}</button>
        </div>
      </section>
    </main>
  );
}
