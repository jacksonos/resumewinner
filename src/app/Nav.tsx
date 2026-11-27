'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useT } from './_lib/LangProvider';
import type { Key } from './_lib/i18n';

const LINKS: { href: string; label: Key }[] = [
  { href: '/', label: 'nav.home' },
  { href: '/vault', label: 'nav.vault' },
  { href: '/interview', label: 'nav.interview' },
  { href: '/offers/new', label: 'nav.newOffer' },
  { href: '/versions', label: 'nav.versions' },
];

export default function Nav() {
  const path = usePathname();
  const { t, lang, setLang } = useT();
  return (
    <header className="site-header">
      <div className="inner">
        <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true">CV</span>{t('brand')}</Link>
        <nav aria-label={t('nav.label')} style={{ display: 'contents' }}>
          <ul className="nav-links">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={path === l.href ? 'page' : undefined}>{t(l.label)}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="lang-toggle" role="group" aria-label={t('lang.label')}>
          {(['es', 'en'] as const).map((l) => (
            <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>{l.toUpperCase()}</button>
          ))}
        </div>
      </div>
    </header>
  );
}
