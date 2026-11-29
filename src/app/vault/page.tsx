'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useFetch } from '../_lib/useFetch';
import { useT } from '../_lib/LangProvider';
import { RESTORED_STATUS, statusAfterEdit } from '../_lib/factActions';
import { importSummaryText } from '../_lib/importSummary';
import type { Key, PluralBase } from '../_lib/i18n';
import type { FactSummary } from '@/domain/factSummary';
import type { Fact, FactStatus } from '@/domain/types';

const LONG_GROUP = 8; // confirmed/rejected groups longer than this start collapsed

type Action = 'confirm' | 'reject' | 'edit' | 'restore';
const GROUPS: { status: FactStatus; label: Key; count: PluralBase; chip: string; actions: Action[] }[] = [
  { status: 'unverified', label: 'status.unverified', count: 'vault.group.unverified', chip: 'warn', actions: ['confirm', 'reject', 'edit'] },
  { status: 'confirmed', label: 'status.confirmed', count: 'vault.group.confirmed', chip: 'ok', actions: ['edit', 'reject'] },
  { status: 'gap', label: 'status.gap', count: 'vault.group.gap', chip: 'bad', actions: ['restore', 'edit'] },
];

export default function Vault() {
  const { t, tp, err, lang } = useT();
  const { data, reload: load } = useFetch<Fact[]>('/api/facts');
  const facts = Array.isArray(data) ? data : [];
  const [md, setMd] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; summary?: FactSummary } | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string; status: FactStatus } | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  const patch = async (id: string, body: object) => {
    const r = await fetch(`/api/facts/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
    if (!r.ok) setMsg({ ok: false, text: err((await r.json().catch(() => ({}))).error) });
    load();
  };
  const saveEdit = () => {
    if (editing?.text.trim()) void patch(editing.id, { text: editing.text, status: statusAfterEdit(editing.status) });
    setEditing(null);
  };
  const run = (a: Action, f: Fact) => {
    if (a === 'edit') setEditing({ id: f.id, text: f.text, status: f.status });
    else void patch(f.id, { status: a === 'reject' ? 'gap' : a === 'restore' ? RESTORED_STATUS : 'confirmed' });
  };
  const doImport = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch('/api/import', { method: 'POST', body: JSON.stringify({ markdown: md }) });
      const j = await r.json();
      setMsg(r.ok ? { ok: true, text: t('vault.import.ok', { added: tp('vault.import.added', j.added), kept: tp('vault.import.kept', j.kept) }), summary: j.summary } : { ok: false, text: err(j.error) });
    } catch {
      setMsg({ ok: false, text: err(null) });
    }
    setBusy(false);
    load();
  };
  const wipe = async () => {
    await fetch('/api/data', { method: 'DELETE' });
    setConfirmWipe(false);
    setMsg({ ok: true, text: t('vault.deleted') });
    load();
  };

  return (
    <main id="main" tabIndex={-1} className="page stack">
      <div className="page-head">
        <h1>{t('vault.title')}</h1>
        <p>{t('vault.lead')}</p>
      </div>

      <details key={data ? 'loaded' : 'loading'} className="card panel" open={facts.length === 0}>
        <summary><h2>{t('vault.import.title')}</h2></summary>
        <p className="muted">{t('vault.import.help')}</p>
        <label className="sr-only" htmlFor="md">{t('vault.import.title')}</label>
        <textarea id="md" className="input" rows={8} value={md} onChange={(e) => setMd(e.target.value)} placeholder={t('vault.import.placeholder')} />
        <div className="row" style={{ marginTop: 'var(--space-3)' }}>
          <button className="btn primary" onClick={doImport} disabled={!md.trim() || busy}>{busy ? t('vault.import.busy') : t('vault.import.btn')}</button>
        </div>
      </details>

      {msg && (
        <div className={`callout ${msg.ok ? 'ok' : 'bad'}`} role={msg.ok ? 'status' : 'alert'}>
          <p>{msg.text}</p>
          {msg.summary && (
            <p>{importSummaryText(lang, msg.summary)} <a href="#facts">{t('vault.summary.link')}</a></p>
          )}
        </div>
      )}

      {data && facts.length === 0 && (
        <section className="card empty">
          <h2>{t('vault.empty.title')}</h2>
          <p className="muted">{t('vault.empty.text')}</p>
        </section>
      )}

      <div id="facts" />
      {GROUPS.map(({ status, label, count, chip, actions }) => {
        const items = facts.filter((f) => f.status === status);
        if (!items.length) return null;
        return (
          <details key={`${status}-${data ? 'l' : 'n'}`} className="group" open={status === 'unverified' || items.length <= LONG_GROUP}>
            <summary><h2 className="group-head">{t(label)} <span className={`chip ${chip}`} role="img" aria-label={tp(count, items.length)}>{items.length}</span></h2></summary>
            <ul className="fact-list">
              {items.map((f) => (
                <li key={f.id} className="fact">
                  <span className="chip">{t(`type.${f.type}` as Key)}</span>
                  {editing?.id === f.id ? (
                    <>
                      <input
                        className="input fact-edit" autoFocus aria-label={t('vault.edit.label')} value={editing.text}
                        onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                        onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditing(null); }}
                      />
                      <span className="fact-actions">
                        <button className="btn sm primary" onClick={saveEdit} disabled={!editing.text.trim()}>{t('action.save')}</button>
                        <button className="btn sm" onClick={() => setEditing(null)}>{t('action.cancel')}</button>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="fact-text">{f.text}</span>
                      <span className="fact-actions">
                        {actions.map((a) => (
                          <button key={a} className={`btn sm${a === 'confirm' || a === 'restore' ? ' primary' : ''}`}
                            aria-label={`${t(`action.${a}` as Key)}: ${f.text}`} onClick={() => run(a, f)}>{t(`action.${a}` as Key)}</button>
                        ))}
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </details>
        );
      })}

      {facts.some((f) => f.status === 'unverified') && (
        <p><Link href="/interview" className="btn">{t('vault.toInterview')}</Link></p>
      )}

      <section className="danger-zone" aria-labelledby="danger-h">
        <h2 id="danger-h">{t('vault.danger.title')}</h2>
        <p>{t('vault.danger.text')}</p>
        {confirmWipe ? (
          <div className="callout bad" role="alertdialog" aria-label={t('vault.danger.confirm')}>
            <p><strong>{t('vault.danger.confirm')}</strong></p>
            <div className="row">
              <button className="btn danger" onClick={wipe}>{t('vault.danger.yes')}</button>
              <button className="btn" onClick={() => setConfirmWipe(false)}>{t('action.cancel')}</button>
            </div>
          </div>
        ) : (
          <button className="btn danger" onClick={() => setConfirmWipe(true)}>{t('vault.danger.btn')}</button>
        )}
      </section>
    </main>
  );
}
