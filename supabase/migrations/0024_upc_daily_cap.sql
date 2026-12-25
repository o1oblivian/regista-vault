-- Daily cap on UPCitemdb requests, shared by every caller of the product-lookup Edge Function.
--
-- Run once in the Supabase dashboard (SQL Editor), or with `supabase db push`, before deploying product-lookup.
-- The function's own limiter counts per address in memory. This counts in the database, so the plan's daily
-- allowance holds across every running instance. Nothing about the caller is stored, and nobody has to sign in.
-- UPCitemdb does not say when its day starts, so this counts the last 24 hours, in hourly rows.

create table if not exists public.upc_request_usage (
  hour_start timestamptz not null,
  kind text not null check (kind in ('lookup', 'search')),
  request_count integer not null check (request_count > 0),
  primary key (hour_start, kind)
);

alter table public.upc_request_usage enable row level security;
revoke all on table public.upc_request_usage from anon, authenticated;
grant select, insert, update, delete on table public.upc_request_usage to service_role;

-- Takes one request from the allowance. False, with nothing counted, when it is used up.
-- p_total_limit caps both kinds together; null means the plan counts them separately.
create or replace function public.take_upc_request(p_kind text, p_kind_limit integer, p_total_limit integer)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  oldest timestamptz := date_trunc('hour', now() - interval '24 hours');
  used_kind bigint;
  used_total bigint;
begin
  -- One caller at a time, so two requests cannot both take the last place.
  perform pg_advisory_xact_lock(hashtext('public.take_upc_request'));

  delete from public.upc_request_usage where hour_start < oldest;

  select coalesce(sum(request_count) filter (where kind = p_kind), 0), coalesce(sum(request_count), 0)
    into used_kind, used_total
  from public.upc_request_usage;

  if used_kind >= p_kind_limit or used_total >= p_total_limit then
    return false;
  end if;

  insert into public.upc_request_usage as usage (hour_start, kind, request_count)
  values (date_trunc('hour', now()), p_kind, 1)
  on conflict (hour_start, kind) do update set request_count = usage.request_count + 1;
  return true;
end;
$$;

revoke all on function public.take_upc_request(text, integer, integer) from public, anon, authenticated;
grant execute on function public.take_upc_request(text, integer, integer) to service_role;

-- PostgREST caches the schema. Without a reload, a newly created function can still 404.
notify pgrst, 'reload schema';
