// Tester Ko-fi-webhooken (supabase/functions/kofi-webhook/handler.ts): bare beløp, valuta, tid og id beholdes.
import { describe, expect, it } from 'vitest';
import { parseKofi } from '../../supabase/functions/kofi-webhook/handler';

const TOKEN = 'secret-token';
const body = (d: Record<string, unknown>) => new URLSearchParams({ data: JSON.stringify(d) }).toString();
const base = {
  verification_token: TOKEN,
  message_id: 'm1',
  timestamp: '2026-12-07T10:00:00Z',
  type: 'Donation',
  is_public: true,
  from_name: 'Ola Nordmann',
  message: 'Heia!',
  amount: '50.00',
  email: 'ola@example.com',
  currency: 'NOK',
  is_subscription_payment: false,
  kofi_transaction_id: 'tx-123',
};

describe('Ko-fi-webhook', () => {
  it('godtar en gave og beholder bare beløp, valuta, tid og id', () => {
    const r = parseKofi(body(base), TOKEN);
    expect(r).toEqual({
      ok: true,
      payment: {
        transactionId: 'tx-123',
        receivedAt: '2026-12-07T10:00:00.000Z',
        amount: 50,
        currency: 'NOK',
        amountNok: 50,
        monthly: false,
      },
    });
    expect(JSON.stringify(r)).not.toMatch(/Ola|Heia|example\.com/);
  });

  it('avviser feil eller manglende nøkkel', () => {
    expect(parseKofi(body({ ...base, verification_token: 'wrong' }), TOKEN)).toMatchObject({ ok: false, status: 403 });
    expect(parseKofi(body(base), '')).toMatchObject({ ok: false, status: 403 });
  });

  it('avviser ødelagte data', () => {
    expect(parseKofi('', TOKEN)).toMatchObject({ ok: false, status: 400 });
    expect(parseKofi('data=%7Bnot-json', TOKEN)).toMatchObject({ ok: false, status: 400 });
    expect(parseKofi(body({ ...base, amount: '-5' }), TOKEN)).toMatchObject({ ok: false, status: 400 });
    expect(parseKofi(body({ ...base, kofi_transaction_id: '' }), TOKEN)).toMatchObject({ ok: false, status: 400 });
  });

  it('teller fast månedlig støtte, men ikke butikksalg', () => {
    const sub = parseKofi(body({ ...base, type: 'Subscription', is_subscription_payment: true }), TOKEN);
    expect(sub).toMatchObject({ ok: true, payment: { monthly: true } });
    expect(parseKofi(body({ ...base, type: 'Shop Order' }), TOKEN)).toMatchObject({ ok: true, ignored: 'type Shop Order' });
  });

  it('regner om fra euro med en omtrentlig kurs', () => {
    expect(parseKofi(body({ ...base, amount: '5.00', currency: 'eur' }), TOKEN)).toMatchObject({
      payment: { currency: 'EUR', amount: 5, amountNok: 58.5 },
    });
    expect(parseKofi(body({ ...base, currency: 'JPY' }), TOKEN)).toMatchObject({ ok: true, ignored: 'currency JPY' });
  });
});
