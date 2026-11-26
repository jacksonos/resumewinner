import type { Bullet, DroppedBullet, Fact, FactStatus, FactType, FitReport, Mapping, Period, Profile, Requirement } from '../domain/types';
import type { ResumeDoc } from '../domain/resumeDoc';

export interface FactRepo { upsertMany(f: Fact[]): void; all(): Fact[]; get(id: string): Fact|undefined;
  setStatus(id: string, s: FactStatus): void; update(id: string, patch: Partial<Pick<Fact,'text'|'evidenceNote'>>): void }
export interface ProfileRepo { get(): Profile|undefined; set(p: Profile): void }
export interface Offer { id: string; title: string; company: string; language: string; raw: string; requirements: Requirement[] }
export interface OfferRepo { save(o: Offer, fit: FitReport): void; get(id: string): { offer: Offer; fit: FitReport }|undefined; list(): Offer[] }
export interface ResumeVersion { id: string; offerId: string; createdAt: string; doc: ResumeDoc; factIds: string[]; dropped: DroppedBullet[] }
export interface VersionRepo { save(v: ResumeVersion): void; get(id: string): ResumeVersion|undefined; list(): ResumeVersion[] }
export interface CacheRepo { get(key: string): string|undefined; set(key: string, value: string): void }
export interface Store { facts: FactRepo; profile: ProfileRepo; offers: OfferRepo; versions: VersionRepo; cache: CacheRepo; wipe(): void }


export interface ExtractedFact { type: FactType; text: string; section: string; period?: Period; parentText?: string; tags: string[] }
export interface LlmPort {
  extractMaster(markdown: string): Promise<{ profile: Profile; facts: ExtractedFact[] }>;
  extractOffer(raw: string): Promise<{ title: string; company: string; language: string; requirements: Omit<Requirement,'id'>[] }>;
  mapRequirements(reqs: Requirement[], facts: Fact[]): Promise<Mapping[]>;
  writeBullets(input: { requirements: Requirement[]; facts: Fact[]; language: string; feedback?: { bullet: Bullet; reasons: string[] }[] }): Promise<Bullet[]>;
  entails(b: Bullet, facts: Fact[]): Promise<{ ok: boolean; unsupported: string[] }>;
}
