import { useEffect, useState } from 'react';
import { forGrams, isBarcode, loadMvt, searchMvt, searchOff, type FoodItem, type MvtRow } from '../../lib/foodSearch';
import { inputClass } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { num, parseNum } from '../../lib/format';
import { t } from '../../i18n';
import { BarcodeScanner } from './BarcodeScanner';

export interface Picked {
  name: string;
  kcal: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
}

/**
 * Søk etter mat: Matvaretabellen på telefonen mens du skriver, Open Food Facts på nett bare når du ber om det.
 * Valgt matvare får en mengde (gram eller porsjon), og skjemaet fylles inn med næringen for den mengden.
 * Search: Matvaretabellen on the device as you type; Open Food Facts online only on request.
 */
export function FoodSearch({ onPick }: { onPick: (p: Picked | null) => void }) {
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<MvtRow[] | null>(null);
  const [online, setOnline] = useState<{ q: string; items: FoodItem[] } | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [picked, setPicked] = useState<FoodItem | null>(null);
  const [grams, setGrams] = useState('100');

  useEffect(() => {
    let live = true;
    void loadMvt().then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, []);

  const q = query.trim();
  const local = rows && q.length >= 2 && !isBarcode(q) ? searchMvt(q, rows, 8) : [];
  const offResults = online && online.q === q ? online.items : null;

  const apply = (item: FoodItem, g: number) => {
    if (!(g > 0)) return onPick(null);
    const n = forGrams(item.per100, g);
    onPick({ name: `${item.name}${item.brand ? ` (${item.brand})` : ''}, ${num(g, 0)} g`.slice(0, 80), ...n });
  };

  const pick = (item: FoodItem) => {
    const g = item.portions[0]?.grams ?? 100;
    setPicked(item);
    setGrams(String(g));
    setQuery('');
    apply(item, g);
  };

  const [scanning, setScanning] = useState(false);
  const searchOnline = async (term = q) => {
    setState('loading');
    try {
      setOnline({ q: term, items: await searchOff(term) });
      setState('idle');
    } catch {
      setState('error');
    }
  };

  if (picked) {
    const g = parseNum(grams);
    const n = forGrams(picked.per100, g);
    return (
      <div className="bg-raised rounded-xl p-3" data-food-picked>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{picked.name}</div>
            <div className="text-[13px] text-pencil">
              {picked.brand ? `${picked.brand} · ` : ''}
              {num(picked.per100.kcal, 0)} kcal / 100 g · {picked.source === 'mvt' ? 'Matvaretabellen' : 'Open Food Facts'}
            </div>
          </div>
          <button
            type="button"
            aria-label={t('Fjern valgt matvare', 'Clear selected food')}
            className="-m-1 p-1 text-muted"
            onClick={() => {
              setPicked(null);
              onPick(null);
            }}
          >
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[
            { label: '100 g', grams: 100 },
            ...picked.portions.map((p) => ({ label: `1 ${p.label} (${num(p.grams, 0)} g)`, grams: p.grams })),
          ].map((p) => (
            <button
              key={p.label}
              type="button"
              aria-pressed={g === p.grams}
              onClick={() => {
                setGrams(String(p.grams));
                apply(picked, p.grams);
              }}
              className={`min-h-9 rounded-full border px-3 text-sm ${g === p.grams ? 'border-accent bg-accent text-on-accent' : 'border-transparent bg-raised text-ink'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2">
          <span className="text-sm text-muted">{t('Mengde', 'Amount')}</span>
          <input
            className={`${inputClass} font-num !w-24`}
            inputMode="decimal"
            value={grams}
            aria-label={t('Mengde i gram', 'Amount in grams')}
            onChange={(e) => {
              setGrams(e.target.value);
              apply(picked, parseNum(e.target.value));
            }}
          />
          <span className="text-sm text-muted">g</span>
          <span className="font-num ml-auto text-lg whitespace-nowrap">{g > 0 ? `${num(n.kcal, 0)} kcal` : ''}</span>
        </label>
      </div>
    );
  }

  return (
    <div data-food-search>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
          <input
            type="search"
            className={`${inputClass} pl-10`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Søk etter mat eller strekkode', 'Search food or barcode')}
            aria-label={t('Søk etter mat', 'Search food')}
          />
        </div>
        <button
          type="button"
          onClick={() => setScanning(true)}
          aria-label={t('Skann strekkode', 'Scan barcode')}
          className="grid min-h-11 w-12 shrink-0 place-items-center rounded-xl bg-raised text-ink active:scale-[0.97]"
        >
          <Icon name="scan" size={22} />
        </button>
      </div>
      <BarcodeScanner
        open={scanning}
        onClose={() => setScanning(false)}
        onCode={(code) => {
          setScanning(false);
          setQuery(code);
          void searchOnline(code);
        }}
      />
      {q.length >= 2 && (
        <div className="mt-2">
          {local.length > 0 && (
            <ul aria-label="Matvaretabellen">
              {local.map((f) => (
                <Result key={f.id} item={f} onPick={pick} />
              ))}
            </ul>
          )}
          {offResults && (
            <ul aria-label="Open Food Facts" className="mt-2">
              {offResults.map((f) => (
                <Result key={f.id} item={f} onPick={pick} />
              ))}
              {offResults.length === 0 && (
                <li className="py-2 text-sm text-muted">{t('Ingen treff i Open Food Facts.', 'No results in Open Food Facts.')}</li>
              )}
            </ul>
          )}
          {!offResults && (
            <button
              type="button"
              onClick={() => void searchOnline()}
              disabled={state === 'loading'}
              className="mt-1 flex min-h-11 w-full items-center gap-2 text-left text-sm text-accent-ink disabled:opacity-60"
            >
              <Icon name="search" size={16} />
              <span className="flex-1">
                {state === 'loading'
                  ? t('Søker …', 'Searching …')
                  : isBarcode(q)
                    ? t('Slå opp strekkoden i Open Food Facts', 'Look up the barcode in Open Food Facts')
                    : t('Søk i Open Food Facts (ferdigvarer)', 'Search Open Food Facts (packaged food)')}
              </span>
            </button>
          )}
          {state === 'error' && (
            <p className="text-sm text-warn">
              {t('Fikk ikke kontakt med Open Food Facts. Sjekk nettet.', 'Could not reach Open Food Facts. Check your connection.')}
            </p>
          )}
          {!local.length && !offResults && rows && !isBarcode(q) && (
            <p className="text-sm text-muted">{t('Ingen treff i Matvaretabellen.', 'No results in Matvaretabellen.')}</p>
          )}
        </div>
      )}
      <p className="mt-2 text-[11px] leading-snug text-faint">
        {t('Næringsinnhold fra ', 'Nutrition data from ')}
        <a href="https://www.matvaretabellen.no/" target="_blank" rel="noreferrer" className="underline">
          {t('Matvaretabellen (Mattilsynet)', 'Matvaretabellen (Norwegian Food Safety Authority)')}
        </a>{' '}
        {t('og ', 'and ')}
        <a href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer" className="underline">
          Open Food Facts
        </a>{' '}
        (ODbL). {t('Søk i Open Food Facts sender bare søketeksten dit.', 'Searching Open Food Facts sends only the search text there.')}
      </p>
    </div>
  );
}

function Result({ item, onPick }: { item: FoodItem; onPick: (f: FoodItem) => void }) {
  return (
    <li className="border-b border-line/60">
      <button
        type="button"
        onClick={() => onPick(item)}
        className="flex min-h-11 w-full items-center gap-3 py-1.5 text-left active:bg-raised"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate">{item.name}</span>
          {item.brand && <span className="block truncate text-[13px] text-pencil">{item.brand}</span>}
        </span>
        <span className="font-num shrink-0 text-sm text-muted">{num(item.per100.kcal, 0)} kcal/100 g</span>
      </button>
    </li>
  );
}
