'use client';
import { useId, useState } from 'react';
import { useT } from '../_lib/LangProvider';
import { findingText, findingWhere, loadHealth, ruleNameKey } from '../_lib/health';
import type { Finding } from '@/domain/health/types';
import type { HealthResult } from '@/application/resumeHealth';
import type { Key } from '../_lib/i18n';

const SEV_ICON = { warn: '▲', info: '●' } as const;
const HEURISTIC = new Set(['entry-complete', 'bullet-action-verb']); // org detection (R1) and verb list (R2) are approximate

function Report({ data }: { data: HealthResult }) {
  const { t, tp, lang } = useT();
  const count = (s: Finding['severity']) => data.findings.filter((f) => f.severity === s).length;
  return (
    <div className="health-body">
      <p className="muted small">{t('health.lead')}</p>
      {data.findings.length === 0 ? <p>{t('health.none')}</p> : (
        <p className="row">
          <span className="chip warn">{tp('health.summary.warn', count('warn'))}</span>
          <span className="chip">{tp('health.summary.info', count('info'))}</span>
        </p>
      )}
      <h3>{t('health.rules')}</h3>
      {data.rules.map((r) => {
        const fs = data.findings.filter((f) => f.ruleId === r.id);
        return (
          <section key={r.id} className="health-rule" aria-label={t(ruleNameKey(r.id))}>
            <h3>
              {t(ruleNameKey(r.id))}
              {HEURISTIC.has(r.id) && <span className="chip dashed">{t('health.heuristic')}</span>}
              <span className={`chip ${fs.length ? 'warn' : 'ok'}`}>{fs.length ? tp('health.rule.count', fs.length) : t('health.rule.pass')}</span>
            </h3>
            {fs.length > 0 && (
              <ul>
                {fs.map((f, i) => (
                  <li key={i}>
                    <span className={`health-sev ${f.severity}`}><span aria-hidden="true">{SEV_ICON[f.severity]} </span>{t(`health.sev.${f.severity}` as Key)}</span>
                    {findingWhere(lang, f) && <span className="muted small">{findingWhere(lang, f)}: </span>}
                    {findingText(lang, f)}
                  </li>
                ))}
              </ul>
            )}
            <p className="health-src muted small">
              {r.source ? (
                <>{t('health.source')}: <a href={r.source.url} target="_blank" rel="noopener noreferrer">{r.source.label}</a> <q lang="en">{r.source.quote}</q></>
              ) : t('health.convention')}
            </p>
          </section>
        );
      })}
      <h3>{t('health.notChecked')}</h3>
      <ul className="health-list small">
        {data.notChecked.map((n) => (
          <li key={n.ruleId}><strong>{t(`health.notChecked.${n.ruleId}` as Key)}</strong>: {t(`health.reason.${n.reason}` as Key)}</li>
        ))}
      </ul>
    </div>
  );
}

/** Collapsible per-version resume health. Fetched once on first open and kept (mounted, `hidden`) across close/reopen. */
export default function HealthPanel({ versionId }: { versionId: string }) {
  const { t, err } = useT();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<HealthResult | { error: string } | null>(null);
  const id = useId();

  const load = async () => {
    setLoading(true);
    setData(null);
    setData(await loadHealth(versionId));
    setLoading(false);
  };
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !data && !loading) void load();
  };

  return (
    <div className="health">
      <button type="button" className="btn sm health-toggle" aria-expanded={open} aria-controls={id} onClick={toggle}>
        <span className="caret" aria-hidden="true">▸</span>{t('health.title')}
      </button>
      <div id={id} hidden={!open}>
        {!data ? <p className="muted" role="status">{t('common.loading')}</p>
          : 'error' in data ? (
            <div className="callout bad" role="alert">
              <p>{err(data.error)}</p>
              <button type="button" className="btn sm" onClick={() => void load()}>{t('health.retry')}</button>
            </div>
          ) : <Report data={data} />}
      </div>
    </div>
  );
}
