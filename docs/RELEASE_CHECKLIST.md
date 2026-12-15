# Release checklist

Items marked **name** wait for the final app name.

## Identity (name)

- [ ] Final app name and slug
- [ ] `app.json`: `name`, `slug`, `scheme`, `ios.bundleIdentifier`, `android.package` (`com.regista.vault`)
- [ ] Final app icon, adaptive icon and splash artwork (`assets/icon.png`, `adaptive-icon.png`, `splash.png`)
- [ ] Privacy policy: the in-app copy (`src/features/legal/privacyCopy.ts`) and the public page (`public/privacy.html`, the URL for the store listings) carry the same sentences and the same "last updated" date
- [ ] Support inbox: `supabase/migrations/0014_support_requests.sql` run, and a test message from Settings > Contact support arrives in `support_requests`
- [ ] Store listing: name, subtitle, description, screenshots

## Accounts (name)

- [ ] Apple Developer and Google Play Console accounts
- [ ] `eas init` to link the Expo project (adds `extra.eas.projectId`)
- [ ] Update `eas.json` submit profiles with real credentials

## Product

- [ ] Create the Supabase and RevenueCat projects and add the keys: see `BACKEND_SETUP.md` (the code is written; none of it has run against a live project)
- [ ] Sandbox-test a purchase, restore purchases, backup and restore, delete account (needs a development build, not Expo Go)
- [ ] Plan screen copy lists features that do not exist yet; trim it to what ships before charging for it
- [ ] Crash reporting (Sentry or similar)
- [ ] Replace the Honda sample photo and decide whether the sample collection ships

## Verified on a real device (none of this has been verified yet)

- [ ] Fresh install starts without the "database is locked" screen
- [ ] Brand visuals, count-up and chart animation, Vault unlock ceremony
- [ ] Haptics
- [ ] Reminders: turn on, permission prompt, a notification arrives, tapping it opens the item
- [ ] PDF dossier renders and shares; QR verification link opens
- [ ] CSV export opens in a spreadsheet; the same file imports back without duplicates
- [ ] Serial barcode scan fills the form field
- [ ] Large camera photo is stored at a sensible size
- [ ] Reduce Motion and larger text sizes
- [ ] Light and dark appearance

## Version numbers

Every new build gets the next version in `app.json` (`expo.version`), one step at a time: 1.0.2, then 1.0.3, then 1.0.4, and so on. Bump it before you start the build, and never reuse or lower a version.

Apple closes a version once it has been accepted, and then refuses any further build of it with "Invalid Pre-Release Train. The train version '1.0.1' is closed for new build submissions." Codemagic reads the version from `app.json` and picks the build number itself (one above the latest on TestFlight and Play), so the version is the only number to change by hand.

Last bumped: 1.0.5 (the trust update: first-run tour, one backup status, sample items kept out of totals, the free-items limit applied when an item is saved or restored, Quick Save with filing, price and warranty handled on the next screen, plan cards that list only paid features, account and plan copy that matches the 6-item limit, tax year filter, store rating prompt). Build 1.0.2 reached App Store Connect, and 1.0.5 has not been built yet, so it is the version for the next Codemagic build. After that build, start from 1.0.6.

When the free-items limit, the plan cards or what an account is needed for changes, change the privacy policy (`features/legal/privacyCopy.ts` and `public/privacy.html`), `public/delete-account.html`, the README and the Settings account row in the same commit.

The 1.0.5 build includes a native module (`expo-store-review`, added in 1.0.4), so it has to be a fresh Codemagic build, not an over-the-air update. The solid modal header cannot be checked on Windows: open "Attach proof & set up" and the other modals on an iPhone running iOS 26 before submitting.

## Build

```bash
npm run check
npx eas-cli@latest build --profile preview --platform android
```
