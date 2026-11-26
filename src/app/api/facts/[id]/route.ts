import { getDeps } from '@/composition';
import { handle, readJson } from '../../_lib/errors';

const STATUSES = ['confirmed', 'unverified', 'gap'] as const;

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const { status, text } = await readJson(req);
    const { facts } = getDeps().store;
    if (!facts.get(id)) throw new Error('FACT_NOT_FOUND');
    if (status !== undefined && !STATUSES.includes(status as (typeof STATUSES)[number])) throw new Error('BAD_REQUEST');
    if (text !== undefined && (typeof text !== 'string' || !text.trim())) throw new Error('BAD_REQUEST');
    if (typeof text === 'string') facts.update(id, { text });
    if (status !== undefined) facts.setStatus(id, status as (typeof STATUSES)[number]);
    return Response.json(facts.get(id));
  });
}
