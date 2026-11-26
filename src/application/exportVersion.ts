import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ResumeDoc } from '../domain/resumeDoc';
import type { Store } from './ports';

export interface ExportDeps {
  store: Store;
  toMarkdown: (d: ResumeDoc) => string;
  toDocx: (d: ResumeDoc) => Promise<Buffer>;
  toPdf?: (d: ResumeDoc) => Promise<Buffer>; // omitted = no PDF
}

const slug = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';

export async function exportVersion(deps: ExportDeps, versionId: string, dir: string): Promise<{ folder: string; files: string[] }> {
  const v = deps.store.versions.get(versionId);
  if (!v) throw new Error('VERSION_NOT_FOUND');
  const o = deps.store.offers.get(v.offerId)?.offer;
  const [date, time] = v.createdAt.slice(0, 16).split('T'); // UTC
  const folder = join(dir, `${date}_${time.replace(':', '')}_${slug(o?.title ?? 'cv')}_${slug(o?.company ?? 'company')}`);
  mkdirSync(folder, { recursive: true });
  const out: [string, string | Buffer][] = [['CV.md', deps.toMarkdown(v.doc)], ['CV.docx', await deps.toDocx(v.doc)]];
  if (deps.toPdf) out.push(['CV.pdf', await deps.toPdf(v.doc)]);
  for (const [name, data] of out) writeFileSync(join(folder, name), data);
  return { folder, files: out.map(([n]) => n) };
}
