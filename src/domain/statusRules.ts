import type { FactStatus } from './types';

export function statusFromSource(section: string, text: string): FactStatus {
  if (/brechas|gaps/i.test(section)) return 'gap';
  if (/\[VERIFICAR\]|por confirmar/i.test(text)) return 'unverified';
  return 'confirmed'; // builder's call: the master is the user's own document
}
