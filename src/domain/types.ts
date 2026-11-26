export type FactType = 'role'|'skill'|'project'|'education'|'certification'|'metric'|'achievement';
export type FactStatus = 'confirmed'|'unverified'|'gap';
export interface Period { start: string; end: string | null }   // 'YYYY-MM'; null = present
export interface Fact { id: string; type: FactType; text: string; source: string;
  status: FactStatus; period?: Period; parentId?: string; evidenceNote?: string; tags: string[] }
export interface Profile { name: string; headline: string; contactLine: string }
export interface Requirement { id: string; text: string; kind: 'must'|'nice'; keywords: string[] }
export interface Mapping { requirementId: string; coverage: 'covered'|'partial'|'gap'; factIds: string[] }
export interface FitItem extends Mapping { effective: 'covered'|'partial'|'gap' }
export interface FitReport { items: FitItem[]; score: number; ceiling: number }
export type DroppedBullet = Bullet & { reasons: string[] };
export interface Bullet { section: 'summary'|'experience'|'project'; parentId?: string; text: string; factIds: string[] }
