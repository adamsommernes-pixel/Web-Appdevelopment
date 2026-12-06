import { ColorPicker } from '../../components/ColorPicker';
import { DEFAULT_ACCENT, applyAccent } from '../../lib/theme';
import { Logo } from '../../components/Logo';
import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router-dom';
import { getProfile, saveProfile } from '../../db/repo';
import { ImportButton, ImportHelp } from '../import/ImportButton';
import { disableRestPush, enableRestPush, lastPushError, pushStatus, pushStatusText, sendTestAlarm } from '../../lib/push';
import { backupFileName, downloadBlob, downloadJSON, exportBackup, exportCSV, lastBackupAt, markBackedUp } from '../../db/backup';
import { requestPersist, useStorageStatus } from '../../lib/storage';
import { syncNow, useSyncStatus } from '../../db/sync';
import { GOAL_LABEL } from '../../db/types';
import { useAuth, useUser } from '../../auth/AuthProvider';
import { AuthError } from '../../auth/types';
import { setSetting, useSetting } from '../../lib/settings';
import { dateShort, duration, num } from '../../lib/format';
import { Button, Chip, NumberStepper, Page, SectionTitle, SegmentThumb, Sheet, inputClass } from '../../components/ui';
import { Avatar, PasswordField } from '../../components/widgets';
import { Icon, type IconName } from '../../components/Icon';
import { askConfirm } from '../../components/confirm';
import { InstallHint } from './InstallHint';
import { TrainingCard } from './TrainingCard';
import { AccountTypeCard } from '../social/AccountTypeCard';
import { SocialProfileSection } from '../social/SocialProfileSection';
import { AiConnectSection } from '../connect/AiConnectSection';
import { connectorAvailable } from '../connect/oauth';
import { LanguageToggle } from '../../components/LanguageToggle';
import { locale, t, useLang } from '../../i18n';
import { resolvedTheme, setAppearance, useAppearance } from '../../lib/appearance';
import { SWATCHES, shownSwatch } from '../../lib/theme';
import { shareApp } from '../../lib/shareApp';
import { disableCoach, enableCoach } from '../coach/actions';

const ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

export function ProfilePage() {
  const user = useUser();
  const navigate = useNavigate();
  const profile = useLiveQuery(() => getProfile(user.id), [user.id]);

  const since = new Date(profile?.created_at ?? user.created_at).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });

  return (
    <Page title={t('Profil', 'Profile')}>
      {/* Bare navn og en linje om deg. Just your name and one line. */}
      <section className="bubble px-4 py-3.5">
        {/* Initialene i brukerens farge ved siden av navnet. Your initials in your colour next to your name. */}
        <div className="flex items-center gap-3">
          <Avatar name={profile?.name || user.name} color={profile?.color || DEFAULT_ACCENT} size={52} />
          <h2 className="min-w-0 truncate text-2xl font-bold">{profile?.name || user.name}</h2>
        </div>
        <p className="mt-1 text-sm text-muted">
          {profile ? GOAL_LABEL[profile.goal] : ''} · {profile?.weekly_target ?? 3} {t('økter i uka', 'workouts a week')} ·{' '}
          {t('Medlem siden', 'Member since')} {since}
        </p>
        <button type="button" className="mt-2 text-sm font-medium text-accent" onClick={() => navigate('/profile/edit')}>
          {t('Rediger profil', 'Edit profile')}
        </button>
      </section>

      <SectionTitle>{t('Treningen din', 'Your training')}</SectionTitle>
      <TrainingCard />

      <SectionTitle>RepGrade Coach</SectionTitle>
      <CoachSection />

      <SectionTitle>{t('Kalorier', 'Calories')}</SectionTitle>
      <CaloriesSection />

      <div className="mt-4 empty:hidden">
        <InstallHint />
      </div>

      <SectionTitle>{t('Kontotype', 'Account type')}</SectionTitle>
      <AccountTypeCard />
      <SocialProfileSection />

      <SectionTitle>{t('Innstillinger', 'Settings')}</SectionTitle>
      <SettingsSection />

      <SectionTitle>{t('Konto', 'Account')}</SectionTitle>
      <AccountSection />

      <div className="mt-10 flex flex-col items-center gap-1.5 text-center text-[13px] text-faint">
        <Logo size={22} className="text-sm text-muted" />
        <span>
          {t('Versjon', 'Version')} {__APP_VERSION__} ({t('bygg', 'build')} {__APP_BUILD__}) ·{' '}
          {new Date(__APP_BUILT_AT__).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}
        </span>
        <Link to="/privacy" className="underline">
          {t('Personvern', 'Privacy')}
        </Link>
        <Link to="/terms" className="underline">
          {t('Vilkår', 'Terms')}
        </Link>
      </div>
    </Page>
  );
}

function Row({
  icon,
  title,
  sub,
  onClick,
  danger,
}: {
  icon: IconName;
  title: string;
  sub?: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-line"
      data-icon={icon}
    >
      <span className="flex-1">
        <span className={`block ${danger ? 'text-danger' : ''}`}>{title}</span>
        {sub && <span className="block text-sm text-muted">{sub}</span>}
      </span>
      <Icon name="chevron" size={18} className="text-faint" />
    </button>
  );
}

function AccountSection() {
  const { user, signOut, changePassword, deleteAccount } = useAuth();
  const sync = useSyncStatus();
  const [sheet, setSheet] = useState<'password' | 'delete' | null>(null);
  if (!user) return null;

  return (
    <>
      <div className="bubble divide-y divide-line">
        <div className="flex items-center gap-3 px-4 py-3">
          <Icon name="mail" size={20} className="text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{user.email}</span>
            <span className="block text-sm text-muted">
              {user.kind === 'cloud'
                ? t('Lagret trygt på nett og synket mellom enhetene dine', 'Stored safely online and synced across your devices')
                : t('Lagret på denne enheten', 'Stored on this device')}
            </span>
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${user.kind === 'cloud' ? 'bg-accent-soft text-accent-strong' : 'bg-raised text-muted'}`}
          >
            {user.kind === 'cloud' ? t('På nett', 'Online') : t('Lokal', 'Local')}
          </span>
        </div>
        {user.kind === 'cloud' && (
          <Row
            icon="cloud"
            title={t('Synk nå', 'Sync now')}
            sub={
              sync.state === 'syncing'
                ? t('Synker …', 'Syncing …')
                : sync.state === 'error'
                  ? `${t('Feil', 'Error')}: ${sync.error}`
                  : sync.state === 'offline'
                    ? t('Uten nett', 'Offline')
                    : sync.lastSync
                      ? `${t('Synket', 'Synced')} ${new Date(sync.lastSync).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}`
                      : t('Klar', 'Ready')
            }
            onClick={() => void syncNow()}
          />
        )}
        <Row icon="lock" title={t('Bytt passord', 'Change password')} onClick={() => setSheet('password')} />
        <Row
          icon="logout"
          title={t('Logg ut', 'Log out')}
          onClick={async () => {
            if (
              await askConfirm(
                user.kind === 'local'
                  ? t(
                      'Dataene blir liggende trygt på enheten til du logger inn igjen.',
                      'Your data stays safely on this device until you log in again.',
                    )
                  : t('Du kan logge inn igjen når som helst.', 'You can log in again at any time.'),
                { confirmLabel: t('Logg ut', 'Log out'), danger: false },
              )
            ) {
              await signOut();
            }
          }}
        />
        <Row icon="trash" title={t('Slett konto', 'Delete account')} danger onClick={() => setSheet('delete')} />
      </div>

      <PasswordSheet open={sheet === 'password'} onClose={() => setSheet(null)} onSubmit={changePassword} />
      <DeleteSheet open={sheet === 'delete'} onClose={() => setSheet(null)} onSubmit={deleteAccount} />
    </>
  );
}

function PasswordSheet({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (o: string, n: string) => Promise<void>;
}) {
  const [oldPw, setOld] = useState('');
  const [newPw, setNew] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setOld('');
    setNew('');
    setMsg(null);
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title={t('Bytt passord', 'Change password')}>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await onSubmit(oldPw, newPw);
            setMsg({ ok: true, text: t('Passordet er byttet.', 'Password changed.') });
            setOld('');
            setNew('');
          } catch (err) {
            setMsg({ ok: false, text: err instanceof AuthError ? err.message : t('Noe gikk galt.', 'Something went wrong.') });
          } finally {
            setBusy(false);
          }
        }}
      >
        <PasswordField
          id="pw-old"
          label={t('Nåværende passord', 'Current password')}
          value={oldPw}
          onChange={setOld}
          autoComplete="current-password"
        />
        <PasswordField
          id="pw-new"
          label={t('Nytt passord', 'New password')}
          value={newPw}
          onChange={setNew}
          autoComplete="new-password"
          showStrength
        />
        {msg && (
          <p
            role={msg.ok ? 'status' : 'alert'}
            className={`rounded-xl px-3 py-2.5 text-sm ${msg.ok ? 'bg-accent-soft/40 text-accent-strong' : 'bg-danger/10 text-danger'}`}
          >
            {msg.text}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !oldPw || !newPw}
          className="min-h-12 rounded-xl bg-accent font-semibold text-on-accent disabled:opacity-40"
        >
          {busy ? t('Bytter …', 'Changing …') : t('Bytt passord', 'Change password')}
        </button>
      </form>
    </Sheet>
  );
}

function DeleteSheet({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: (pw: string) => Promise<void> }) {
  const [word, setWord] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={t('Slett konto', 'Delete account')}>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            await onSubmit(pw);
          } catch (x) {
            setErr(x instanceof AuthError ? x.message : t('Noe gikk galt.', 'Something went wrong.'));
            setBusy(false);
          }
        }}
      >
        <p className="rounded-xl bg-danger/10 p-3 text-sm text-danger">
          {t(
            'Kontoen og alle økter, rutiner og rekorder slettes for godt. Ta gjerne en backup først under Data.',
            'Your account and all workouts, routines and records are deleted for good. Consider taking a backup under Data first.',
          )}
        </p>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">{t('Skriv SLETT for å bekrefte', 'Type DELETE to confirm')}</span>
          <input
            id="delete-word"
            className={inputClass}
            value={word}
            onChange={(e) => setWord(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
          />
        </label>
        <PasswordField id="delete-pw" label={t('Passord', 'Password')} value={pw} onChange={setPw} autoComplete="current-password" />
        {err && (
          <p role="alert" className="text-sm text-danger">
            {err}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || word.trim().toUpperCase() !== t('SLETT', 'DELETE') || !pw}
          className="min-h-12 rounded-xl bg-danger font-semibold text-white disabled:opacity-40"
        >
          {busy ? t('Sletter …', 'Deleting …') : t('Slett konto for godt', 'Delete account for good')}
        </button>
      </form>
    </Sheet>
  );
}

/** Slå RepGrade Coach av og på. Turn RepGrade Coach on and off. */
function CoachSection() {
  const coach = useSetting('coach');
  const navigate = useNavigate();
  return (
    <div data-coach-setting className="bubble px-3.5 pb-1">
      <Toggle
        label={t('Bruk RepGrade Coach', 'Use RepGrade Coach')}
        checked={!!coach}
        onChange={(v) => void (v ? enableCoach() : disableCoach())}
      />
      <p className="pb-2 text-sm text-pencil">
        {t('Lager hver økt for deg og øker vekten når du er klar.', 'Builds each workout for you and adds weight when you are ready.')}
      </p>
      {coach && (
        <button type="button" className="pb-2 text-sm font-medium text-accent" onClick={() => navigate('/coach')}>
          {t('Se planen og endre rekkefølgen', 'See the plan and change the order')}
        </button>
      )}
    </div>
  );
}

/** Kaloridagboka av og på (lokal innstilling). Turn the calorie diary on and off. */
function CaloriesSection() {
  const on = useSetting('calories');
  const navigate = useNavigate();
  return (
    <div data-calories-setting className="bubble px-3.5 pb-1">
      <Toggle label={t('Bruk kaloridagbok', 'Use calorie diary')} checked={on === true} onChange={(v) => void setSetting('calories', v)} />
      <p className="pb-2 text-sm text-pencil">{t('Logg mat og følg et dagsmål.', 'Log food and follow a daily goal.')}</p>
      {on === true && (
        <button type="button" className="pb-2 text-sm font-medium text-accent" onClick={() => navigate('/food')}>
          {t('Åpne kaloridagboka', 'Open calorie diary')}
        </button>
      )}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-3"
    >
      <span>{label}</span>
      <span className={`relative h-7 w-12 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-line'}`}>
        <span className={`absolute top-0.5 size-6 rounded-full shadow transition-all bg-white ${checked ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

/** Varsel fra serveren når pausen er over, så det piper og vibrerer også med låst skjerm. */
function RestPushSetting() {
  const user = useUser();
  const on = useSetting('restPush');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const status = pushStatus();
  if (status === 'unconfigured') return null;
  const toggle = async (v: boolean) => {
    setMsg(null);
    setBusy(true);
    try {
      if (v) await enableRestPush();
      else await disableRestPush();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      {user.kind === 'cloud' ? (
        <Toggle
          label={t('Varsel når pausen er over (også med låst skjerm)', 'Notify when rest is over (even when locked)')}
          checked={on && !busy}
          onChange={(v) => void toggle(v)}
        />
      ) : (
        <div className="min-h-12 py-2">
          <div>{t('Varsel når pausen er over (også med låst skjerm)', 'Notify when rest is over (even when locked)')}</div>
          <div className="text-[13px] text-muted">{t('Krever konto på nett.', 'Requires an online account.')}</div>
        </div>
      )}
      {on && user.kind === 'cloud' && (
        <button
          type="button"
          className="mb-1 text-sm font-semibold text-accent"
          onClick={async () => {
            setMsg(
              t(
                'Sender … lås telefonen nå, varselet kommer om ca. 15 sekunder.',
                'Sending … lock your phone now, the notification arrives in about 15 seconds.',
              ),
            );
            const err = await sendTestAlarm();
            if (err) setMsg(t(`Feil fra serveren: ${err}`, `Server error: ${err}`));
          }}
        >
          {t('Send testvarsel', 'Send test notification')}
        </button>
      )}
      <p className="text-[13px] text-muted">
        {msg ??
          (lastPushError() ? t(`Siste feil: ${lastPushError()}`, `Last error: ${lastPushError()}`) : null) ??
          (status === 'ready'
            ? t(
                'Telefonen spiller av lyd og vibrerer etter innstillingene for varsler.',
                'Your phone plays sound and vibrates according to its notification settings.',
              )
            : pushStatusText(status))}
      </p>
    </div>
  );
}

/** Innstillingsgruppe som foldes ut: ikon, tittel og et kort sammendrag av hva som er valgt. */
function Group({
  icon,
  title,
  summary,
  children,
  open,
  onToggle,
}: {
  icon: IconName;
  title: string;
  summary?: string;
  children: ReactNode;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-line"
        data-icon={icon}
      >
        <span className="min-w-0 flex-1">
          <span className="block">{title}</span>
          {summary && <span className="block truncate text-[13px] text-faint">{summary}</span>}
        </span>
        <Icon name="down" size={18} className={`shrink-0 text-faint transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="flex animate-fade flex-col gap-4 px-3.5 pt-1 pb-4">{children}</div>}
    </div>
  );
}

function SettingsSection() {
  const unit = useSetting('unit');
  const defaultRest = useSetting('defaultRest');
  const barWeight = useSetting('barWeight');
  const plates = useSetting('plates');
  const sound = useSetting('sound');
  const haptics = useSetting('haptics');
  const keepAwake = useSetting('keepAwake');
  const restPush = useSetting('restPush');
  const lang = useLang();
  const appearance = useAppearance();
  const appearanceTheme = resolvedTheme(appearance);
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (k: string) => setOpen((o) => (o === k ? null : k));
  const user = useUser();
  const profile = useLiveQuery(() => getProfile(user.id), [user.id]);
  const saved = SWATCHES.find((sw) => sw.hex === profile?.color);
  const colour = saved ? shownSwatch(saved, appearanceTheme === 'light') : undefined;
  const on = (v: boolean) => (v ? t('på', 'on') : t('av', 'off'));
  // Claude/ChatGPT-koblingen vises først når den er satt opp på serveren (se docs/AI_CONNECTOR.md).
  const [aiReady, setAiReady] = useState(false);
  useEffect(() => {
    if (user.kind !== 'cloud') return;
    let live = true;
    void connectorAvailable().then((ok) => live && setAiReady(ok));
    return () => {
      live = false;
    };
  }, [user.kind]);
  return (
    <div className="bubble divide-y divide-line">
      <Group
        icon="sparkle"
        title={t('Design', 'Design')}
        summary={`${lang === 'nb' ? 'Norsk' : 'English'} · ${
          appearance === 'light' ? t('Lys', 'Light') : appearance === 'dark' ? t('Mørk', 'Dark') : t('System', 'System')
        }${colour ? ` · ${t(colour.nb, colour.en)}` : ''}`}
        open={open === 'design'}
        onToggle={() => toggle('design')}
      >
        <div className="flex items-center justify-between gap-3">
          <span>Språk / Language</span>
          <LanguageToggle size="md" />
        </div>
        {/* Utseende: følg telefonen, alltid lys eller alltid mørk. Appearance: system, light or dark. */}
        <div className="flex flex-col gap-2">
          <span>{t('Utseende', 'Appearance')}</span>
          <div
            className="relative grid grid-cols-3 gap-1 rounded-xl bg-raised p-1"
            role="radiogroup"
            aria-label={t('Utseende', 'Appearance')}
          >
            <SegmentThumb index={['system', 'light', 'dark'].indexOf(appearance)} count={3} gap={0.25} />
            {(
              [
                ['system', t('System', 'System')],
                ['light', t('Lys', 'Light')],
                ['dark', t('Mørk', 'Dark')],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={appearance === value}
                onClick={() => setAppearance(value)}
                className={`press relative z-10 min-h-10 rounded-lg text-[15px] font-semibold transition-colors ${appearance === value ? 'text-ink' : 'text-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <AccentSetting />
      </Group>

      <Group
        icon="dumbbell"
        title={t('Trening', 'Training')}
        summary={`${unit} · ${t('hvile', 'rest')} ${defaultRest ? duration(defaultRest * 1000) : t('av', 'off')} · ${t('stang', 'bar')} ${num(barWeight)} kg`}
        open={open === 'training'}
        onToggle={() => toggle('training')}
      >
        <div className="flex items-center justify-between gap-3">
          <span>{t('Vektenhet', 'Weight unit')}</span>
          <div className="flex gap-2">
            <Chip active={unit === 'kg'} onClick={() => void setSetting('unit', 'kg')}>
              kg
            </Chip>
            <Chip active={unit === 'lbs'} onClick={() => void setSetting('unit', 'lbs')}>
              lbs
            </Chip>
          </div>
        </div>
        <div>
          <div className="mb-2">{t('Standard hviletid', 'Default rest time')}</div>
          <NumberStepper
            label={t('Standard hviletid', 'Default rest time')}
            value={defaultRest}
            step={15}
            min={0}
            max={600}
            format={(v) => (v ? duration(v * 1000) : t('Av', 'Off'))}
            onChange={(v) => void setSetting('defaultRest', v)}
          />
        </div>
        <div>
          <div className="mb-2">{t('Stangvekt (platekalkulator)', 'Bar weight (plate calculator)')}</div>
          <NumberStepper
            label={t('Stangvekt', 'Bar weight')}
            value={barWeight}
            step={2.5}
            min={0}
            max={30}
            format={(v) => `${num(v)} kg`}
            onChange={(v) => void setSetting('barWeight', v)}
          />
        </div>
        <div>
          <div className="mb-2">{t('Skiver på gymmen (kg)', 'Plates at your gym (kg)')}</div>
          <div className="flex flex-wrap gap-2">
            {ALL_PLATES.map((p) => (
              <Chip
                key={p}
                active={plates.includes(p)}
                onClick={() =>
                  void setSetting('plates', plates.includes(p) ? plates.filter((x) => x !== p) : [...plates, p].sort((a, b) => b - a))
                }
              >
                {num(p, 2)}
              </Chip>
            ))}
          </div>
        </div>
      </Group>

      <Group
        icon="timer"
        title={t('Lyd og varsler', 'Sound and notifications')}
        summary={`${t('Lyd', 'Sound')} ${on(sound)} · ${t('varsel', 'notification')} ${on(restPush)} · ${t('skjerm på', 'screen on')} ${on(keepAwake)}`}
        open={open === 'alerts'}
        onToggle={() => toggle('alerts')}
      >
        <Toggle
          label={t('Lyd når hvilen er over', 'Sound when rest is over')}
          checked={sound}
          onChange={(v) => void setSetting('sound', v)}
        />
        <RestPushSetting />
        <Toggle label={t('Vibrasjon (Android)', 'Vibration (Android)')} checked={haptics} onChange={(v) => void setSetting('haptics', v)} />
        <Toggle
          label={t('Hold skjermen på under økt', 'Keep screen on during workouts')}
          checked={keepAwake}
          onChange={(v) => void setSetting('keepAwake', v)}
        />
      </Group>

      {user.kind === 'cloud' && aiReady && (
        <Group
          icon="sparkle"
          title={t('Claude og ChatGPT', 'Claude and ChatGPT')}
          summary={t('Spør en KI-assistent om treningen din', 'Ask an AI assistant about your training')}
          open={open === 'ai'}
          onToggle={() => toggle('ai')}
        >
          <AiConnectSection />
        </Group>
      )}

      <Group
        icon="download"
        title={t('Data og backup', 'Data and backup')}
        summary={t('Backup, regneark og import fra andre apper', 'Backup, spreadsheet and import from other apps')}
        open={open === 'data'}
        onToggle={() => toggle('data')}
      >
        <DataSection />
      </Group>

      <button
        type="button"
        onClick={() => void shareApp()}
        className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-line"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{t('Del RepGrade', 'Share RepGrade')}</span>
          <span className="block truncate text-[13px] text-faint">
            {t('Send appen til en venn. Gratis, uten reklame.', 'Send the app to a friend. Free, no ads.')}
          </span>
        </span>
        <Icon name="chevron" size={18} className="shrink-0 text-faint" />
      </button>
    </div>
  );
}

function DataSection() {
  const cloud = useUser().kind === 'cloud';
  const [msg, setMsg] = useState<string | null>(null);
  const [storage, refreshStorage] = useStorageStatus();
  const last = useLiveQuery(() => lastBackupAt(), [], null);

  const exportJSON = async () => {
    downloadJSON(await exportBackup(), backupFileName('json'));
    await markBackedUp();
    setMsg(
      t(
        'Backup lastet ned. Ta vare på filen, f.eks. i iCloud eller Google Drive.',
        'Backup downloaded. Keep the file somewhere safe, e.g. iCloud or Google Drive.',
      ),
    );
  };
  const exportSheet = async () => {
    downloadBlob(new Blob([await exportCSV()], { type: 'text/csv;charset=utf-8' }), backupFileName('csv'));
    setMsg(t('CSV lastet ned. Åpnes i Excel, Numbers eller Google Sheets.', 'CSV downloaded. Opens in Excel, Numbers or Google Sheets.'));
  };

  return (
    <div className="flex flex-col gap-2.5">
      <p className="flex items-start gap-2 text-[13px] text-muted" role="status">
        <Icon
          name={cloud || storage?.persisted ? 'check' : 'info'}
          size={14}
          className={`mt-0.5 shrink-0 ${cloud || storage?.persisted ? 'text-accent' : 'text-warn'}`}
        />
        <span>
          {cloud
            ? t('Synkes til kontoen din.', 'Synced to your account.')
            : storage?.persisted
              ? t('Lagringen er beskyttet på denne enheten.', 'Storage is protected on this device.')
              : t(
                  'Nettleseren kan slette data. Installer appen og ta jevnlig backup.',
                  'The browser may clear data. Install the app and back up regularly.',
                )}{' '}
          {last ? t(`Siste backup: ${dateShort(last)}.`, `Last backup: ${dateShort(last)}.`) : ''}
          {!cloud && storage && !storage.persisted && storage.supported && (
            <button
              type="button"
              className="ml-1 font-semibold text-accent"
              onClick={async () => {
                await requestPersist();
                await refreshStorage();
              }}
            >
              {t('Beskytt', 'Protect')}
            </button>
          )}
        </span>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          icon="download"
          className="min-h-10 px-2 text-sm"
          onClick={() => void exportJSON()}
          aria-label={t('Last ned backup (JSON)', 'Download backup (JSON)')}
        >
          {t('Backup', 'Backup')}
        </Button>
        <Button
          variant="secondary"
          icon="download"
          className="min-h-10 px-2 text-sm"
          onClick={() => void exportSheet()}
          aria-label={t('Eksporter sets til regneark (CSV)', 'Export sets to spreadsheet (CSV)')}
        >
          {t('Regneark', 'Spreadsheet')}
        </Button>
      </div>
      <ImportButton compact label={t('Gjenopprett eller importer', 'Restore or import')} />
      <p className="text-[13px] text-faint">
        {t(
          'Godtar backup fra RepGrade og eksport fra Lyfto, Hevy og Strong.',
          'Accepts RepGrade backups and exports from Lyfto, Hevy and Strong.',
        )}
      </p>
      <ImportHelp />
      {msg && (
        <p className="text-sm text-accent-strong" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}

/** Appfarge: endres med en gang og lagres i profilen (synkes mellom enheter). */
function AccentSetting() {
  const user = useUser();
  const profile = useLiveQuery(() => getProfile(user.id), [user.id]);
  if (!profile) return null;
  return (
    <div>
      <div>{t('Appfarge', 'App colour')}</div>
      <p className="mb-2 text-sm text-muted">
        {t('Brukes på knapper, valg, nøkkeltall og rekorder.', 'Used for buttons, selections, key numbers and records.')}
      </p>
      <ColorPicker
        value={profile.color}
        label={t('Appfarge', 'App colour')}
        onChange={(c) => {
          applyAccent(c);
          void saveProfile(user.id, { color: c });
        }}
      />
    </div>
  );
}
