-- What an account chose during setup, kept on its profile next to onboarding_completed (added in 0007).
--
-- Run 0007 first. Safe to run more than once. Every column is nullable: an account that has not finished setup,
-- or skipped the plan, simply has none. Values match the local database, so a row copies either way unchanged.
--
--   account_type      residential | commercial
--   commercial_trade  a trade id: electrician, plumber, farmer, builder, workshop, manufacturing, warehouse,
--                     shop, hospitality, clinic, studio, other (free text here so a new trade needs no migration)
--   crew_tier         solo | crew
--   plan_tier         residential_solo | residential_duo | commercial_solo | commercial_fleet
--                     A record of the plan picked in setup. The store and RevenueCat remain the source of truth for
--                     what the account is entitled to.

alter table public.profiles
  add column if not exists account_type     text,
  add column if not exists commercial_trade text,
  add column if not exists crew_tier        text,
  add column if not exists plan_tier        text;

alter table public.profiles drop constraint if exists profiles_account_type_check;
alter table public.profiles add constraint profiles_account_type_check
  check (account_type is null or account_type in ('residential', 'commercial'));

alter table public.profiles drop constraint if exists profiles_crew_tier_check;
alter table public.profiles add constraint profiles_crew_tier_check
  check (crew_tier is null or crew_tier in ('solo', 'crew'));

alter table public.profiles drop constraint if exists profiles_plan_tier_check;
alter table public.profiles add constraint profiles_plan_tier_check
  check (plan_tier is null or plan_tier in ('residential_solo', 'residential_duo', 'commercial_solo', 'commercial_fleet'));

-- A residential account carries no trade or crew.
alter table public.profiles drop constraint if exists profiles_commercial_fields_check;
alter table public.profiles add constraint profiles_commercial_fields_check
  check (account_type = 'commercial' or account_type is null or (commercial_trade is null and crew_tier is null));
