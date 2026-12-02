import { Chip } from '../../components/ui';
import { SEXES, SEX_LABEL, type Sex } from '../../db/types';
import { t } from '../../i18n';

/** Valgfritt kjønn, brukt til standardene for styrkenivå (og kalorimålet). Optional sex. */
export function SexPicker({
  value,
  onChange,
  label = t('Kjønn (for styrkenivå)', 'Sex (for strength level)'),
  hint = t('Styrkestandardene er ulike for menn og kvinner.', 'Strength standards differ for men and women.'),
  className = 'mt-6',
}: {
  value: Sex | null;
  onChange: (s: Sex | null) => void;
  label?: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={className} role="group" aria-label={label}>
      <h3 className="mb-1 text-sm font-semibold text-muted">{label}</h3>
      <p className="mb-2 text-[13px] text-faint">{hint}</p>
      <div className="flex flex-wrap gap-2">
        {SEXES.map((s) => (
          <Chip key={s} active={value === s} onClick={() => onChange(s)}>
            {SEX_LABEL[s]}
          </Chip>
        ))}
        <Chip active={value === null} onClick={() => onChange(null)}>
          {t('Vil ikke si', 'Prefer not to say')}
        </Chip>
      </div>
    </div>
  );
}
