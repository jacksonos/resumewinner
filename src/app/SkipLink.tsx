'use client';
import { useT } from './_lib/LangProvider';

export default function SkipLink() {
  const { t } = useT();
  return <a href="#main" className="skip-link">{t('skip')}</a>;
}
