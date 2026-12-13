-- Two more categories the app offers: electronics (phones, tablets, TVs and other devices that carry an IMEI or
-- a serial number) and accessories (belts, wallets, cases, chargers and the like).
--
-- This replaces the check on public.assets.category with the full list in src/types/asset.ts
-- (PERSONAL_CATEGORY_IDS then BUSINESS_CATEGORY_IDS). src/services/sync/syncCategories.test.ts reads the newest file that
-- defines the check and fails if the two lists drift apart.
--
-- Until this has been applied to the project, a push that carries an item filed under one of these two categories is
-- refused by the check; the app then retries without those items and sends them on a later sync once the server
-- accepts them (see CATEGORIES_NEEDING_SERVER_MIGRATION in src/services/sync/syncChanges.ts). Nothing else is blocked.
--
-- Safe to run more than once, and safe on existing rows: every id the old check allowed is still allowed.

alter table public.assets drop constraint if exists assets_category_check;
alter table public.assets add constraint assets_category_check check (category in (
  'footwear', 'bags', 'accessories', 'watches', 'jewellery', 'tech', 'electronics', 'cameras', 'audio', 'machinery',
  'appliances', 'mobility', 'fitness', 'gaming', 'outdoor', 'instruments', 'eyewear', 'furniture', 'fragrance',
  'apparel', 'collectibles', 'wine',
  'it', 'plant', 'trades', 'vehicles', 'fitout', 'hospitality', 'retail', 'studio', 'warehouse', 'security',
  'facility', 'clinical', 'telecom', 'testing'));
