'use client';
import { useT } from './LangProvider';

const FORMATS = [['md', 'MD'], ['docx', 'DOCX'], ['pdf', 'PDF']] as const;

/** One labeled download link per export format of a version. */
export default function DownloadButtons({ versionId, primary = false }: { versionId: string; primary?: boolean }) {
  const { t } = useT();
  return (
    <span className="row" role="group" aria-label={t('download.label')}>
      {FORMATS.map(([f, label]) => (
        <a key={f} className={`btn sm${primary ? ' primary' : ''}`} href={`/api/versions/${versionId}/export?format=${f}`}>
          {t('download.btn', { fmt: label })}
        </a>
      ))}
    </span>
  );
}
