'use client';
import Link from 'next/link';
import { useFetch } from './_lib/useFetch';
import { useT } from './_lib/LangProvider';
import type { Key } from './_lib/i18n';
import type { Fact } from '@/domain/types';

export default function Home() {
  const { t, tp } = useT();
  const { data } = useFetch<Fact[]>('/api/facts');
  const facts = Array.isArray(data) ? data : null;
  const unverified = facts?.filter((f) => f.status === 'unverified').length ?? 0;

  const hasFacts = !!facts && facts.length > 0;
  const steps: { href: string; title: Key; text: Key; hint?: string; done?: boolean }[] = [
    { href: '/vault', title: 'home.s1.title', text: 'home.s1.text', done: hasFacts,
      hint: facts ? (facts.length ? tp('home.s1.hint', facts.length) : t('home.s1.empty')) : undefined },
    { href: '/interview', title: 'home.s2.title', text: 'home.s2.text', done: hasFacts && unverified === 0,
      hint: hasFacts ? (unverified ? t('home.s2.hint', { n: unverified }) : t('home.s2.done')) : undefined },
    { href: '/offers/new', title: 'home.s3.title', text: 'home.s3.text' },
    { href: '/versions', title: 'home.s4.title', text: 'home.s4.text' },
  ];
  const next = steps.findIndex((s) => !s.done); // the first pending step gets the primary button

  return (
    <main id="main" tabIndex={-1} className="page">
      <section className="hero">
        <h1>{t('home.title')}</h1>
        <p>{t('home.lead')}</p>
        <div className="callout info"><p><strong>{t('home.rule.label')}</strong> {t('home.rule')}</p></div>
        {facts && (
          <p className="hero-state">
            <span>{t('vault.title')} <b>{facts.length}</b></span>
            <span>{t('status.unverified')} <b>{unverified}</b></span>
          </p>
        )}
      </section>
      <h2 className="steps-head">{t('home.flow')}</h2>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={s.href} className={`step${i === next ? ' next' : ''}`}>
            <span className={`step-num${s.done ? ' done' : ''}`} aria-hidden="true">{s.done ? '' : i + 1}</span>
            <div className="step-body">
              <h3>{t(s.title)}{s.done && <span className="chip ok">{t('home.stepDone')}</span>}</h3>
              <p>{t(s.text)}{s.hint ? <> · <strong>{s.hint}</strong></> : null}</p>
            </div>
            <Link href={s.href} className={`btn${i === next ? ' primary' : ''}`}>{t('home.go')}<span className="sr-only"> {t(s.title)}</span></Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
