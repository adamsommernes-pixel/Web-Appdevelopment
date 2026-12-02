// @vitest-environment jsdom
// Forespørselen fra Claude/ChatGPT huskes til etter innlogging og fjernes fra adressen.
import { afterEach, describe, expect, it } from 'vitest';
import { capturePendingAuthorization, clearPendingAuthorization, pendingAuthorization } from './oauth';

const loc = (search: string, hash = '', pathname = '/app/') => ({ search, hash, pathname });

describe('OAuth-forespørsel fra KI-assistenter', () => {
  afterEach(() => clearPendingAuthorization());

  it('finner authorization_id før #, husker den og tar den ut av adressen', () => {
    history.replaceState(null, '', '/app/?authorization_id=abc12345-XYZ&x=1#/profile');
    expect(capturePendingAuthorization(loc('?authorization_id=abc12345-XYZ&x=1', '#/profile'))).toBe('abc12345-XYZ');
    expect(pendingAuthorization()).toBe('abc12345-XYZ');
    expect(location.pathname + location.search + location.hash).toBe('/app/?x=1#/profile');
  });

  it('finner den også etter # (HashRouter)', () => {
    expect(capturePendingAuthorization(loc('', '#/oauth?authorization_id=hash-id-123'))).toBe('hash-id-123');
    expect(pendingAuthorization()).toBe('hash-id-123');
  });

  it('ignorerer adresser uten eller med en ugyldig id', () => {
    expect(capturePendingAuthorization(loc('?foo=1'))).toBeNull();
    expect(capturePendingAuthorization(loc('?authorization_id=<script>'))).toBeNull();
    expect(pendingAuthorization()).toBeNull();
  });

  it('glemmes når brukeren har svart', () => {
    capturePendingAuthorization(loc('?authorization_id=abc12345'));
    clearPendingAuthorization();
    expect(pendingAuthorization()).toBeNull();
  });
});
