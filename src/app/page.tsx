'use client';
import Link from 'next/link';
import { useFetch } from './_lib/useFetch';
import { useT } from './_lib/LangProvider';
import type { Key } from './_lib/i18n';
import type { Fact } from '@/domain/types';

export default function Home() {
  const { t } = useT();
  const { data } = useFetch<Fact[]>('/api/facts');
  const facts = Array.isArray(data) ? data : null;
  const unverified = facts?.filter((f) => f.status === 'unverified').length ?? 0;

  const steps: { href: string; title: Key; text: Key; hint?: string }[] = [
    { href: '/vault', title: 'home.s1.title', text: 'home.s1.text',
      hint: facts ? (facts.length ? t('home.s1.hint', { n: facts.length }) : t('home.s1.empty')) : undefined },
    { href: '/interview', title: 'home.s2.title', text: 'home.s2.text',
      hint: facts && facts.length ? (unverified ? t('home.s2.hint', { n: unverified }) : t('home.s2.done')) : undefined },
    { href: '/offers/new', title: 'home.s3.title', text: 'home.s3.text' },
    { href: '/versions', title: 'home.s4.title', text: 'home.s4.text' },
  ];

  return (
    <main className="page">
      <section className="hero">
        <h1>{t('home.title')}</h1>
        <p>{t('home.lead')}</p>
        <div className="callout info"><p><strong>{t('home.rule.label')}</strong> {t('home.rule')}</p></div>
      </section>
      <h2>{t('home.flow')}</h2>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={s.href} className="card step">
            <span className="step-num" aria-hidden="true">{i + 1}</span>
            <div className="step-body">
              <h3>{t(s.title)}</h3>
              <p>{t(s.text)}{s.hint ? <> · <strong>{s.hint}</strong></> : null}</p>
            </div>
            <Link href={s.href} className={`btn${i === 0 ? ' primary' : ''}`}>{t('home.go')}<span className="sr-only"> {t(s.title)}</span></Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
