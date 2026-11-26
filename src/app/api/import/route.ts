import { getDeps } from '@/composition';
import { importMaster } from '@/application/importMaster';
import { handle, readJson } from '../_lib/errors';

export async function POST(req: Request) {
  return handle(async () => {
    const { markdown } = await readJson(req);
    if (typeof markdown !== 'string' || !markdown.trim()) throw new Error('BAD_REQUEST');
    return Response.json(await importMaster(getDeps(), markdown));
  });
}
