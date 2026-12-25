# Architecture

## Principles

1. **Local first.** SQLite is the source of truth. No screen waits on a network.
2. **Pure logic, thin UI.** Anything worth testing (scores, plans, parsing, formatting) is a pure function in its own module. Components only render.
3. **One way in to the database.** Screens use hooks from `src/db/hooks.ts`; hooks use repositories; repositories own SQL. Queries re-run when the tables they watch change (`useLiveQuery`).
4. **Fail visibly, never hang.** Native calls go through `withTimeout` or `safeNative`; startup retries when the database is briefly locked.

## Layout

```
src/
  app/          Routes only (Expo Router). Each file composes a feature.
  features/     One folder per area of the product (see below). Screens' building blocks, hooks and pure logic.
  domain/       Pure rules and vocabulary the database also needs: categories, account types and ledgers, plan tiers,
                reminder schedules, tax regions, record classes. No React, no Expo, no SQL.
  db/           connection.ts, migrations/ (v1 to v31), repositories/, hooks.ts, useLiveQuery.ts
  services/     Outside-world work, one folder per concern:
                  auth/ backup/ dossier/ export/ household/ purchases/ supabase/ sync/
                  productCatalogSearch.ts stays at the top: the edge functions in supabase/ import it by path.
  core/         theme/ (palettes, tokens, ThemeContext) and startup/ (splash gate, start-up error screen)
  lib/          Small helpers with no feature knowledge (money, dates, csv, retry, withTimeout, ...).
  components/   Shared UI used by more than one feature.
  config/       Environment flags.     types/  Shared domain types.     test/  Test factories and the node:sqlite helper.
supabase/       SQL migrations and edge functions (Deno).
scripts/        ci/ (Codemagic), assets/ (icon builders), dev/ (local tools).
```

### Which way imports point

```
app  ->  features  ->  components, services  ->  db  ->  domain  ->  lib, types
```

- `lib`, `types` and `domain` depend on nothing above them. `db` never reaches into `features` or `services`.
- `services` and `features` may use each other, but never in a loop. There are no import cycles anywhere.
- Every file under `src/` is used by a screen. A file nobody imports is dead and gets deleted.
- Import style: `./x` beside the file, `../x` within the same feature folder, `@/x` for anything else (ESLint enforces the last).

`npm run architecture` checks these rules (`scripts/dev/check-architecture.mjs`) and is part of `npm run check` and CI. The allowed directions are the `ALLOWED` table at the top of that script.

A feature folder holds, as needed, `components/`, `logic/` (pure), hooks named `use*.ts`, and screens' building blocks. Files are named after what they export: `PascalCase.tsx` for components, `camelCase.ts` for everything else, tests beside the file they cover.

A file past 500 lines (blank lines and comments not counted) fails lint (`max-lines`): split it by responsibility. The one exception is `services/productCatalogSearch.ts`, which stays a single file that imports nothing so the Deno edge functions can load it by path. Long screens are split the same way throughout: a thin screen holds state and behaviour, and its steps or sections are components in a sibling folder (`add/components/`, `assets/form/wizard/`, `assets/form/sections/`, `scan/components/`), with their styles beside them.

`src/features/scan/` owns everything that turns a camera frame into an identifier: barcode and QR routing, serial and plate readers, and the scan verdict and fallback logic. Reading a printed label lives in `scan/label/` (`labelText.ts` is the entry; `lines`, `codes`, `address`, `names` and `listings` are the pieces it uses). `src/features/catalog/online/` only holds the provider clients (UPCitemdb, Open Facts, ...) that scanning and search call.

## Data

`src/db/migrations/` holds one file per schema version (`v1` to `v31`) and `index.ts` lists them. Migrations are forward-only and each runs in a transaction. The app refuses to open a database written by a newer version rather than corrupt it. v31 stores the clock time of a next service (`assets.next_service_time`, `maintenance_records.due_time`); a missing time means 9:00 AM.

Version 6 made the data sync-ready without touching any query:

- `updated_at` on `assets`, `maintenance_records` and `documents`, kept current by triggers.
- `deleted_records` receives a tombstone whenever a row is deleted, including cascade deletes.

`src/db/connection.ts` sets `busy_timeout` before anything else and only switches to WAL when it is not already on. That ordering is what prevents the "database is locked" start-up failure when a previous connection is still open.

`src/db/seed.ts` no longer installs sample data on its own. It removes the sample collection that older builds installed, once (`removeSampleItems`), without marking samples dismissed; `repositories/sampleCurrency.ts` repairs the prices of those older rows.

Sample items are the one thing the owner can load on purpose (Load sample items, on the empty home screen). `domain/assets/sampleItems.ts` defines them (four personal items dated from today) and `isSampleId`, and `repositories/sampleItems.ts` writes them. Their ids start `seed-`, which is what keeps them out of sync (the workspace and change triggers skip that prefix), out of the free allowance (`starterItemCount`) and visible to every account. The other exclusions are explicit and each has a test: CSV export (`services/export/exportService.ts`), the cloud backup (`services/backup/snapshot.ts`), reminders (`features/reminders/reminderPlan.ts`) and recall checks (`features/recalls/recallMonitor.ts`). Anything that totals, ranks or reports on what the owner has (Coverage, Recalls, the tax summary, the export sheet) reads `useOwnAssets` (`listOwnAssets`), which leaves samples out. The home list reads `useAssets`. While that list has no real item, `portfolioForHome` (`features/assets/logic/samplePreview.ts`) draws the cost basis and the category chart from the samples and the line under the figure says `Sample preview · Based on sample purchase cost`. Saving a real item (`dismissSamples` from `createAsset`) or Remove samples (`dismissSamples`) deletes them and sets `pref.samples_dismissed`, so a reload, a sign-in, a sync or a restore (`enforceSampleDismissal`) does not bring them back. The figure is the owner's from then on. An empty vault can load them again only when the owner asks. The holdings screen (`app/value.tsx`) follows the same preview. Samples stay out of the free allowance, sync, backup, CSV and PDF export, and the tax summary. An older sample row with no studio photo is replaced on open (`upgradeSampleItems`). The count above the list says "Preview" during that preview and the owner's own count after it.

## Features worth knowing

| Feature | Entry points |
| --- | --- |
| Proof Passport score | `features/assets/logic/proofScore.ts`: weighted checklist (receipt, serial, warranty card, photo, provider, manual) and the next best step. |
| Warranty claim email | `features/assets/logic/claimEmail.ts` builds the recipients, subject and body; `services/claimEmailService.ts` attaches the files and hands it to the mail app, or to the share sheet when no mail app is set up. |
| Verifiable dossier | `services/dossier/`: HTML to PDF with a SHA-256 over the content and a QR link. Verification is local to the device that produced it. On an item, Record pack (`features/assets/detail/RecordPack.tsx`) makes that PDF for an insurer or a buyer. The cover says which, and that it is not proof of ownership. |
| Reminders | `features/reminders/`: `reminderPlan.ts` decides what to schedule (pure), `scheduler.ts` talks to `expo-notifications`, `ReminderSync.tsx` keeps them in step with the data. At most 60 are scheduled because iOS keeps 64. |
| CSV export and import | `lib/csv.ts` (RFC 4180, formula-injection guard), `features/settings/collectionCsv.ts` and `collectionImport.ts`. Import skips rows already present (same name, serial, purchase date). |
| Photo size | `features/media/capture.ts` scales pictures to 2048px on the long edge before they are stored. |
| Scanning | `features/scan/routeScan.ts` decides what a scanned code is; `scanResolution.ts` (with `scanTypes.ts`, `scanFields.ts`, `scanPage.ts` and `scanForm.ts`) and `scanVerdict.ts` turn it into a product and a safe-to-trust answer. QR contents are read by `qrPayload.ts` (with `qrFields.ts`, `qrValues.ts` and `qrDisplay.ts`). |
| Step 5 autofill | `features/capture/autofill/`: `plateFacts.ts` reads a rating plate's text and `productFacts.ts` reads a product page's title, OpenGraph tags and schema.org Product. Both run on the phone, with no AI service. `applyItemFacts.ts` records where each automatic value came from: the owner's edits > rating plate > product page > barcode lookup, item photo or receipt > category hint. A stronger source replaces a weaker automatic value, never an edited one. `fieldGuards.ts` keeps shop names out of Brand, and only a labelled serial on a plate fills Serial. |
| Vault privacy | `domain/vault/vaultPrivacy.ts` decides what is a Vault item (filed as Collectible / Luxury, or a luxury category). `db/vaultSession.ts` holds two separate locks, Documents (the Vault tab) and Luxury, each with its own timer, in memory only. `db/hooks.ts` leaves Luxury items out while Luxury is locked; only the headline cost basis still counts them. Unlocking allows viewing. `repositories/vaultAccess.ts` refuses a change unless the item was opened from the Luxury tab (`beginVaultEditing`), and `canEditItem` hides the controls to match, and `VaultItemGate` covers every route that opens one item. Sync, backup and reminders read everything, and notifications never name a Vault item. |
| Marketplace listings | `features/assets/resale/listing/`: `platforms.ts` holds the marketplaces and their choices, and `defaults.ts`, `copy.ts`, `gaps.ts`, `photos.ts` and `saved.ts` build, check and restore each listing. |
| Live product search | `features/add/useProductSearch.ts` and `features/catalog/online/products.ts` call the `lookup-product` (typed names) and `product-lookup` (barcodes) edge functions first, then search directly from the phone with `services/productCatalogSearch.ts`. |
| Sync and households | `services/sync/` (engine, change set, media plan, status) and `services/household/` (invites, cache). |
| Backup and sync status | One place: the Sync and backup section of Settings (`features/settings/BackupControls.tsx`), right under Account. `services/backup/backupCopy.ts` (`describeBackupLine`, pure, tested) writes its single status line, so it never says "backed up" and "no backup yet" together. `backupStatus.ts` is the shared last-backup store and `backupController.ts` refreshes it and runs "Back up now". Home and the top of Settings carry no second copy of it. A backup holds each item's cover photo, extra photos, receipts, warranty cards, insurance papers and manuals. Images are compressed to a 1600px JPEG before upload. Restore writes those rows back as ordinary items on the phone. A backup made before photos were included leaves a photo already on the phone in place. |
| Free items | `STARTER_ITEM_LIMIT` (`domain/subscription/tiers.ts`, 15) free items. `db/repositories/starterItems.ts` counts live items in the vault on screen: not samples, not the Bin, not another account's hidden rows, and not tombstones. An empty vault is zero. There is no stored lifetime counter. `features/subscription/planGate.ts` (`allowanceReached`) decides, `useAddGate` applies it when the item form is saved (the form itself is never blocked, so a scan can be filled in first) and the warning on Add item uses that same decision, when an item is restored from the Bin, and `importService` applies it to a spreadsheet import (the result offers "Choose a plan" through `openPlanChooser`). Plan cards (`tiers.ts`, shown by `planIncludes` too) only list what a plan actually holds back. |
| Receipt import | `app/receipt/import.tsx` and `features/receipts/`: a photo or PDF starts an item. Images are read with the existing receipt parser. A PDF is read only when its words are stored as plain text. Whatever is found (store, date, total, tax) is confirmed on the item form, and the file is kept as the receipt. |
| Quick Save | `features/assets/form/quickSave.ts` (pure, tested) fills the later steps' defaults for an item a scan or an online search has already named and filed, so `AssetWizard` can save it from the first two steps. `QuickSaveBar` lets the owner pick how it is filed (Personal, Work, School / Kids, Collectible; a Commercial plan has only Work) before saving. The price is left at 0 and asked for on the setup screen straight after (`app/asset/setup/[id].tsx`, "What you paid"); confirming the purchase date moves a standard-term warranty with it (`domain/assets/warranty.ts`, applied by `updatePurchaseDetails`), so an item bought last year does not keep a first year that starts today. |
| Tax year | `domain/tax/taxYear.ts` names the tax year a purchase date falls in for the owner's country (1 Jul to 30 Jun in Australia, 6 Apr in the UK, 1 Apr in New Zealand and India, 1 Mar in South Africa, otherwise the calendar year). The tax summary offers it as a filter when more than one year holds something claimable, and the CSV says which dates it covers. It labels a list of purchases by date; it never decides what can be claimed. |
| First-run tour | `features/onboarding/IntroScreen.tsx` (three slides from `welcomeSteps.ts`) is shown once, before sign-in, by `app/(auth)/welcome.tsx`; the "seen" flag is `value_tour_seen` in `app_meta`. The first slide draws a receipt and names the store, date and total. The third draws a record pack for an insurer or a buyer and says a free account can back up the photos and papers. A Residential account finishes setup on the account-type step (`finishSetupWithCurrentPlan`) and starts with `STARTER_ITEM_LIMIT` free items; the plan page is Commercial only. |
| After the first save | `KeptWithItem` on `app/asset/setup/[id].tsx` shows once (`kept_note_seen`): the record pack is on the item, and Back up now in Settings includes the photos, receipts and warranties. |
| Store rating | `features/review/` decides (pure: first successful export, or the third item with a receipt, once ever) and `services/review/storeReview.ts` calls `expo-store-review`, skipping quietly where it is unavailable. |

## Design system

`src/core/theme/palettes.ts` defines Brass & Ink (dark) and Ivory Paper (light). Brass is the only accent. Red is reserved for danger and never used for value changes. Values show purchase cost, not an invented market price.

## Testing and CI

`npm run check` runs `tsc --noEmit` (strict, plus `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns` and `noFallthroughCasesInSwitch`), ESLint with zero warnings allowed (including `no-floating-promises` and `no-misused-promises`), the unit tests and the architecture check. `.github/workflows/ci.yml` runs the same plus an Android export.

Not covered by automated tests: anything that needs a device (camera, biometrics, notifications, PDF rendering, haptics, animation).
