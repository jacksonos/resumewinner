import { rmSync } from 'node:fs';
import { getDeps } from '@/composition';
import { handle } from '../_lib/errors';

export async function DELETE() {
  return handle(async () => {
    const { store, exportsDir } = getDeps();
    store.wipe();
    rmSync(exportsDir, { recursive: true, force: true });
    return Response.json({ ok: true });
  });
}
