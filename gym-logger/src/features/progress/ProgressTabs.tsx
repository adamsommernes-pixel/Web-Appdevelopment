import { NavLink, useLocation } from 'react-router-dom';
import { SegmentThumb } from '../../components/ui';
import { useSocialMode } from '../../lib/socialMode';
import { t } from '../../i18n';

/**
 * Sosial konto: Historikk ligger under Fremgang. Fanevelger øverst på begge sidene.
 * Treningskonto: vises ikke (Historikk har egen fane i bunnmenyen som før).
 */
export function ProgressTabs() {
  const social = useSocialMode();
  const { pathname } = useLocation();
  if (!social) return null;
  const tab = ({ isActive }: { isActive: boolean }) =>
    `press relative z-10 flex min-h-9 items-center justify-center rounded-full text-sm font-semibold transition-colors ${isActive ? 'text-ink' : 'text-muted'}`;
  return (
    <nav
      aria-label={t('Fremgang og historikk', 'Progress and history')}
      className="relative mb-3 grid grid-cols-2 gap-1 rounded-full bg-surface p-1"
    >
      <SegmentThumb index={pathname.startsWith('/history') ? 1 : 0} count={2} gap={0.25} memory="progress-history" className="bg-raised" />
      <NavLink to="/progress" replace className={tab}>
        {t('Fremgang', 'Progress')}
      </NavLink>
      <NavLink to="/history" end replace className={tab}>
        {t('Historikk', 'History')}
      </NavLink>
    </nav>
  );
}
