import { eq, sql } from 'drizzle-orm';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type { Fact, FactStatus } from '../../domain/types';
import type { Offer, Store } from '../../application/ports';
import * as t from './schema';

const toFact = (r: typeof t.facts.$inferSelect): Fact => ({
  id: r.id, type: r.type as Fact['type'], text: r.text, source: r.source, status: r.status as FactStatus,
  ...(r.period ? { period: r.period } : {}),
  ...(r.parentId ? { parentId: r.parentId } : {}),
  ...(r.evidenceNote ? { evidenceNote: r.evidenceNote } : {}),
  tags: r.tags,
});
const fromFact = (f: Fact): typeof t.facts.$inferInsert => ({
  id: f.id, type: f.type, text: f.text, source: f.source, status: f.status, period: f.period ?? null,
  parentId: f.parentId ?? null, evidenceNote: f.evidenceNote ?? null, tags: f.tags,
});
const toOffer = (r: typeof t.offers.$inferSelect): Offer =>
  ({ id: r.id, title: r.title, company: r.company, language: r.language, raw: r.raw, requirements: r.requirements });

export function makeRepos(db: BetterSQLite3Database): Store {
  const factSet = {
    type: sql`excluded.type`, text: sql`excluded.text`, source: sql`excluded.source`, status: sql`excluded.status`,
    period: sql`excluded.period`, parentId: sql`excluded.parent_id`, evidenceNote: sql`excluded.evidence_note`,
    tags: sql`excluded.tags`,
  };
  return {
    facts: {
      upsertMany: (fs) => {
        db.transaction((tx) => {
          for (const f of fs)
            tx.insert(t.facts).values(fromFact(f)).onConflictDoUpdate({ target: t.facts.id, set: factSet }).run();
        });
      },
      all: () => db.select().from(t.facts).all().map(toFact),
      get: (id) => { const r = db.select().from(t.facts).where(eq(t.facts.id, id)).get(); return r && toFact(r); },
      setStatus: (id, status) => { db.update(t.facts).set({ status }).where(eq(t.facts.id, id)).run(); },
      update: (id, p) => { if (Object.keys(p).length) db.update(t.facts).set(p).where(eq(t.facts.id, id)).run(); },
    },
    profile: {
      get: () => db.select().from(t.profile).get()?.data,
      set: (data) => {
        db.insert(t.profile).values({ id: 'me', data }).onConflictDoUpdate({ target: t.profile.id, set: { data } }).run();
      },
    },
    offers: {
      save: (o, fit) => {
        const v = { ...o, fit };
        db.insert(t.offers).values(v).onConflictDoUpdate({ target: t.offers.id, set: v }).run();
      },
      get: (id) => {
        const r = db.select().from(t.offers).where(eq(t.offers.id, id)).get();
        return r && { offer: toOffer(r), fit: r.fit };
      },
      list: () => db.select().from(t.offers).all().map(toOffer),
    },
    versions: {
      save: (v) => { db.insert(t.versions).values(v).onConflictDoUpdate({ target: t.versions.id, set: v }).run(); },
      get: (id) => db.select().from(t.versions).where(eq(t.versions.id, id)).get(),
      list: () => db.select().from(t.versions).all(),
    },
    cache: {
      get: (key) => db.select().from(t.cache).where(eq(t.cache.key, key)).get()?.value,
      set: (key, value) => {
        db.insert(t.cache).values({ key, value }).onConflictDoUpdate({ target: t.cache.key, set: { value } }).run();
      },
    },
    wipe: () => {
      db.transaction((tx) => {
        for (const tb of [t.facts, t.profile, t.offers, t.versions, t.cache]) tx.delete(tb).run();
      });
    },
  };
}
