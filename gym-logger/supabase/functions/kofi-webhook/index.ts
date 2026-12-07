// Supabase Edge Function: tar imot betalinger fra Ko-fi (webhook) og legger dem inn i public.support_payments
// via record_kofi_payment (028_support.sql). Bare beløp, valuta, tid og transaksjons-id lagres.
// Hemmeligheter (supabase secrets set): KOFI_VERIFICATION_TOKEN (fra ko-fi.com/manage/webhooks).
// SUPABASE_URL og SUPABASE_SERVICE_ROLE_KEY finnes automatisk.
// Deploy: supabase functions deploy kofi-webhook --no-verify-jwt --project-ref <ref>
// Steg for steg: docs/KOFI.md.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { parseKofi } from './handler.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const missing = ['KOFI_VERIFICATION_TOKEN', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter((k) => !env(k));
  if (missing.length) {
    console.error('kofi-webhook: mangler hemmeligheter', missing);
    return new Response('not configured', { status: 500 });
  }
  const body = (await req.text()).slice(0, 20000);
  const r = parseKofi(body, env('KOFI_VERIFICATION_TOKEN'));
  if (!r.ok) {
    console.warn('kofi-webhook: avvist', r.reason);
    return new Response(r.reason, { status: r.status });
  }
  if ('ignored' in r) return new Response(`ignored: ${r.ignored}`);

  const p = r.payment;
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { error } = await db.rpc('record_kofi_payment', {
    p_transaction_id: p.transactionId,
    p_received_at: p.receivedAt,
    p_amount: p.amount,
    p_currency: p.currency,
    p_amount_nok: p.amountNok,
    p_monthly: p.monthly,
  });
  if (error) {
    // 500 gjør at Ko-fi prøver igjen senere. Ko-fi retries on a non-200 answer.
    console.error('kofi-webhook: kunne ikke lagre', error.message);
    return new Response('store failed', { status: 500 });
  }
  return new Response('ok');
});
