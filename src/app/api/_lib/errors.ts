const MAP: Record<string, number> = {
  EMPTY_OFFER: 400,
  NO_REQUIREMENTS: 400,
  BAD_REQUEST: 400,
  LLM_NOT_CONFIGURED: 503,
  OFFER_NOT_FOUND: 404,
  VERSION_NOT_FOUND: 404,
  FACT_NOT_FOUND: 404,
  QUESTION_NOT_FOUND: 404,
  NO_PROFILE: 409,
};

/** Runs a handler body and maps known use-case errors to readable JSON; never leaks a stack. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    const code = e instanceof Error ? e.message : '';
    if (code in MAP) return Response.json({ error: code }, { status: MAP[code] });
    console.error(e);
    return Response.json({ error: 'INTERNAL_ERROR', message: 'Something went wrong.' }, { status: 500 });
  }
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const body: unknown = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new Error('BAD_REQUEST');
  return body as Record<string, unknown>;
}
