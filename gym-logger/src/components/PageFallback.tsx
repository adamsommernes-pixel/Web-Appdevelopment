import { useEffect, useState } from 'react';
import { t } from '../i18n';

/**
 * Plassholder mens en side lastes: grå blokker i samme form som sidene, i stedet for en tom skjerm.
 * Vises først etter 120 ms, så den ikke blinker når siden allerede er forhåndslastet.
 * Placeholder while a page loads, shown only after 120 ms so it never flashes when the page was preloaded.
 */
export function PageFallback() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setShow(true), 120);
    return () => clearTimeout(id);
  }, []);
  if (!show) return null;
  return (
    <div className="mx-auto w-full max-w-xl animate-fade" role="status" aria-label={t('Laster', 'Loading')} data-page-fallback>
      <div className="pt-safe">
        <div className="flex min-h-12 items-center px-4 py-1">
          <span className="skeleton h-8 w-40 rounded-lg" />
        </div>
      </div>
      <div className="flex flex-col gap-3 px-3.5 pt-3" aria-hidden="true">
        <span className="skeleton h-28 rounded-[1.25rem]" />
        <span className="skeleton h-16 rounded-[1.25rem]" />
        <span className="skeleton h-16 rounded-[1.25rem]" />
        <span className="skeleton h-16 rounded-[1.25rem]" />
      </div>
    </div>
  );
}
