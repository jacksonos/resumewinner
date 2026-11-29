import { getDeps } from '@/composition';
import { getVersionHealth } from '@/application/resumeHealth';
import { handle } from '../../../_lib/errors';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    return Response.json(getVersionHealth({ store: getDeps().store }, id));
  });
}
