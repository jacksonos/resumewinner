import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { Period, Profile, Requirement, FitReport, DroppedBullet } from '../../domain/types';
import type { ResumeDoc } from '../../domain/resumeDoc';

export const facts = sqliteTable('facts', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  text: text('text').notNull(),
  source: text('source').notNull(),
  status: text('status').notNull(),
  period: text('period', { mode: 'json' }).$type<Period | null>(),
  parentId: text('parent_id'),
  evidenceNote: text('evidence_note'),
  tags: text('tags', { mode: 'json' }).$type<string[]>().notNull(),
});
export const profile = sqliteTable('profile', {
  id: text('id').primaryKey(),
  data: text('data', { mode: 'json' }).$type<Profile>().notNull(),
});
export const offers = sqliteTable('offers', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  company: text('company').notNull(),
  language: text('language').notNull(),
  raw: text('raw').notNull(),
  requirements: text('requirements', { mode: 'json' }).$type<Requirement[]>().notNull(),
  fit: text('fit', { mode: 'json' }).$type<FitReport>().notNull(),
});
export const versions = sqliteTable('versions', {
  id: text('id').primaryKey(),
  offerId: text('offer_id').notNull(),
  createdAt: text('created_at').notNull(),
  doc: text('doc', { mode: 'json' }).$type<ResumeDoc>().notNull(),
  factIds: text('fact_ids', { mode: 'json' }).$type<string[]>().notNull(),
  dropped: text('dropped', { mode: 'json' }).$type<DroppedBullet[]>().notNull(),
});
export const cache = sqliteTable('cache', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
