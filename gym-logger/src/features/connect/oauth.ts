// Innlogging fra Claude, ChatGPT og andre KI-assistenter (OAuth via Supabase Auth). Supabase sender brukeren til
// appen med ?authorization_id=… ; den huskes for fanen, så den overlever innloggingen, til brukeren har svart.
// Sign-in from AI assistants: Supabase sends the user here with ?authorization_id=…, kept for the tab until answered.
import { supabaseUrl } from '../../lib/supabase';

const KEY = 'repgrade.oauth';
const ID_RE = /^[A-Za-z0-9_-]{8,200}$/;

/** Adressen brukerne legger inn i Claude eller ChatGPT. The connector URL. */
export const connectorUrl = (): string | null => (supabaseUrl ? `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/mcp` : null);

/** Finner authorization_id i adressen (før eller etter #), husker den og fjerner den fra adressen. */
export function capturePendingAuthorization(loc: Pick<Location, 'search' | 'hash' | 'pathname'> = window.location): string | null {
  const fromSearch = new URLSearchParams(loc.search).get('authorization_id');
  const hashQuery = loc.hash.includes('?') ? loc.hash.slice(loc.hash.indexOf('?')) : '';
  const fromHash = new URLSearchParams(hashQuery).get('authorization_id');
  const id = fromSearch ?? fromHash;
  if (!id || !ID_RE.test(id)) return null;
  try {
    sessionStorage.setItem(KEY, id);
  } catch {
    // Privat modus uten lagring: id-en gjelder bare denne visningen.
    memory = id;
  }
  try {
    const search = new URLSearchParams(loc.search);
    search.delete('authorization_id');
    const q = search.toString();
    history.replaceState(history.state, '', `${loc.pathname}${q ? `?${q}` : ''}${fromHash ? '#/' : loc.hash}`);
  } catch {
    // Ikke viktig: adressen blir bare stående.
  }
  return id;
}

let memory: string | null = null;

export function pendingAuthorization(): string | null {
  try {
    return sessionStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function clearPendingAuthorization(): void {
  memory = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // ignorer
  }
}

let available: Promise<boolean> | null = null;

/**
 * Er koblingen satt opp på serveren? Spør metadataene én gang per økt, så profilseksjonen bare vises når
 * funksjonen er deployet og OAuth-serveren i Supabase er slått på. Is the connector deployed? Asked once per session.
 */
export function connectorAvailable(): Promise<boolean> {
  const url = connectorUrl();
  if (!url) return Promise.resolve(false);
  available ??= fetch(`${url}/.well-known/oauth-protected-resource`)
    .then(async (r) => {
      const servers = r.ok ? (await r.json()).authorization_servers : null;
      if (!Array.isArray(servers) || typeof servers[0] !== 'string') return false;
      // Innloggingen må også være slått på i Supabase, ellers vises en kobling som ikke virker.
      // The OAuth server must be switched on too, or users would see a connection that can't sign in.
      const auth = await fetch(`${servers[0].replace(/\/+$/, '')}/.well-known/oauth-authorization-server`);
      return auth.ok;
    })
    .catch(() => {
      available = null; // prøv igjen neste gang (f.eks. uten nett nå)
      return false;
    });
  return available;
}
