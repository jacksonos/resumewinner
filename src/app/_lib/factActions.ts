import type { FactStatus } from '@/domain/types';

/** Status a fact gets when the user edits and saves it: a rejected fact goes back to pending, never straight to confirmed. */
export const statusAfterEdit = (s: FactStatus): FactStatus => (s === 'gap' ? 'unverified' : 'confirmed');

/** Restoring a rejected fact returns it to pending review. */
export const RESTORED_STATUS: FactStatus = 'unverified';
