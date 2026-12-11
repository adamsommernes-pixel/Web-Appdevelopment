import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { isValidGtin } from '../../lib/foodSearch';
import { Button, IconButton } from '../../components/ui';
import { t } from '../../i18n';

// Strekkodeskanner for kaloridagboka. Kamerabildet blir på telefonen; bare tallet i strekkoden går videre
// (til Open Food Facts, som når du skriver det inn). Bruker nettleserens egen BarcodeDetector der den finnes
// (Android/Chrome), ellers ZXing, som lastes først når du trykker på skanneknappen (iPhone/Safari).
// Barcode scanner: the camera image stays on the phone; only the barcode number is used.

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

type Status = 'starting' | 'scanning' | 'denied' | 'nocamera' | 'error';

interface NativeDetector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = {
  new (opts: { formats: string[] }): NativeDetector;
  getSupportedFormats?: () => Promise<string[]>;
};

/** Bygger en innebygd detektor hvis nettleseren støtter strekkodene våre, ellers null. */
async function nativeDetector(): Promise<NativeDetector | null> {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    const supported = (await Ctor.getSupportedFormats?.()) ?? [];
    const formats = FORMATS.filter((f) => supported.includes(f));
    return formats.length ? new Ctor({ formats }) : null;
  } catch {
    return null;
  }
}

/** UPC-E og andre koder normaliseres; bare gyldige koder slipper gjennom. */
const clean = (raw: string) => raw.replace(/\D/g, '');

export function BarcodeScanner({ open, onClose, onCode }: { open: boolean; onClose: () => void; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>('starting');
  const done = useRef(false);
  // Siste onCode uten å starte kameraet på nytt ved hver tegning. Latest onCode without restarting the camera.
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  useEffect(() => {
    if (!open) return;
    const el = video.current;
    done.current = false;
    setStatus('starting');
    let stream: MediaStream | null = null;
    let stopZxing: (() => void) | null = null;
    let raf = 0;
    let alive = true;
    const finish = (raw: string) => {
      const code = clean(raw);
      if (done.current || !isValidGtin(code)) return;
      done.current = true;
      navigator.vibrate?.(60);
      onCodeRef.current(code);
    };
    const fail = (e: unknown) => {
      if (!alive) return;
      const name = (e as { name?: string })?.name;
      setStatus(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'denied'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'nocamera'
            : 'error',
      );
    };
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return fail({ name: 'NotFoundError' });
      const constraints: MediaStreamConstraints = { video: { facingMode: { ideal: 'environment' } }, audio: false };
      const detector = await nativeDetector();
      try {
        if (detector) {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          if (!alive || !el) return;
          el.srcObject = stream;
          await el.play();
          setStatus('scanning');
          const tick = async () => {
            if (!alive || done.current || !el) return;
            try {
              const found = await detector.detect(el);
              if (found[0]) finish(found[0].rawValue);
            } catch {
              /* ett bilde feilet; prøv neste */
            }
            raf = requestAnimationFrame(() => void tick());
          };
          void tick();
        } else {
          // Leser for strekkoder på varer (EAN/UPC m.fl.), lastes først nå. 1D reader, loaded on demand.
          const { BrowserMultiFormatOneDReader } = await import('@zxing/browser');
          if (!alive || !el) return;
          const reader = new BrowserMultiFormatOneDReader();
          const controls = await reader.decodeFromConstraints(constraints, el, (result) => {
            if (result) finish(result.getText());
          });
          stopZxing = () => controls.stop();
          if (!alive) return stopZxing();
          setStatus('scanning');
        }
      } catch (e) {
        fail(e);
      }
    })();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      stopZxing?.();
      stream?.getTracks().forEach((tr) => tr.stop());
      if (el?.srcObject instanceof MediaStream) el.srcObject.getTracks().forEach((tr) => tr.stop());
      if (el) el.srcObject = null;
    };
  }, [open]);

  if (!open) return null;
  const message =
    status === 'denied'
      ? t(
          'Appen fikk ikke bruke kameraet. Gi tilgang i innstillingene, eller skriv inn tallene under strekkoden.',
          'The app was not allowed to use the camera. Allow it in your settings, or type the numbers under the barcode.',
        )
      : status === 'nocamera'
        ? t(
            'Fant ikke noe kamera. Skriv inn tallene under strekkoden i stedet.',
            'No camera found. Type the numbers under the barcode instead.',
          )
        : status === 'error'
          ? t('Kameraet startet ikke. Prøv igjen, eller skriv inn tallene.', 'The camera did not start. Try again, or type the numbers.')
          : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex flex-col bg-black"
      role="dialog"
      aria-modal="true"
      aria-label={t('Skann strekkode', 'Scan barcode')}
      data-barcode-scanner
    >
      <div className="pt-safe flex items-center gap-2 px-3 py-2 text-white">
        <span className="flex-1 font-semibold">{t('Skann strekkode', 'Scan barcode')}</span>
        <IconButton icon="x" label={t('Lukk', 'Close')} onClick={onClose} className="text-white" />
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={video} className="absolute inset-0 h-full w-full object-cover" muted playsInline autoPlay />
        {/* Ramme å sikte med. An aiming frame. */}
        <div
          aria-hidden="true"
          className="absolute inset-x-8 top-1/2 h-36 -translate-y-1/2 rounded-2xl border-2 border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/0.45)]"
        />
        {message && (
          <div
            className="on-glass glass-strong absolute inset-x-4 top-1/2 -translate-y-1/2 rounded-[1.75rem] p-4 text-center text-ink"
            role="alert"
          >
            <p className="text-sm">{message}</p>
            <Button full className="mt-3" onClick={onClose}>
              {t('Skriv inn i stedet', 'Type it instead')}
            </Button>
          </div>
        )}
      </div>
      <p className="pb-safe px-4 py-4 text-center text-sm text-white/80" aria-live="polite">
        {status === 'starting'
          ? t('Starter kameraet …', 'Starting the camera …')
          : status === 'scanning'
            ? t(
                'Hold strekkoden inne i rammen. Bildet blir på telefonen.',
                'Hold the barcode inside the frame. The image stays on your phone.',
              )
            : ''}
      </p>
    </div>,
    document.body,
  );
}
