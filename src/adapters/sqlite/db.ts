import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Store } from '../../application/ports';
import { makeRepos } from './repos';

const DDL = `
CREATE TABLE IF NOT EXISTS facts (id TEXT PRIMARY KEY, type TEXT NOT NULL, text TEXT NOT NULL, source TEXT NOT NULL,
  status TEXT NOT NULL, period TEXT, parent_id TEXT, evidence_note TEXT, tags TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS profile (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS offers (id TEXT PRIMARY KEY, title TEXT NOT NULL, company TEXT NOT NULL, language TEXT NOT NULL,
  raw TEXT NOT NULL, requirements TEXT NOT NULL, fit TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, offer_id TEXT NOT NULL, created_at TEXT NOT NULL,
  doc TEXT NOT NULL, fact_ids TEXT NOT NULL, dropped TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export function openStore(path: string): Store {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.exec(DDL);
  return makeRepos(drizzle(sqlite));
}
