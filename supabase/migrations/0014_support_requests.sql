-- Messages from Settings > Contact support.
--
-- People write to support from inside the app and the message lands in this table, so no email address
-- ships in the app or appears in a mail composer. The table is the record of every request. The
-- notify-support function (supabase/functions/notify-support) emails each new row to the support inbox, with
-- the sender's address as Reply-To, and stamps notified_at, so a row with no notified_at is one that never
-- reached the inbox. Nobody can read the table from the app: only the project owner can.
--
-- Run this on the Supabase project. Until it is run, sending a message shows a "try again later" notice.

create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  -- The number people quote. The app shows it as RG-1042.
  ticket_no bigint generated always as identity (start with 1001),
  user_id uuid references auth.users (id) on delete set null,
  reply_email text not null check (char_length(reply_email) between 3 and 254),
  message text not null check (char_length(message) between 10 and 4000),
  diagnostics text not null default '' check (char_length(diagnostics) <= 2000),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  -- Delivery to the support inbox, set by notify-support. notify_error holds the last failure.
  notified_at timestamptz,
  notify_error text,
  created_at timestamptz not null default now()
);

create unique index if not exists support_requests_ticket_idx on public.support_requests (ticket_no);
create index if not exists support_requests_created_idx on public.support_requests (created_at desc);
-- "Which ones never reached the inbox?" and "what is still open?" stay quick as the table grows.
create index if not exists support_requests_unsent_idx on public.support_requests (created_at) where notified_at is null;
create index if not exists support_requests_open_idx on public.support_requests (created_at desc) where status = 'open';

alter table public.support_requests enable row level security;
revoke all on public.support_requests from anon, authenticated;

drop function if exists public.submit_support_request(text, text, text);

-- Returns the ticket number, so the app can show it and the person can quote it.
create or replace function public.submit_support_request(
  p_message text,
  p_reply_email text,
  p_diagnostics text default ''
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  recent integer;
  allowed integer := case when auth.uid() is null then 20 else 5 end;
  ticket bigint;
begin
  if char_length(trim(coalesce(p_message, ''))) < 10 then
    raise exception 'Please write a little more so we can help.';
  end if;
  if char_length(p_message) > 4000 then
    raise exception 'That message is too long. Please keep it under 4,000 characters.';
  end if;
  if coalesce(p_reply_email, '') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_reply_email) > 254 then
    raise exception 'Please enter an email address we can reply to.';
  end if;

  -- A signed-in account may send 5 an hour; everyone not signed in shares 20 an hour.
  select count(*) into recent
  from public.support_requests
  where created_at > now() - interval '1 hour'
    and user_id is not distinct from uid;
  if recent >= allowed then
    raise exception 'Too many messages just now. Please try again in an hour.';
  end if;

  insert into public.support_requests (user_id, reply_email, message, diagnostics)
  values (uid, trim(p_reply_email), trim(p_message), left(coalesce(p_diagnostics, ''), 2000))
  returning ticket_no into ticket;

  return ticket;
end;
$$;

revoke all on function public.submit_support_request(text, text, text) from public;
grant execute on function public.submit_support_request(text, text, text) to anon, authenticated;
