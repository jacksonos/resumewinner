const MAP: Record<string, number> = {
  EMPTY_OFFER: 400,
  NO_REQUIREMENTS: 400,
  BAD_REQUEST: 400,
  LLM_NOT_CONFIGURED: 503,
  LLM_MODEL_MISSING: 503,
  LLM_PROVIDER_AMBIGUOUS: 503,
  LLM_TEMPERATURE_INVALID: 503,
  LLM_RETRIES_INVALID: 503,
  OFFER_NOT_FOUND: 404,
  LLM_UPSTREAM_ERROR: 502,
  VERSION_NOT_FOUND: 404,
  FACT_NOT_FOUND: 404,
  QUESTION_NOT_FOUND: 404,
  NO_PROFILE: 409,
  TAILOR_JOB_NOT_FOUND: 404,
};

/** The known use-case error code of `e` ('LLM_UPSTREAM_ERROR: 401' -> 'LLM_UPSTREAM_ERROR'), or undefined. */
export function errorCode(e: unknown): string | undefined {
  const code = e instanceof Error ? e.message.split(':')[0]! : '';
  return code in MAP ? code : undefined;
}

/** Runs a handler body and maps known use-case errors to readable JSON; never leaks a stack. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    const code = errorCode(e);
    if (code) return Response.json({ error: code }, { status: MAP[code] });
    console.error(e);
    return Response.json({ error: 'INTERNAL_ERROR', message: 'Something went wrong.' }, { status: 500 });
  }
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  const body: unknown = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new Error('BAD_REQUEST');
  return body as Record<string, unknown>;
}
