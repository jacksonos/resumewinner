import type { ExtractedFact, LlmPort } from '@/application/ports';
import type { Profile } from '@/domain/types';

export interface Canned {
  master?: { profile: Profile; facts: ExtractedFact[] };
}

export class FakeLlm implements LlmPort {
  calls: { method: string; args: unknown[] }[] = [];
  constructor(private canned: Canned = {}) {}
  async extractMaster(markdown: string) {
    this.calls.push({ method: 'extractMaster', args: [markdown] });
    return this.canned.master!;
  }
}
