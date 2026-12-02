import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({ supabaseUrl: 'https://proj.supabase.co', supabase: null }));

const AUTH = 'https://proj.supabase.co/auth/v1';
const RESOURCE = 'https://proj.supabase.co/functions/v1/mcp/.well-known/oauth-protected-resource';

/** Falsk nett: adresse → statuskode (og JSON for metadataene). Fake network: URL → status. */
function network(status: Record<string, number>) {
  return vi.fn(async (url: string) => {
    const code = status[url] ?? 404;
    return new Response(url === RESOURCE ? JSON.stringify({ authorization_servers: [AUTH] }) : '{}', { status: code });
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('connectorAvailable', () => {
  it('shows the connector only when the function is deployed and the OAuth server is on', async () => {
    vi.stubGlobal('fetch', network({ [RESOURCE]: 200, [`${AUTH}/.well-known/oauth-authorization-server`]: 200 }));
    const { connectorAvailable } = await import('./oauth');
    expect(await connectorAvailable()).toBe(true);
  });

  it('hides it while the OAuth server is switched off in Supabase', async () => {
    vi.stubGlobal('fetch', network({ [RESOURCE]: 200 }));
    const { connectorAvailable } = await import('./oauth');
    expect(await connectorAvailable()).toBe(false);
  });

  it('hides it while the function is not deployed', async () => {
    vi.stubGlobal('fetch', network({}));
    const { connectorAvailable } = await import('./oauth');
    expect(await connectorAvailable()).toBe(false);
  });
});
