import type { ExtractedFact, LlmPort } from '@/application/ports';
import type { Bullet, Fact, Mapping, Profile, Requirement } from '@/domain/types';

export type WriteInput = Parameters<LlmPort['writeBullets']>[0];

export interface Canned {
  master?: { profile: Profile; facts: ExtractedFact[] };
  offer?: { title: string; company: string; language: string; requirements: Omit<Requirement, 'id'>[] };
  mappings?: Mapping[];
  /** Bullets returned by writeBullets; a function lets a test react to feedback on retry. */
  bullets?: Bullet[] | ((input: WriteInput) => Bullet[]);
  /** entails verdict per bullet; default ok. */
  entails?: (b: Bullet) => { ok: boolean; unsupported: string[] };
}

/** Canned results injected via the constructor; `calls` records method name + args. */
export class FakeLlm implements LlmPort {
  calls: { method: string; args: unknown[] }[] = [];
  constructor(private canned: Canned = {}) {}
  async extractMaster(markdown: string) {
    this.calls.push({ method: 'extractMaster', args: [markdown] });
    return this.canned.master!;
  }
  async extractOffer(raw: string) {
    this.calls.push({ method: 'extractOffer', args: [raw] });
    return this.canned.offer!;
  }
  async mapRequirements(reqs: Requirement[], facts: Fact[]) {
    this.calls.push({ method: 'mapRequirements', args: [reqs, facts] });
    return this.canned.mappings ?? [];
  }
  async writeBullets(input: WriteInput) {
    this.calls.push({ method: 'writeBullets', args: [input] });
    const b = this.canned.bullets ?? [];
    return typeof b === 'function' ? b(input) : b;
  }
  async entails(b: Bullet, facts: Fact[]) {
    this.calls.push({ method: 'entails', args: [b, facts] });
    return this.canned.entails?.(b) ?? { ok: true, unsupported: [] };
  }
}
