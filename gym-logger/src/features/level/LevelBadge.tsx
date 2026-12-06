import { Link } from 'react-router-dom';
import { TierEmblem } from '../../components/TierBadge';
import { tierAt, TIER_COUNT, type StrengthProfile } from '../../lib/strength';
import { num } from '../../lib/format';
import { t } from '../../i18n';

/**
 * Styrkenivået som egen blokk øverst på Hjem: merket, nivået stort, poeng og hvor langt det er til neste.
 * Trykk for hele stigen. The strength level as its own block on Home.
 */
export function LevelBadge({ strength }: { strength: StrengthProfile }) {
  const { tier, score, progress } = strength;
  const top = tier.index === TIER_COUNT - 1;
  const next = top ? null : tierAt(tier.index + 1);
  return (
    <Link
      to="/level"
      aria-label={t(
        `Styrkenivå: ${tier.name}, ${Math.floor(score)} poeng. Se nivåene`,
        `Strength level: ${tier.name}, ${Math.floor(score)} points. See the levels`,
      )}
      className="home-block flex items-center gap-4 active:bg-raised"
      data-level-block
    >
      <TierEmblem index={tier.index} size={56} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-muted">{t('Styrkenivå', 'Strength level')}</span>
        <span className="block text-2xl leading-tight font-bold">{tier.name}</span>
        <span className="mt-2.5 block h-1.5 overflow-hidden rounded-full bg-raised">
          <span
            className="bar-grow block h-full rounded-full bg-accent transition-[width] duration-700 ease-out"
            style={{ width: `${(top ? 1 : progress) * 100}%` }}
          />
        </span>
        <span className="tabular mt-1.5 block text-[13px] text-muted">
          {num(score, 1)} {t('poeng', 'points')}
          {next ? ` · ${num(Math.max(0, next.min - score), 1)} ${t('til', 'to')} ${next.name}` : ''}
        </span>
      </span>
    </Link>
  );
}
