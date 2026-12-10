# Switching on accounts, backup and subscriptions

Regista is finished on the app side. Each service below turns on by itself once its keys exist; until then the
matching feature explains it is not switched on and the rest of the app works normally. Nothing here has been
tested against a live project yet, so run the checks at the end of each section.

All keys go in `.env` for local runs (copy `.env.example`) and in EAS environment variables for cloud builds
(`npx eas-cli@latest env:create`). Only public keys are used by the app. Never put a Supabase `service_role` key,
a Stripe secret key or an Apple private key in the app or in `.env`.

## 1. Supabase (accounts and cloud backup)

1. Create a project at supabase.com. Copy **Project URL** and the **publishable key** (Project settings > API) into
   `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY`.
2. SQL Editor: run `supabase/migrations/0001_backup_bucket.sql`. It creates the private `gearos-backups` bucket and
   limits each person to their own folder.
3. Deploy the delete-account function (the App Store requires in-app account deletion):
   ```
   npx supabase login
   npx supabase link --project-ref <your project ref>
   npx supabase functions deploy delete-account
   ```
4. Authentication > URL Configuration: add these redirect URLs
   - `regista://auth/callback` (installed builds)
   - `exp://**` (Expo Go while testing)
5. Authentication > Providers:
   - **Email**: on. Keep "Confirm email" on for production.
   - **Google**: create an OAuth client (Web application) in Google Cloud Console, add the callback URL Supabase
     shows you, paste the client id and secret into Supabase.
   - **Apple**: see section 3.
6. Authentication > SMTP Settings: Supabase's built-in email is heavily rate limited. For real use add an SMTP
   provider (Resend, Postmark, or a Gmail/Workspace app password). Without it, confirmation emails will stall.

Check: create an account in the app, back up from Settings, delete the app's data, sign in again and restore.

## 2. RevenueCat (subscriptions)

Subscriptions on iOS and Android must use the stores' own billing. RevenueCat wraps both. **Stripe cannot be used
for in-app digital subscriptions on mobile** (App Store and Google Play rules), so it is not wired in. Use Stripe
only for something sold outside the app, for example a website.

1. Create a RevenueCat project, then add an iOS app and an Android app. Copy each public SDK key into
   `EXPO_PUBLIC_REVENUECAT_IOS_KEY` and `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`.
2. In App Store Connect and Play Console create four **monthly auto-renewing subscriptions** with exactly these
   product ids (they are in `src/services/purchases/entitlements.ts`):

   | Plan | Product id | RevenueCat entitlement id |
   | --- | --- | --- |
   | Residential Solo | `regista_vault_monthly` | `residential_solo` |
   | Residential Duo | `regista_vault_residential_duo` | `residential_duo` |
   | Commercial Solo | `regista_vault_industrial_solo` | `industrial_solo` |
   | Commercial Fleet | `regista_vault_industrial_fleet` | `industrial_fleet` |

   These are the product ids already created in App Store Connect, Play Console, and RevenueCat. The app matches
   a purchase on the product id, and on Google it ignores the `:base-plan` suffix. The names people see can be
   Commercial Solo and Commercial Fleet. The entitlement ids stay `industrial_solo` and `industrial_fleet`.

3. In RevenueCat import the products, create the four entitlements above, attach each product to its entitlement,
   and put all four products in one offering marked **current**.
4. Purchases need a development or production build. They do not run in Expo Go.

Check: with a sandbox tester, buy a plan, see it in Settings > Plans, then "Restore purchases" on a second install.

## 3. Apple

- Apple Developer account, App ID `com.regista.vault` with the **Sign in with Apple** capability. EAS adds it from
  `app.json` (`usesAppleSignIn`) when it builds.
- Sign in with Apple is required by the App Store because the app also offers Google sign in.
- Supabase > Providers > Apple: add the bundle id `com.regista.vault` under authorized client ids.
- Native sign in works in a development or production build, not in Expo Go.

## 4. Google Play

- Create the app in Play Console with package `com.regista.vault`, upload the first build (internal testing) so
  subscriptions can be created, then link the Play service account in RevenueCat.

## Product lookup (live search on the Add screen)

The Add screen works without this: it falls back to calling UPCitemdb's free trial straight from the phone, which
allows about 100 searches a day and no more. The `product-lookup` Edge Function removes that ceiling by caching
every answer in Supabase, so a product anyone has looked up once is instant afterwards.

1. Run `supabase/migrations/0002_product_cache.sql` (SQL Editor, or `supabase db push`). The table has row level
   security on and no policies, so only the function can touch it.
2. Deploy: `supabase functions deploy product-lookup`.
3. Optional, for a higher daily limit and better results: buy a UPCitemdb plan and run
   `supabase secrets set UPCITEMDB_USER_KEY=<your key>`. The key stays on the server.
4. Nothing to set in the app. When `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` are set, it uses the
   function first and the direct lookup only if the function cannot answer.

To add a provider, write a function that returns `Product[]` in `supabase/functions/product-lookup/index.ts` and put
it in the list in `ask(...)`. Check a provider's terms before caching its data; this is why no marketplace listing
API is wired in.

## Recall feed (worldwide Recall Watch)

Recall Watch works without this: the phone reads the US CPSC, Australian ACCC and UK OPSS lists itself. The
`recall-feed` Edge Function adds the OECD GlobalRecalls portal (40+ countries), EU Safety Gate, Health Canada and NZ
Product Safety, and serves every agency as one cached list. Only public notices pass through it; the request carries
nothing about anyone's items.

1. Run `supabase/migrations/0011_recall_cache.sql` (SQL Editor, or `supabase db push`). Without it the function still
   answers, but fetches every agency on every request.
2. Deploy: `supabase functions deploy recall-feed`.
3. Nothing to set in the app. Background checks (`expo-background-fetch`) and alert notifications need a development or
   store build; Expo Go runs the foreground check only.

## Support inbox (Settings > Contact support)

No support email address is kept in the app. A message is saved to the `support_requests` table (with a reference
such as RG-1042, rate limits and the app version, platform, OS and account id), and the `notify-support` Edge
Function emails it to your inbox. The sender's address is the email's Reply-To, so pressing Reply writes to them.

1. Run `supabase/migrations/0014_support_requests.sql` (SQL Editor, or `supabase db push`).
2. Create a [Resend](https://resend.com) account and an API key. Without a verified domain Resend sends from its test
   address and only to the address you signed up with, which is enough to start. To also send the person a receipt
   with their reference, verify a domain and set `RESEND_FROM` to an address on it.
3. Set the secrets (use a long random value for the webhook secret):
   `supabase secrets set RESEND_API_KEY=... SUPPORT_INBOX=you@example.com SUPPORT_WEBHOOK_SECRET=...`
   and, once you have a verified domain, `RESEND_FROM="Regista Support <support@your-domain>"`.
4. Deploy: `supabase functions deploy notify-support --no-verify-jwt`.
5. Dashboard > Database > Webhooks > Create: table `support_requests`, event Insert, type Supabase Edge Functions,
   function `notify-support`, and an HTTP header `x-webhook-secret` with the same secret.
6. Send a test message from the app. It should arrive in the inbox within seconds.

Messages that never reached the inbox (a failed send, or the webhook was off) stay in the table with no
`notified_at`; `notify_error` says why. Find them with:

```sql
select ticket_no, created_at, reply_email, notify_error
from public.support_requests where notified_at is null order by created_at;
```

Set `status` to `answered` or `closed` on a row as you work through them. For a real support address, use a shared
mailbox on your own domain (for example support@your-domain) as `SUPPORT_INBOX` rather than a personal one.

## 5. Before submitting

- The privacy policy and terms open inside the app (`src/features/legal`). Both stores also want a public privacy
  policy URL for the listing: publish `public/privacy.html`, which carries the same sentences.
- Set up the support inbox (the "Support inbox" section above).
- Replace the template icon and splash artwork in `assets/images` (they are still the Expo defaults).
- Build with `npx eas-cli@latest build --profile development --platform all` to test Apple sign in and purchases,
  then `--profile production`.
