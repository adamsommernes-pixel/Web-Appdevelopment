import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { deleteOwnPhotos } from './cloud';

/** Falsk Storage med en liste filer per mappe. Fake Storage with files per folder. */
function fakeStorage(files: Record<string, string[]>, opts: { listError?: boolean } = {}) {
  const removed: string[] = [];
  const bucket = {
    list: async (folder: string, { limit }: { limit: number }) =>
      opts.listError
        ? { data: null, error: new Error('Bucket not found') }
        : { data: (files[folder] ?? []).slice(0, limit).map((name) => ({ name })), error: null },
    remove: async (paths: string[]) => {
      removed.push(...paths);
      for (const p of paths) {
        const [folder, name] = p.split('/');
        files[folder] = (files[folder] ?? []).filter((n) => n !== name);
      }
      return { data: [], error: null };
    },
  };
  const sb = { storage: { from: (b: string) => (expect(b).toBe('workout-photos'), bucket) } } as unknown as Pick<SupabaseClient, 'storage'>;
  return { sb, removed, files };
}

describe('deleteOwnPhotos', () => {
  it('removes every photo in the user folder, page by page, and nothing else', async () => {
    const mine = Array.from({ length: 230 }, (_, i) => `w${i}.jpg`);
    const { sb, removed, files } = fakeStorage({ me: [...mine], other: ['x.jpg'] });
    await deleteOwnPhotos(sb, 'me');
    expect(removed).toHaveLength(230);
    expect(removed.every((p) => p.startsWith('me/'))).toBe(true);
    expect(files.me).toEqual([]);
    expect(files.other).toEqual(['x.jpg']);
  });

  it('does nothing and does not throw when the bucket is missing', async () => {
    const { sb, removed } = fakeStorage({}, { listError: true });
    await expect(deleteOwnPhotos(sb, 'me')).resolves.toBeUndefined();
    expect(removed).toEqual([]);
  });
});
