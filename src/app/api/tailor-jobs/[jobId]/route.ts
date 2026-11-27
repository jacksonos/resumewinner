import { handle } from '../../_lib/errors';
import { getTailorJob } from '../../_lib/tailorJobs';

export async function GET(req: Request, ctx: { params: Promise<{ jobId: string }> }) {
  void req.url; // keeps the handler dynamic
  return handle(async () => {
    const { jobId } = await ctx.params;
    const job = getTailorJob(jobId);
    if (!job) throw new Error('TAILOR_JOB_NOT_FOUND');
    return Response.json(job);
  });
}
