-- Recall list cache, used by the recall-feed Edge Function.
--
-- Run once in the Supabase dashboard (SQL Editor), or with `supabase db push`.
-- Row level security is on with no policies, so the app can never read or write this table; only the
-- function, which uses the service role key, can. The rows are public recall notices, not personal data.

create table if not exists public.recall_cache (
  key text primary key,                 -- 'global'
  payload jsonb not null,               -- { recalls, agencies, generatedAt }
  updated_at timestamptz not null default now()
);

alter table public.recall_cache enable row level security;

-- The function writes this table with the service role. A table created in the SQL editor does not receive
-- that grant on its own, so the function would answer and then fail to store the list.
grant select, insert, update, delete on table public.recall_cache to service_role;
