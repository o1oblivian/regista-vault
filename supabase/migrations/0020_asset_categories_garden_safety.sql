-- Garden, Lawn & Property and Safety & Compliance.
-- Household ids are garden and safety. The commercial garden id is grounds. Commercial safety stays security.
--
-- This replaces the check on public.assets.category with the full list in src/types/asset.ts
-- (PERSONAL_CATEGORY_IDS then BUSINESS_CATEGORY_IDS). src/services/sync/syncCategories.test.ts reads the newest file that
-- defines the check and fails if the two lists drift apart.
--
-- Until this has been applied to the project, a push that carries an item filed under one of these categories is
-- refused by the check; the app then retries without those items and sends them on a later sync once the server
-- accepts them (see CATEGORIES_NEEDING_SERVER_MIGRATION in src/services/sync/syncChanges.ts). Nothing else is blocked.
--
-- Safe to run more than once, and safe on existing rows: every id the old check allowed is still allowed.

alter table public.assets drop constraint if exists assets_category_check;
alter table public.assets add constraint assets_category_check check (category in (
  'footwear', 'bags', 'accessories', 'watches', 'jewellery', 'tech', 'electronics', 'cameras', 'audio', 'machinery',
  'cars', 'garden', 'safety', 'appliances', 'mobility', 'fitness', 'gaming', 'outdoor', 'instruments', 'eyewear',
  'furniture', 'fragrance', 'apparel', 'collectibles', 'wine',
  'vehicles', 'plant', 'trades', 'it', 'fitout', 'security', 'grounds', 'studio', 'warehouse', 'hospitality', 'retail',
  'facility', 'clinical', 'telecom', 'testing'));
