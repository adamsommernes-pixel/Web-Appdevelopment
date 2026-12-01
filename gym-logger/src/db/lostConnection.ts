// Uten avhengigheter, så feilskjermen kan bruke den. No dependencies, so the error screen can use it.
// Se connection.ts. See connection.ts.

const LOST =
  /without an in-progress transaction|connection to indexed database server lost|database connection is closing|transaction aborted|database has been closed|DatabaseClosedError/i;

/** Er feilen at forbindelsen til databasen på telefonen er borte? Is this a lost IndexedDB connection? */
export function isLostConnection(err: unknown): boolean {
  for (let e = err as { name?: string; message?: string; inner?: unknown } | undefined, i = 0; e && i < 4; i++) {
    const text = `${e.name ?? ''} ${e.message ?? String(e)}`;
    if (LOST.test(text)) return true;
    e = e.inner as typeof e;
  }
  return false;
}
