import { describe, it, expect, vi } from 'vitest';
import { handle } from '@/app/api/_lib/errors';

const run = (msg: string) => handle(async () => { throw new Error(msg); });

describe('handle', () => {
  it.each([
    ['EMPTY_OFFER', 400], ['NO_REQUIREMENTS', 400], ['LLM_NOT_CONFIGURED', 503],
    ['OFFER_NOT_FOUND', 404], ['VERSION_NOT_FOUND', 404], ['NO_PROFILE', 409],
  ])('%s -> %i', async (code, status) => {
    const r = await run(code);
    expect(r.status).toBe(status);
    expect(await r.json()).toEqual({ error: code });
  });
  it('LLM_UPSTREAM_ERROR with status suffix -> 502 with only the code', async () => {
    const r = await run('LLM_UPSTREAM_ERROR: 401');
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ error: 'LLM_UPSTREAM_ERROR' });
  });
  it('unknown error -> generic 500 without the message', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = await run('secret db path /x/y');
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain('secret');
  });
});
