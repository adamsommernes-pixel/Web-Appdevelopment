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

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.auth.oauth.listGrants();
    // Feil (f.eks. uten nett eller før funksjonen er slått på): bare ikke vis lista.
    setGrants(error ? [] : (data ?? []));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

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
          'Spør Claude eller ChatGPT om treningen din, f.eks. «Hvordan har benkpressen min utviklet seg siden sommeren?». Assistenten kan bare lese, ikke endre noe.',
          'Ask Claude or ChatGPT about your training, e.g. "How has my bench press developed since the summer?". The assistant can only read, not change anything.',
        )}
      </p>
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
