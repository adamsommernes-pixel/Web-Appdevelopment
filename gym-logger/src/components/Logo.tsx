/** RepGrade-logoen (samme som app-ikonet) med navnet ved siden av. Diskret som standard. */
export function Logo({
  size = 18,
  name = true,
  className = '',
  anchor = false,
}: {
  size?: number;
  name?: boolean;
  className?: string;
  anchor?: boolean;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      {/* Stanga i blekk (følger tekstfargen). App-ikonet på hjemskjermen beholder sin farge. Ink barbell. */}
      <svg
        data-logo-anchor={anchor || undefined}
        viewBox="40 160 432 192"
        width={size}
        height={Math.round((size * 192) / 432)}
        role={name ? undefined : 'img'}
        aria-label={name ? undefined : 'RepGrade'}
        aria-hidden={name ? true : undefined}
        className="shrink-0"
        fill="currentColor"
      >
        <rect x="96" y="176" width="56" height="160" rx="16" />
        <rect x="360" y="176" width="56" height="160" rx="16" />
        <rect x="56" y="216" width="40" height="80" rx="12" />
        <rect x="416" y="216" width="40" height="80" rx="12" />
        <rect x="152" y="234" width="208" height="44" rx="10" />
      </svg>
      {name && <span className="font-mono font-bold tracking-tight">RepGrade</span>}
    </span>
  );
}
