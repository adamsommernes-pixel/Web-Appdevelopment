-- RepGrade 2.7: «Støtt RepGrade». Appen viser hvor mye av driften denne måneden som er dekket av frivillige
-- gaver via Ko-fi. Ko-fi sender hver betaling til Edge Function «kofi-webhook», som kaller record_kofi_payment.
-- Vi lagrer bare beløp, valuta, tidspunkt og Ko-fi sin transaksjons-id (så samme betaling ikke telles to ganger),
-- aldri navn, e-post eller melding. Appen leser bare summene for måneden (support_status).
-- Eieren setter kostnadene og Ko-fi-lenken med SQL (Supabase → SQL Editor):
--   update public.support_settings set monthly_costs_nok = 300, kofi_url = 'https://ko-fi.com/repgrade';
-- Til kofi_url er satt, viser appen ingenting.
-- Voluntary Ko-fi support: only amount, currency, time and Ko-fi's transaction id are stored, never names,
-- emails or messages. The app reads only this month's totals. Safe to run again.

create table if not exists public.support_settings (
  id boolean primary key default true check (id),
  monthly_costs_nok numeric(10, 2) not null default 0 check (monthly_costs_nok >= 0),
  kofi_url text check (kofi_url is null or kofi_url ~ '^https://ko-fi\.com/[A-Za-z0-9_]+/?$'),
  updated_at timestamptz not null default now()
);
insert into public.support_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.support_payments (
  kofi_transaction_id text primary key check (char_length(kofi_transaction_id) between 1 and 100),
  received_at timestamptz not null,
  amount numeric(10, 2) not null check (amount > 0 and amount < 100000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  amount_nok numeric(10, 2) not null check (amount_nok >= 0),
  -- Fast månedlig støtte (Ko-fi «Subscription») eller en enkelt gave. Monthly membership or a one-off gift.
  monthly boolean not null default false
);
create index if not exists support_payments_received on public.support_payments (received_at);

-- Ingen tilgang for appen direkte; bare gjennom funksjonene under. No direct access for the app.
alter table public.support_settings enable row level security;
alter table public.support_payments enable row level security;
revoke all on public.support_settings from anon, authenticated;
revoke all on public.support_payments from anon, authenticated;

/* Måneden (norsk tid) et tidspunkt hører til. The month (Oslo time) a moment belongs to. */
create or replace function public.support_month(t timestamptz)
returns date language sql immutable set search_path = '' as $$
  select date_trunc('month', t at time zone 'Europe/Oslo')::date;
$$;

/*
 * Summene for denne måneden, til baren i appen. Bare tall, ingen personer.
 * This month's totals for the app's bar. Numbers only.
 */
create or replace function public.support_status()
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'month', public.support_month(now()),
    'costs_nok', s.monthly_costs_nok,
    'income_nok', coalesce((
      select sum(p.amount_nok) from public.support_payments p
      where public.support_month(p.received_at) = public.support_month(now())
    ), 0),
    'supporters', (
      select count(*) from public.support_payments p
      where public.support_month(p.received_at) = public.support_month(now())
    ),
    'kofi_url', s.kofi_url,
    'updated_at', greatest(s.updated_at, (select max(p.received_at) from public.support_payments p))
  )
  from public.support_settings s
  where s.id;
$$;
revoke all on function public.support_status() from public;
grant execute on function public.support_status() to anon, authenticated;

/*
 * Lagrer én betaling fra Ko-fi. Bare Edge Function-en (service_role) kan kalle den. Samme transaksjons-id
 * to ganger (Ko-fi prøver på nytt) telles én gang. Svarer true når betalingen er ny.
 * Stores one Ko-fi payment; service_role only; repeats of the same transaction are ignored.
 */
create or replace function public.record_kofi_payment(
  p_transaction_id text,
  p_received_at timestamptz,
  p_amount numeric,
  p_currency text,
  p_amount_nok numeric,
  p_monthly boolean
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  insert into public.support_payments (kofi_transaction_id, received_at, amount, currency, amount_nok, monthly)
  values (p_transaction_id, least(coalesce(p_received_at, now()), now()), p_amount, upper(p_currency), p_amount_nok, coalesce(p_monthly, false))
  on conflict (kofi_transaction_id) do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.record_kofi_payment(text, timestamptz, numeric, text, numeric, boolean) from public, anon, authenticated;
grant execute on function public.record_kofi_payment(text, timestamptz, numeric, text, numeric, boolean) to service_role;
