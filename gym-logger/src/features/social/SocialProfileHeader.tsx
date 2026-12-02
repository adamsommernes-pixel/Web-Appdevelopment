import { Avatar } from '../../components/widgets';
import { Icon } from '../../components/Icon';
import type { SocialProfile } from '../../social';
import { VISIBILITY_ICON, visibilityName } from '../../social/visibility';
import { tierAt } from '../../lib/strength';
import { t } from '../../i18n';

/** Navn, @brukernavn, synlighet og nivå. Brukes i Profil. */
export function SocialProfileHeader({ profile }: { profile: SocialProfile }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar name={profile.display_name} color={profile.color} size={52} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[17px] font-semibold">{profile.display_name}</div>
        <div className="truncate text-[15px] text-muted">@{profile.handle}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-faint">
          <span className="inline-flex items-center gap-1">
            <Icon name={VISIBILITY_ICON[profile.visibility]} size={12} />
            {visibilityName(profile.visibility)}
          </span>
          {profile.tier_index !== null && (
            <span>
              · {t('Nivå', 'Level')}: {tierAt(profile.tier_index).name}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
