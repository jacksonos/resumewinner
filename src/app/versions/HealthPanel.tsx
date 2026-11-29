'use client';
import { useId, useState } from 'react';
import { useFetch } from '../_lib/useFetch';
import { useT } from '../_lib/LangProvider';
import { findingText, findingWhere, ruleNameKey } from '../_lib/health';
import type { Finding } from '@/domain/health/types';
import type { HealthResult } from '@/application/resumeHealth';
import type { Key } from '../_lib/i18n';

const SEV_ICON = { warn: '▲', info: '●' } as const;

function Body({ versionId }: { versionId: string }) {
  const { t, tp, err, lang } = useT();
  const { data } = useFetch<HealthResult | { error: string }>(`/api/versions/${versionId}/health`);
  if (!data) return <p className="muted" role="status">{t('common.loading')}</p>;
  if ('error' in data) return <div className="callout bad" role="alert"><p>{err(data.error)}</p></div>;

  const count = (s: Finding['severity']) => data.findings.filter((f) => f.severity === s).length;
  const warn = count('warn'), info = count('info');
  return (
    <div className="health-body">
      <p className="muted small">{t('health.lead')}</p>
      {data.findings.length === 0 ? <p>{t('health.none')}</p> : (
        <p className="row">
          <span className="chip warn">{tp('health.summary.warn', warn)}</span>
          <span className="chip">{tp('health.summary.info', info)}</span>
        </p>
      )}
      <h3>{t('health.rules')}</h3>
      {data.rules.map((r) => {
        const fs = data.findings.filter((f) => f.ruleId === r.id);
        return (
          <section key={r.id} className="health-rule" aria-label={t(ruleNameKey(r.id))}>
            <h3>
              {t(ruleNameKey(r.id))}
              {r.id === 'bullet-action-verb' && <span className="chip dashed">{t('health.heuristic')}</span>}
              <span className={`chip ${fs.length ? 'warn' : 'ok'}`}>{fs.length ? tp('health.rule.count', fs.length) : t('health.rule.pass')}</span>
            </h3>
            {fs.length > 0 && (
              <ul>
                {fs.map((f, i) => (
                  <li key={i}>
                    <span className={`health-sev ${f.severity}`}><span aria-hidden="true">{SEV_ICON[f.severity]} </span>{t(`health.sev.${f.severity}` as Key)}</span>
                    {findingWhere(f) && <span className="muted small">{findingWhere(f)}: </span>}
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
      <ul className="stack small">
        {data.notChecked.map((n) => (
          <li key={n.ruleId}><strong>{t(`health.notChecked.${n.ruleId}` as Key)}</strong>: {t(`health.reason.${n.reason}` as Key)}</li>
        ))}
      </ul>
    </div>
  );
}

/** Collapsible per-version resume health; the report is fetched only on first open. */
export default function HealthPanel({ versionId }: { versionId: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="health">
      <button type="button" className="btn sm health-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span className="caret" aria-hidden="true">▸</span>{t('health.title')}
      </button>
      <div id={id} hidden={!open}>{open && <Body versionId={versionId} />}</div>
    </div>
  );
}
