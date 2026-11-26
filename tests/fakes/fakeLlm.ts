import type { ExtractedFact, LlmPort } from '@/application/ports';
import type { Fact, Mapping, Profile, Requirement } from '@/domain/types';

export interface Canned {
  master?: { profile: Profile; facts: ExtractedFact[] };
  offer?: { title: string; company: string; language: string; requirements: Omit<Requirement, 'id'>[] };
  mappings?: Mapping[];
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
}
