-- Product lookup cache, used by the product-lookup Edge Function.
--
-- Run once in the Supabase dashboard (SQL Editor), or with `supabase db push`.
-- Row level security is on with no policies, so the app can never read or write this table; only the
-- function, which uses the service role key, can. The rows are public product facts, not personal data.

create table if not exists public.product_cache (
  key text primary key,                 -- 'search:<normalised query>' or 'barcode:<code>'
  kind text not null check (kind in ('search', 'barcode')),
  payload jsonb not null,               -- the merged list of products
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

alter table public.product_cache enable row level security;

create index if not exists product_cache_expires_at_idx on public.product_cache (expires_at);

-- The lookup function writes this table with the service role. A table created in the SQL editor does not
-- receive that grant on its own, so the function would answer and then fail to store the result.
grant select, insert, update, delete on table public.product_cache to service_role;
