import { describe, it, expect } from 'vitest';
import { RESTORED_STATUS, statusAfterEdit } from '@/app/_lib/factActions';

describe('fact status transitions in the vault', () => {
  it('editing: rejected -> unverified, unverified -> confirmed, confirmed stays confirmed', () => {
    expect(statusAfterEdit('gap')).toBe('unverified');
    expect(statusAfterEdit('unverified')).toBe('confirmed');
    expect(statusAfterEdit('confirmed')).toBe('confirmed');
  });
  it('restore sends a rejected fact back to pending', () => {
    expect(RESTORED_STATUS).toBe('unverified');
  });
});
