import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { exportDeps, getDeps } from '@/composition';
import { exportVersion } from '@/application/exportVersion';
import { handle } from '../../../_lib/errors';

const FORMATS = {
  md: { file: 'CV.md', type: 'text/markdown; charset=utf-8' },
  docx: { file: 'CV.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  pdf: { file: 'CV.pdf', type: 'application/pdf' },
} as const;

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const format = new URL(req.url).searchParams.get('format') ?? 'md';
    if (!(format in FORMATS)) throw new Error('BAD_REQUEST');
    const f = FORMATS[format as keyof typeof FORMATS];
    const { store, exportsDir } = getDeps();
    const { folder } = await exportVersion(exportDeps(store, format === 'pdf'), id, exportsDir);
    return new Response(new Uint8Array(readFileSync(join(/*turbopackIgnore: true*/ folder, f.file))), {
      headers: { 'Content-Type': f.type, 'Content-Disposition': `attachment; filename="${f.file}"` },
    });
  });
}
