import { getDeps } from '@/composition';
import { tailorResume } from '@/application/tailor';
import { handle } from '../../../_lib/errors';
import { startTailorJob } from '../../../_lib/tailorJobs';

/** Starts tailoring in the background (it can take minutes); poll GET /api/tailor-jobs/[jobId]. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const deps = getDeps();
    if (!deps.store.offers.get(id)) throw new Error('OFFER_NOT_FOUND');
    if (!deps.store.profile.get()) throw new Error('NO_PROFILE');
    const jobId = startTailorJob((onProgress) => tailorResume(deps, id, onProgress));
    return Response.json({ jobId }, { status: 202 });
  });
}
