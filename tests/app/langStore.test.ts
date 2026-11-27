import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const fakeStorage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const load = async () => { vi.resetModules(); return import('@/app/_lib/langStore'); };

beforeEach(() => { vi.unstubAllGlobals(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('langStore', () => {
  it('defaults to es and the server snapshot is always es', async () => {
    vi.stubGlobal('localStorage', fakeStorage());
    const s = await load();
    expect(s.getLang()).toBe('es');
    s.setLang('en');
    expect(s.getLang()).toBe('en');
    expect(s.getServerLang()).toBe('es');
  });
  it('setLang persists to storage and notifies subscribers until they unsubscribe', async () => {
    const st = fakeStorage();
    vi.stubGlobal('localStorage', st);
    const s = await load();
    const cb = vi.fn();
    const off = s.subscribe(cb);
    s.setLang('en');
    expect(st.getItem('cv.lang')).toBe('en');
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    s.setLang('es');
    expect(cb).toHaveBeenCalledTimes(1);
  });
  it('reads a previously stored language', async () => {
    const st = fakeStorage();
    st.setItem('cv.lang', 'en');
    vi.stubGlobal('localStorage', st);
    expect((await load()).getLang()).toBe('en');
  });
  it('falls back to memory when localStorage is blocked', async () => {
    const boom = () => { throw new Error('blocked'); };
    vi.stubGlobal('localStorage', { getItem: boom, setItem: boom });
    const s = await load();
    expect(s.getLang()).toBe('es');
    s.setLang('en');
    expect(s.getLang()).toBe('en');
  });
});
