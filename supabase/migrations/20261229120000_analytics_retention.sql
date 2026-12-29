-- Ölçüm kayıtlarını en fazla 12 ay saklar: günlük iş süresi dolanları siler.
-- Yalnız analytics_events ve visitors etkilenir; profiles ve game_results satırları silinmez
-- (game_results.visitor_id, silinen ziyaretçi için FK kuralıyla null olur).
begin;

create extension if not exists pg_cron with schema pg_catalog;

create or replace function private.purge_expired_analytics()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- İş günde bir çalışır; bir günlük pay, kaydın 12 ayı aşmadan silinmesini sağlar.
  v_cutoff timestamptz := now() - interval '12 months' + interval '1 day';
  v_events bigint;
  v_visitors bigint;
begin
  delete from public.analytics_events as event
   where event.occurred_at < v_cutoff;
  get diagnostics v_events = row_count;

  -- Olayı kalan ziyaretçi, last_seen_at eski görünse bile silinmez:
  -- visitors silinirse olayları da cascade ile gider.
  delete from public.visitors as visitor
   where visitor.last_seen_at < v_cutoff
     and not exists (
       select 1 from public.analytics_events as event
        where event.visitor_id = visitor.visitor_id
     );
  get diagnostics v_visitors = row_count;

  return jsonb_build_object('cutoff', v_cutoff, 'events', v_events, 'visitors', v_visitors);
end;
$$;

revoke all on function private.purge_expired_analytics()
  from public, anon, authenticated, service_role;

-- Her gün 00.20 UTC (03.20 Türkiye). Aynı adla tekrar çağrı işi çoğaltmaz, günceller.
select cron.schedule(
  'quadro-purge-expired-analytics',
  '20 0 * * *',
  'select private.purge_expired_analytics()'
);

commit;
