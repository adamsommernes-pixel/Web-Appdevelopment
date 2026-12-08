-- Rydder loggen til pg_cron (cron.job_run_details).
-- Jobben «rest-alarms» (010_push.sql) kjører hvert 5. sekund, altså 17 280 ganger i døgnet,
-- og pg_cron lagrer én rad per kjøring for alltid. Det ga ca. 40 MB i døgnet og fylte
-- gratisgrensen på 500 MB på under to uker (desember 2026).
-- Cleans up the pg_cron run log, which grew ~40 MB/day because rest-alarms runs every 5 seconds.

-- Bare der pg_cron finnes (som i Supabase), som i 012_social.sql. Tåler å kjøres flere ganger.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- 1) Tøm loggen. Den inneholder bare kjøretider og status for jobbene, ingen brukerdata.
    --    truncate gir plassen tilbake med en gang (delete gjør ikke det før vacuum full).
    execute 'truncate cron.job_run_details';
    -- 2) Fast: slett logg eldre enn én time, hvert 10. minutt. Da holder loggen seg på noen få MB.
    perform cron.unschedule(jobname) from cron.job where jobname = 'cron-log-cleanup';
    perform cron.schedule('cron-log-cleanup', '*/10 * * * *',
      $j$delete from cron.job_run_details where end_time < now() - interval '1 hour'$j$);
  end if;
end $$;
