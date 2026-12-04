import { createAnthropicLlm, ANTHROPIC_MODELS } from '../anthropicLlm';
import { cachedLlm } from '../cachedLlm';
import { createOpenAiCompatibleLlm, type OpenAiCompatibleOptions } from '../openAiCompatibleLlm';
import type { CacheRepo, LlmPort } from '../../application/ports';
import { PROMPT_VERSION } from './prompts';

export type Env = Record<string, string | undefined>;
export type ProviderName = 'anthropic' | 'openrouter' | 'groq' | 'openai' | 'custom';
export const PROVIDER_NAMES: ProviderName[] = ['anthropic', 'openrouter', 'groq', 'openai', 'custom'];

const val = (env: Env, k: string): string | undefined => env[k]?.trim() || undefined;

interface Preset {
  keyVar: string;
  baseUrl: string;
  baseVar?: string;
  modelVars: [string, string];
  /** Defaults only where we know the ids; Groq and OpenAI ids change, so there the user must say. */
  defaults?: { extract: string; reason: string };
}
const OPENAI_FAMILY: Record<Exclude<ProviderName, 'anthropic'>, Preset> = {
  openrouter: {
    keyVar: 'OPENROUTER_API_KEY', baseUrl: 'https://openrouter.ai/api/v1', baseVar: 'OPENROUTER_BASE_URL',
    modelVars: ['OPENROUTER_MODEL_EXTRACT', 'OPENROUTER_MODEL_REASON'],
    defaults: { extract: 'anthropic/claude-haiku-4.5', reason: 'anthropic/claude-sonnet-4.5' },
  },
  groq: { keyVar: 'GROQ_API_KEY', baseUrl: 'https://api.groq.com/openai/v1', modelVars: ['GROQ_MODEL_EXTRACT', 'GROQ_MODEL_REASON'] },
  openai: { keyVar: 'OPENAI_API_KEY', baseUrl: 'https://api.openai.com/v1', modelVars: ['OPENAI_MODEL_EXTRACT', 'OPENAI_MODEL_REASON'] },
  custom: { keyVar: 'LLM_API_KEY', baseUrl: '', baseVar: 'LLM_BASE_URL', modelVars: ['LLM_MODEL_EXTRACT', 'LLM_MODEL_REASON'] },
};

/** LLM_TEMPERATURE: default 0, a number from 0 to 2. */
export function resolveTemperature(env: Env): number {
  const raw = val(env, 'LLM_TEMPERATURE');
  if (raw === undefined) return 0;
  const t = Number(raw);
  if (!Number.isFinite(t) || t < 0 || t > 2) throw new Error('LLM_TEMPERATURE_INVALID');
  return t;
}

/** LLM_MAX_RETRIES: an integer from 0 to 10, default 3. Applies to the OpenAI-compatible adapter. */
export function resolveMaxRetries(env: Env): number {
  const raw = val(env, 'LLM_MAX_RETRIES');
  if (raw === undefined) return 3;
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || n > 10) throw new Error('LLM_RETRIES_INVALID');
  return n;
}

/** Providers whose key (or, for custom, base URL) is set. */
export const configuredProviders = (env: Env): ProviderName[] =>
  PROVIDER_NAMES.filter((n) => (n === 'anthropic' ? val(env, 'ANTHROPIC_API_KEY') : val(env, n === 'custom' ? 'LLM_BASE_URL' : OPENAI_FAMILY[n].keyVar)));

/**
 * LLM_PROVIDER wins (an unknown value is ignored, as before). Otherwise by the keys present:
 * none -> anthropic (it then reports LLM_NOT_CONFIGURED), one -> that provider, OpenRouter + Anthropic -> openrouter (the historical
 * behaviour), anything else -> LLM_PROVIDER_AMBIGUOUS instead of a silent pick.
 */
export function selectProvider(env: Env): ProviderName {
  const p = val(env, 'LLM_PROVIDER');
  if (p && (PROVIDER_NAMES as string[]).includes(p)) return p as ProviderName;
  const present = configuredProviders(env);
  if (present.length === 0) return 'anthropic';
  if (present.length === 1) return present[0]!;
  if (present.length === 2 && present.includes('openrouter') && present.includes('anthropic')) return 'openrouter';
  throw new Error(`LLM_PROVIDER_AMBIGUOUS: ${present.join(', ')}`);
}

export type LlmConfig =
  | { provider: 'anthropic'; apiKey: string; temperature: number; extractModel: string }
  | { provider: Exclude<ProviderName, 'anthropic'>; options: OpenAiCompatibleOptions };

/** Everything the adapters need, from the environment. Throws the LLM_* configuration errors. */
export function resolveLlmConfig(env: Env): LlmConfig {
  const provider = selectProvider(env);
  const temperature = resolveTemperature(env);
  const maxRetries = resolveMaxRetries(env);
  if (provider === 'anthropic') {
    return { provider, apiKey: val(env, 'ANTHROPIC_API_KEY') ?? '', temperature: Math.min(temperature, 1), extractModel: ANTHROPIC_MODELS.extract }; // Anthropic caps at 1
  }
  const preset = OPENAI_FAMILY[provider];
  const apiKey = val(env, preset.keyVar) ?? '';
  const baseUrl = (preset.baseVar && val(env, preset.baseVar)) || preset.baseUrl;
  const [exVar, reVar] = preset.modelVars;
  const extract = val(env, exVar) ?? preset.defaults?.extract;
  const reason = val(env, reVar) ?? preset.defaults?.reason;
  const custom = provider === 'custom';
  const configured = custom ? Boolean(baseUrl) : Boolean(apiKey); // a local server may need no key
  if (configured && (!extract || !reason)) throw new Error(`LLM_MODEL_MISSING: set ${[!extract && exVar, !reason && reVar].filter(Boolean).join(' and ')}`);
  const e = val(env, 'LLM_REASONING_EFFORT') ?? val(env, 'OPENROUTER_REASONING_EFFORT');
  const s = val(env, 'LLM_STRUCTURED') ?? val(env, 'OPENROUTER_STRUCTURED');
  return {
    provider,
    options: {
      baseUrl, apiKey, models: { extract: extract ?? '', reason: reason ?? '' }, temperature, maxRetries,
      structured: s === 'json_schema' ? 'json_schema' : 'tools',
      ...(e === 'low' || e === 'medium' || e === 'high' ? { reasoningEffort: e } : {}),
      providerName: provider,
      requireKey: !custom || !baseUrl,
    },
  };
}

/** Provider + extraction model + prompt version: what makes a cached master extraction stale. */
export const extractionSalt = (c: LlmConfig): string =>
  [c.provider, c.provider === 'anthropic' ? c.extractModel : c.options.models.extract, PROMPT_VERSION].join('|');

const failing = (err: unknown): LlmPort => {
  const fail = () => Promise.reject(err);
  return { extractMaster: fail, extractOffer: fail, mapRequirements: fail, writeBullets: fail, entails: fail };
};

/**
 * The one place that turns the environment into an LlmPort. A configuration problem does not throw here (screens that need no model
 * must keep working): every method rejects with the LLM_* code instead. Pass `cache` to memoize extractMaster/extractOffer/mapRequirements.
 */
export function createLlmFromEnv(env: Env, opts: { cache?: CacheRepo; fetch?: typeof fetch; sleep?: (ms: number) => Promise<void> } = {}): LlmPort {
  let config: LlmConfig;
  try {
    config = resolveLlmConfig(env);
  } catch (err) {
    return failing(err);
  }
  const inner = config.provider === 'anthropic'
    ? createAnthropicLlm({ apiKey: config.apiKey, temperature: config.temperature })
    : createOpenAiCompatibleLlm({ ...config.options, ...(opts.fetch ? { fetch: opts.fetch } : {}), ...(opts.sleep ? { sleep: opts.sleep } : {}) });
  return opts.cache ? cachedLlm(inner, opts.cache, { salt: extractionSalt(config) }) : inner;
}
