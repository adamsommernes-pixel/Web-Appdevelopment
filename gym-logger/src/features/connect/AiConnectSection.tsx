// Profil → Innstillinger → «Claude og ChatGPT»: adressen å legge inn, korte steg, og appene som har tilgang
// (med «Koble fra»). Profile section for connecting AI assistants and seeing which apps have access.
import { useCallback, useEffect, useState } from 'react';
import type { OAuthGrant } from '@supabase/supabase-js';
import { Button } from '../../components/ui';
import { askConfirm } from '../../components/confirm';
import { supabase } from '../../lib/supabase';
import { locale, t } from '../../i18n';
import { connectorUrl } from './oauth';

export function AiConnectSection() {
  const url = connectorUrl();
  const [copied, setCopied] = useState(false);
  const [grants, setGrants] = useState<OAuthGrant[] | null>(null);
  // Om assistenten kan legge til og endre (026_ai_settings.sql). null = ikke lastet. Whether it may make changes.
  const [canWrite, setCanWrite] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.auth.oauth.listGrants();
    // Feil (f.eks. uten nett eller før funksjonen er slått på): bare ikke vis lista.
    setGrants(error ? [] : (data ?? []));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user || !supabase) return;
      const { data: row, error } = await supabase.from('ai_settings').select('can_write').eq('user_id', data.user.id).maybeSingle();
      setCanWrite(error ? null : row?.can_write === true);
    });
  }, []);

  const setWrite = async (on: boolean) => {
    if (!supabase) return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    setCanWrite(on);
    const { error } = await supabase
      .from('ai_settings')
      .upsert({ user_id: data.user.id, can_write: on, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) setCanWrite(!on);
  };

  if (!url) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Kopiering nektet: adressen står synlig og kan markeres.
    }
  };

  const disconnect = async (g: OAuthGrant) => {
    if (!supabase) return;
    const ok = await askConfirm(
      t(`${g.client.name} mister tilgangen til treningen din.`, `${g.client.name} will lose access to your training.`),
      { confirmLabel: t('Koble fra', 'Disconnect') },
    );
    if (!ok) return;
    await supabase.auth.oauth.revokeGrant({ clientId: g.client.id });
    await load();
  };

  return (
    <>
      <p className="text-[15px] text-muted">
        {t(
          'Spør Claude eller ChatGPT om treningen din, f.eks. «Hvordan har benkpressen min utviklet seg?», eller be den lage en rutine.',
          'Ask Claude or ChatGPT about your training, e.g. "How has my bench press developed?", or ask it to build a routine.',
        )}
      </p>
      {canWrite !== null && (
        <div>
          <button
            type="button"
            role="switch"
            aria-checked={canWrite}
            onClick={() => void setWrite(!canWrite)}
            className="flex min-h-12 w-full items-center justify-between gap-3 text-left"
          >
            <span>{t('La assistenten legge til økter og rutiner', 'Let the assistant add workouts and routines')}</span>
            <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${canWrite ? 'bg-accent' : 'bg-line'}`}>
              <span
                className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${canWrite ? 'left-[22px]' : 'left-0.5'}`}
              />
            </span>
          </button>
          <p className="text-[13px] text-faint">
            {t(
              'Av: den kan bare lese. På: den kan også lage og endre rutiner og logge økter når du ber om det. Den kan aldri slette noe.',
              'Off: it can only read. On: it can also create and change routines and log workouts when you ask. It can never delete anything.',
            )}
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {/* Rett til siden der koblingen legges til, så du slipper å lete. Straight to the connectors page. */}
        <a
          href="https://claude.ai/settings/connectors"
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-9 items-center rounded-full bg-raised px-4 text-[15px] font-medium text-ink active:bg-line"
        >
          {t('Åpne Claude', 'Open Claude')}
        </a>
      </div>
      <div>
        <div className="mb-2">{t('Adressen til RepGrade', 'The RepGrade address')}</div>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 rounded-xl bg-raised px-3 py-2.5 font-num text-[13px] break-all select-all">{url}</code>
          <Button size="sm" variant="secondary" onClick={() => void copy()}>
            {copied ? t('Kopiert', 'Copied') : t('Kopier', 'Copy')}
          </Button>
        </div>
      </div>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[15px]">
        <li>
          {t(
            'Claude: Innstillinger → Connectors → «Add custom connector». ChatGPT: Innstillinger → Apps & Connectors, slå på utviklermodus og legg til en ny.',
            'Claude: Settings → Connectors → "Add custom connector". ChatGPT: Settings → Apps & Connectors, turn on developer mode and add a new one.',
          )}
        </li>
        <li>{t('Lim inn adressen og gi den navnet RepGrade.', 'Paste the address and name it RepGrade.')}</li>
        <li>
          {t(
            'Trykk Koble til, logg inn med RepGrade-kontoen din og trykk Tillat.',
            'Tap Connect, log in with your RepGrade account and tap Allow.',
          )}
        </li>
      </ol>
      <p className="text-[13px] text-faint">
        {t(
          'Assistenten ser det som er synket til skyen. Det du sender til den, behandles etter vilkårene til Anthropic eller OpenAI.',
          'The assistant sees what is synced to the cloud. What you send to it is handled under Anthropic’s or OpenAI’s terms.',
        )}
      </p>
      {!!grants?.length && (
        <div>
          <div className="mb-2">{t('Har tilgang', 'Has access')}</div>
          <div className="divide-y divide-line rounded-xl bg-raised">
            {grants.map((g) => (
              <div key={g.client.id} className="flex items-center gap-3 px-3.5 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{g.client.name}</span>
                  <span className="block text-[13px] text-muted">
                    {t('Siden', 'Since')}{' '}
                    {new Date(g.granted_at).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </span>
                <Button size="sm" variant="danger" onClick={() => void disconnect(g)}>
                  {t('Koble fra', 'Disconnect')}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
