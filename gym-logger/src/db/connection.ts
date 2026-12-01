import { db } from './dexie';

// iOS Safari (særlig appen lagt til på Hjem-skjermen) kan stenge databasen på telefonen når appen ligger i
// bakgrunnen. Appen holder da på en død forbindelse, og alt som leser eller skriver feiler med f.eks.
// «Attempt to get all index records from database without an in-progress transaction» eller «Transaction aborted»,
// til appen startes på nytt. Her kjenner vi igjen feilene og åpner databasen på nytt. Dataene ligger trygt på disk.
// iOS can close the app's IndexedDB connection in the background; detect it and reopen.

export { isLostConnection } from './lostConnection';
import { isLostConnection } from './lostConnection';

let reopening: Promise<void> | null = null;

/** Lukker den døde forbindelsen og åpner databasen igjen. Reopens the database after a lost connection. */
export function reconnect(): Promise<void> {
  reopening ??= (async () => {
    try {
      db.close({ disableAutoOpen: false });
      await db.open();
    } finally {
      reopening = null;
    }
  })();
  return reopening;
}

/** Sjekker forbindelsen med en liten lesing, og åpner på nytt hvis den er borte. Returnerer true hvis den ble åpnet på nytt. */
export async function checkConnection(): Promise<boolean> {
  try {
    await db.kv.get('__ping');
    return false;
  } catch (e) {
    if (!isLostConnection(e)) return false;
    await reconnect();
    return true;
  }
}

/** Kjører `fn`, og én gang til etter ny tilkobling hvis forbindelsen var borte. Runs fn, retrying once after a reconnect. */
export async function withReconnect<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!isLostConnection(e)) throw e;
    await reconnect();
    return fn();
  }
}

/** Sjekk forbindelsen hver gang appen kommer fram igjen, og ved uventede feil. Install the guard once at startup. */
export function guardConnection() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void checkConnection().catch(() => {});
  });
  window.addEventListener('pageshow', () => void checkConnection().catch(() => {}));
  window.addEventListener('unhandledrejection', (e) => {
    if (isLostConnection(e.reason)) void reconnect().catch(() => {});
  });
}
