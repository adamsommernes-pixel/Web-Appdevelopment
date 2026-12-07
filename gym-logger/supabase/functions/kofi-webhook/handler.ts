// Ko-fi-webhook: leser én betaling fra Ko-fi og gjør den om til det vi lagrer (beløp, valuta, tid, id).
// Navn, e-post, melding og adresse i Ko-fi-dataene leses aldri ut og lagres ikke.
// Ren logikk uten Deno, så den kan testes med Vitest (src/lib/kofi.test.ts).
// Pure parsing for the Ko-fi webhook: keeps amount, currency, time and transaction id; never names or emails.

/** Omtrentlige kurser til kroner, brukt bare hvis Ko-fi-kontoen ikke står i NOK. Approximate rates to NOK. */
export const NOK_PER: Record<string, number> = {
  NOK: 1,
  EUR: 11.7,
  USD: 10.8,
  GBP: 13.7,
  SEK: 1.0,
  DKK: 1.57,
};

export interface KofiPayment {
  transactionId: string;
  receivedAt: string;
  amount: number;
  currency: string;
  amountNok: number;
  monthly: boolean;
}

export type KofiResult =
  { ok: true; payment: KofiPayment } | { ok: false; status: 400 | 403; reason: string } | { ok: true; ignored: string };

/** Sammenligning som tar like lang tid uansett hvor tidlig strengene er ulike. Constant-time compare. */
export function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/**
 * Ko-fi sender `application/x-www-form-urlencoded` med ett felt, `data`, som er JSON.
 * Ko-fi posts a form with one field, `data`, holding JSON.
 */
export function parseKofi(formBody: string, token: string): KofiResult {
  if (!token) return { ok: false, status: 403, reason: 'no token configured' };
  const raw = new URLSearchParams(formBody).get('data');
  if (!raw) return { ok: false, status: 400, reason: 'missing data' };
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { ok: false, status: 400, reason: 'bad json' };
  }
  if (!safeEqual(String(d.verification_token ?? ''), token)) return { ok: false, status: 403, reason: 'bad token' };

  const type = String(d.type ?? '');
  // Gaver og fast månedlig støtte teller. Butikksalg og bestillinger er ikke gaver og telles ikke.
  if (type !== 'Donation' && type !== 'Subscription') return { ok: true, ignored: `type ${type}` };

  const transactionId = String(d.kofi_transaction_id ?? '').trim();
  const amount = Number(String(d.amount ?? '').replace(',', '.'));
  const currency = String(d.currency ?? '')
    .trim()
    .toUpperCase();
  if (!transactionId || transactionId.length > 100) return { ok: false, status: 400, reason: 'bad transaction id' };
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 100000) return { ok: false, status: 400, reason: 'bad amount' };
  if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, status: 400, reason: 'bad currency' };
  const rate = NOK_PER[currency];
  if (!rate) return { ok: true, ignored: `currency ${currency}` };

  const time = Date.parse(String(d.timestamp ?? ''));
  return {
    ok: true,
    payment: {
      transactionId,
      receivedAt: new Date(Number.isFinite(time) ? time : Date.now()).toISOString(),
      amount,
      currency,
      amountNok: Math.round(amount * rate * 100) / 100,
      monthly: type === 'Subscription' || d.is_subscription_payment === true,
    },
  };
}
