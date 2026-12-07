-- «Støtt RepGrade» (028_support.sql). Kjøres av scripts/test-db.sh. Alt rulles tilbake.
begin;
grant usage on schema test to service_role;
grant execute on all functions in schema test to service_role;
update public.support_settings set monthly_costs_nok = 300, kofi_url = 'https://ko-fi.com/repgrade';

-- Edge Function-en (service_role) lagrer betalinger; samme transaksjon telles én gang.
set role service_role;
select test.ok(public.record_kofi_payment('tx-1', now(), 50, 'NOK', 50, false), 'ny betaling lagres');
select test.ok(not public.record_kofi_payment('tx-1', now(), 50, 'NOK', 50, false), 'samme betaling to ganger telles én gang');
select test.ok(public.record_kofi_payment('tx-2', now(), 5, 'eur', 58.5, true), 'betaling i euro lagres');
select test.ok(public.record_kofi_payment('tx-old', now() - interval '40 days', 100, 'NOK', 100, false), 'gammel betaling lagres');
reset role;
select test.ok((select currency = 'EUR' from public.support_payments where kofi_transaction_id = 'tx-2'), 'valuta lagres med store bokstaver');

-- Appen (anon og innlogget) ser bare summene for denne måneden.
set role anon;
select test.ok((select (public.support_status() ->> 'income_nok')::numeric = 108.5), 'inntekt denne måneden er summen av månedens betalinger');
select test.ok((select (public.support_status() ->> 'supporters')::int = 2), 'to betalinger denne måneden');
select test.ok((select (public.support_status() ->> 'costs_nok')::numeric = 300), 'kostnadene vises');
select test.ok((select public.support_status() ->> 'kofi_url' = 'https://ko-fi.com/repgrade'), 'Ko-fi-lenken vises');
select test.fails('select * from public.support_payments', 'anon kan ikke lese betalingene', 'permission denied');
select test.fails($q$select public.record_kofi_payment('tx-x', now(), 1, 'NOK', 1, false)$q$, 'anon kan ikke legge inn betalinger', 'permission denied');
reset role;
set role authenticated;
select test.fails('select * from public.support_payments', 'innlogget kan ikke lese betalingene', 'permission denied');
select test.fails('update public.support_settings set monthly_costs_nok = 0', 'innlogget kan ikke endre kostnadene', 'permission denied');
select test.fails($q$select public.record_kofi_payment('tx-y', now(), 1, 'NOK', 1, false)$q$, 'innlogget kan ikke legge inn betalinger', 'permission denied');
reset role;

-- Ugyldige verdier stoppes.
select test.fails($q$update public.support_settings set kofi_url = 'https://evil.example/x'$q$, 'bare ko-fi.com-lenker', 'check');
select test.fails($q$select public.record_kofi_payment('tx-z', now(), -5, 'NOK', -5, false)$q$, 'negativt beløp stoppes', 'check');
rollback;
