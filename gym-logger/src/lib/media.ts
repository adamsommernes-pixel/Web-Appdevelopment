// Store filer (reklamefilmen) ligger som vedlegg i en GitHub-release, ikke i repoet eller i appen.
// Large media (the ad video) is served from a GitHub release, not from the repo or the app bundle.
// Ny film: last opp til en ny release (f.eks. media-2) og bytt MEDIA_RELEASE. Se README, «Reklamefilmen».

export const MEDIA_RELEASE = 'media-1';
export const MEDIA_BASE = `https://github.com/adamsommernes-pixel/Web-Appdevelopment/releases/download/${MEDIA_RELEASE}/`;

/**
 * Adressen til en film. «ad/socials.mp4» (som i whats-new.json) blir release-vedlegget socials.mp4.
 * Fulle adresser brukes som de er. Med VITE_MEDIA_BASE kan en annen kilde brukes (f.eks. lokalt under test).
 */
export function videoUrl(src: string, base: string = import.meta.env.VITE_MEDIA_BASE || MEDIA_BASE): string {
  if (/^https?:\/\//.test(src)) return src;
  return base + src.replace(/^.*\//, '');
}
