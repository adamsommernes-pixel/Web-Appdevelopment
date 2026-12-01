import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, openUserDb } from './dexie';
import { checkConnection, isLostConnection, withReconnect } from './connection';

let n = 0;
beforeEach(() => {
  openUserDb(`conn-${++n}`);
});

describe('tapt forbindelse til databasen (iOS)', () => {
  it('kjenner igjen feilene fra iPhone-rapportene, også inni Dexie-feil', () => {
    const ios = (message: string) => Object.assign(new Error(message), { name: 'UnknownError' });
    expect(isLostConnection(ios('Attempt to get all index records from database without an in-progress transaction'))).toBe(true);
    expect(isLostConnection(ios('Attempt to delete range from database without an in-progress transaction'))).toBe(true);
    expect(isLostConnection(new Error('Transaction aborted'))).toBe(true);
    expect(isLostConnection({ name: 'DatabaseClosedError', message: 'x', inner: null })).toBe(true);
    expect(
      isLostConnection({
        name: 'AbortError',
        message: 'wrapper',
        inner: ios('Connection to Indexed Database server lost. Refresh the page to try again'),
      }),
    ).toBe(true);
    expect(isLostConnection(new Error('Failed to fetch'))).toBe(false);
    expect(isLostConnection(new Error('ConstraintError: Key already exists'))).toBe(false);
  });

  const iosError = () =>
    Object.assign(new Error('Attempt to get all index records from database without an in-progress transaction'), { name: 'UnknownError' });

  it('åpner databasen igjen når iOS har drept forbindelsen, og dataene er der', async () => {
    await db.kv.put({ key: 'x', value: 1 });
    const close = vi.spyOn(db, 'close');
    vi.spyOn(db.kv, 'get').mockRejectedValueOnce(iosError());
    expect(await checkConnection()).toBe(true);
    expect(close).toHaveBeenCalledWith({ disableAutoOpen: false });
    expect(db.isOpen()).toBe(true);
    expect((await db.kv.get('x'))?.value).toBe(1);
    vi.restoreAllMocks();
  });

  it('rører ikke forbindelsen ved andre feil', async () => {
    const close = vi.spyOn(db, 'close');
    vi.spyOn(db.kv, 'get').mockRejectedValueOnce(new Error('QuotaExceededError'));
    expect(await checkConnection()).toBe(false);
    expect(close).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('withReconnect prøver én gang til etter ny tilkobling', async () => {
    await db.kv.put({ key: 'y', value: 2 });
    let calls = 0;
    const value = await withReconnect(async () => {
      if (++calls === 1) throw iosError();
      return (await db.kv.get('y'))?.value;
    });
    expect([value, calls]).toEqual([2, 2]);
  });

  it('withReconnect gir opp etter én ny runde, og sender andre feil videre', async () => {
    await expect(withReconnect(async () => Promise.reject(iosError()))).rejects.toThrow(/in-progress transaction/);
    await expect(withReconnect(async () => Promise.reject(new Error('annen feil')))).rejects.toThrow('annen feil');
  });
});
