import type { SupabaseClient, User } from '@supabase/supabase-js';
import { AuthError, MIN_PASSWORD, validateSignUp, type AuthBackend, type AuthUser, EmailTakenError, NotConfirmedError } from './types';
import { userDbName } from '../db/dexie';
import Dexie from 'dexie';
import { t } from '../i18n';

/**
 * Hva skjedde da lenken i bekreftelses-e-posten ble åpnet? Supabase sender brukeren tilbake til
 * ?confirmed=1, med enten nøkler (#access_token=…, ?code=…) eller en feil (#error=…&error_code=otp_expired)
 * etter. Uten dette viste appen «bekreftet» også når lenken var utløpt eller allerede brukt.
 */
export function confirmLanding(href: string): 'ok' | 'failed' | null {
  const u = new URL(href);
  const hash = new URLSearchParams(u.hash.replace(/^#\/?/, ''));
  const failed = !!(u.searchParams.get('error') || u.searchParams.get('error_code') || hash.get('error') || hash.get('error_code'));
  if (failed) return 'failed';
  return u.searchParams.get('confirmed') === '1' ? 'ok' : null;
}

/** token_hash og type fra lenken i e-posten (malen i supabase/email/confirm-signup.html). */
export function emailLinkParams(
  href: string,
): { token_hash: string; type: 'email' | 'signup' | 'recovery' | 'email_change' | 'invite' | 'magiclink' } | null {
  const u = new URL(href);
  const token_hash = u.searchParams.get('token_hash');
  const type = u.searchParams.get('type') ?? 'email';
  if (!token_hash || !['email', 'signup', 'recovery', 'email_change', 'invite', 'magiclink'].includes(type)) return null;
  return { token_hash, type: type as 'email' };
}

/** Appens adresse uten #-del, med ?confirmed=1 (Supabase legger egne verdier etter #). */
export function confirmRedirect(href = typeof location === 'undefined' ? '' : location.href): string {
  const u = new URL(href || 'http://localhost/');
  u.hash = '';
  u.search = '?confirmed=1';
  return u.toString();
}

const toUser = (u: User): AuthUser => ({
  id: u.id,
  email: u.email ?? '',
  name: (u.user_metadata?.name as string | undefined) ?? '',
  kind: 'cloud',
  created_at: u.created_at,
});

function message(e: { message: string; code?: string } | null): string {
  if (!e) return t('Noe gikk galt.', 'Something went wrong.');
  const m = e.message.toLowerCase();
  if (m.includes('invalid login')) return t('Feil e-post eller passord.', 'Wrong email or password.');
  if (m.includes('already registered'))
    return t(
      'Det finnes allerede en konto med denne e-posten. Logg inn i stedet.',
      'There is already an account with this email. Log in instead.',
    );
  if (m.includes('email not confirmed'))
    return t('Bekreft e-posten din først. Sjekk innboksen.', 'Confirm your email first. Check your inbox.');
  if (m.includes('error sending') || m.includes('sending confirmation') || m.includes('smtp'))
    return t('Vi fikk ikke sendt e-posten akkurat nå. Prøv igjen om litt.', "We couldn't send the email right now. Try again in a moment.");
  if (m.includes('rate limit') || m.includes('security purposes'))
    return t('Vent litt før du ber om en ny e-post.', 'Please wait a little before asking for another email.');
  if (m.includes('fetch') || m.includes('network'))
    return t(
      'Fikk ikke kontakt med serveren. Sjekk nettet og prøv igjen.',
      "Couldn't reach the server. Check your connection and try again.",
    );
  return e.message;
}

/**
 * Supabase sier ikke rett ut at e-posten er i bruk (så ingen kan sjekke hvem som har konto): med
 * e-postbekreftelse på svarer den som om alt gikk bra, men brukeren har ingen innloggingsmåter
 * (identities er tom), og ingen e-post sendes.
 */
export const isExistingUser = (user: { identities?: unknown[] | null } | null | undefined) =>
  !!user && Array.isArray(user.identities) && user.identities.length === 0;

const TAKEN = () => t('Det finnes allerede en konto med denne e-posten.', 'There is already an account with this email.');

/** Kontoer i Supabase. Brukes når appen er bygget med Supabase-nøkler. */
export function createCloudBackend(sb: SupabaseClient): AuthBackend {
  return {
    kind: 'cloud',

    async current() {
      const { data } = await sb.auth.getSession();
      return data.session ? toUser(data.session.user) : null;
    },

    async signUp(name, email, password) {
      validateSignUp(name, email, password);
      const { data, error } = await sb.auth.signUp({
        email: email.trim(),
        password,
        // Lenken i bekreftelses-e-posten fører tilbake til innloggingen med en «bekreftet»-melding.
        options: { data: { name: name.trim() }, emailRedirectTo: confirmRedirect() },
      });
      if (error)
        throw error.message.toLowerCase().includes('already registered') ? new EmailTakenError(TAKEN()) : new AuthError(message(error));
      if (isExistingUser(data.user)) throw new EmailTakenError(TAKEN());
      if (!data.session || !data.user) return { needsConfirmation: true };
      return toUser(data.user);
    },

    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error?.message.toLowerCase().includes('email not confirmed')) throw new NotConfirmedError(message(error));
      if (error || !data.user) throw new AuthError(message(error));
      return toUser(data.user);
    },

    async completeEmailLink(href) {
      const link = emailLinkParams(href);
      if (!link) return null;
      const { data, error } = await sb.auth.verifyOtp(link);
      return error || !data.session ? 'failed' : 'ok';
    },

    async resendConfirmation(email) {
      const { error } = await sb.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: confirmRedirect() } });
      if (error) throw new AuthError(message(error));
    },

    async signOut() {
      await sb.auth.signOut();
    },

    async changePassword(oldPassword, newPassword) {
      const { data } = await sb.auth.getUser();
      if (!data.user?.email) throw new AuthError(t('Du er ikke logget inn.', "You're not logged in."));
      const check = await sb.auth.signInWithPassword({ email: data.user.email, password: oldPassword });
      if (check.error) throw new AuthError(t('Nåværende passord er feil.', 'Your current password is wrong.'));
      if (newPassword.length < MIN_PASSWORD)
        throw new AuthError(
          t(`Nytt passord må ha minst ${MIN_PASSWORD} tegn.`, `The new password must be at least ${MIN_PASSWORD} characters.`),
        );
      const { error } = await sb.auth.updateUser({ password: newPassword });
      if (error) throw new AuthError(message(error));
    },

    async deleteAccount(password) {
      const { data } = await sb.auth.getUser();
      if (!data.user?.email) throw new AuthError(t('Du er ikke logget inn.', "You're not logged in."));
      const check = await sb.auth.signInWithPassword({ email: data.user.email, password });
      if (check.error) throw new AuthError(t('Passordet er feil.', 'The password is wrong.'));
      // Forsidebildene ligger i Storage, som delete_user() ikke når: slett dem først (024_workout_photos.sql).
      // Cover photos live in Storage, which delete_user() can't reach, so remove them first.
      await deleteOwnPhotos(sb, data.user.id);
      // Databasefunksjonen delete_user() sletter kontoen og alle rader (se 002_profiles.sql).
      const { error } = await sb.rpc('delete_user');
      if (error) throw new AuthError(message(error));
      await sb.auth.signOut();
      await Dexie.delete(userDbName(data.user.id));
    },

    async resetPassword(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + window.location.pathname,
      });
      if (error) throw new AuthError(message(error));
    },

    subscribe(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb());
      return () => data.subscription.unsubscribe();
    },
  };
}

/**
 * Sletter alle brukerens forsidebilder i bøtta «workout-photos» (mappen «<bruker-id>/»). Feiler stille: finnes
 * ikke bøtta ennå, er det heller ingen bilder. Deletes all of the user's cover photos; silent if the bucket is missing.
 */
export async function deleteOwnPhotos(sb: Pick<SupabaseClient, 'storage'>, userId: string): Promise<void> {
  try {
    const bucket = sb.storage.from('workout-photos');
    for (;;) {
      const { data, error } = await bucket.list(userId, { limit: 100 });
      if (error || !data?.length) return;
      const { error: removeError } = await bucket.remove(data.map((f) => `${userId}/${f.name}`));
      if (removeError || data.length < 100) return;
    }
  } catch {
    // Ingen bilder å slette, eller ikke nett: kontoen slettes uansett.
  }
}
