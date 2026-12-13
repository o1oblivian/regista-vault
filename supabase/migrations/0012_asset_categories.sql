-- Four categories the app offers were missing from the check on public.assets.category: fragrance, apparel,
-- collectibles and wine. One item filed under any of them made push_workspace_changes fail with
-- "violates check constraint assets_category_check", and because a push is a single call, it blocked every other
-- item in the same sync.
--
-- This replaces the check with the full list in src/types/asset.ts (PERSONAL_CATEGORY_IDS then BUSINESS_CATEGORY_IDS).
-- src/services/sync/syncCategories.test.ts reads this file and fails if the two lists drift apart, so add a new category
-- here, in a new migration, in the same change that adds it to the app.
--
-- Safe to run more than once, and safe on existing rows: every id the old check allowed is still allowed.

alter table public.assets drop constraint if exists assets_category_check;
alter table public.assets add constraint assets_category_check check (category in (
  'footwear', 'bags', 'watches', 'jewellery', 'tech', 'cameras', 'audio', 'machinery', 'appliances', 'mobility',
  'fitness', 'gaming', 'outdoor', 'instruments', 'eyewear', 'furniture', 'fragrance', 'apparel', 'collectibles', 'wine',
  'it', 'plant', 'trades', 'vehicles', 'fitout', 'hospitality', 'retail', 'studio', 'warehouse', 'security',
  'facility', 'clinical', 'telecom', 'testing'));
