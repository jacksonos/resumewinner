import { randomUUID } from 'node:crypto';
import type { ResumeVersion } from '@/application/ports';
import type { TailorProgress } from '@/application/tailor';
import { errorCode } from './errors';

export interface TailorJob {
  status: 'running' | 'done' | 'error';
  phase: TailorProgress['phase'];
  done: number;
  total: number;
  startedAt: number;
  versionId?: string;
  error?: string;
}

const TTL_MS = 60 * 60 * 1000;

// ponytail: in-memory, single-process, local-first; entries expire after 1 hour. A restart loses running jobs; persist in SQLite if that ever matters.
// Kept on globalThis so every route bundle (and dev HMR) sees the same map.
const g = globalThis as { __tailorJobs?: Map<string, TailorJob> };
const jobs = (g.__tailorJobs ??= new Map());

/** Starts `run` in the background and returns its job id immediately. */
export function startTailorJob(run: (onProgress: (p: TailorProgress) => void) => Promise<ResumeVersion>): string {
  for (const [id, j] of jobs) if (Date.now() - j.startedAt > TTL_MS) jobs.delete(id);
  const id = randomUUID();
  const job: TailorJob = { status: 'running', phase: 'selecting', done: 0, total: 0, startedAt: Date.now() };
  jobs.set(id, job);
  run((p) => Object.assign(job, p)).then(
    (v) => { job.status = 'done'; job.versionId = v.id; },
    (e) => { job.status = 'error'; job.error = errorCode(e) ?? 'INTERNAL_ERROR'; if (!errorCode(e)) console.error(e); },
  );
  return id;
}

export const getTailorJob = (id: string): TailorJob | undefined => jobs.get(id);
