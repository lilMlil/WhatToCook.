# WhatToCook.
The app focuses on budget and waste reduction.

## First MVP

An Expo app for iOS, Android and web. It opens in Latvian by default. The settings
button at the top switches between Latvian, English, Russian and French, and
between light and dark themes. Add a product to the pantry, choose a recipe and
serving count, then open the combined shopping list.
Tick the products you bought and move them into the pantry in one step.

The app contains 140 recipes and 94 supported ingredients. Prices are illustrative EUR estimates for
the quantity needed, so actual checkout prices may differ. For an ingredient entered
without a quantity, the app assumes there is enough. Pantry, favorites, shopping
and usage history are stored on the device and synced to the account when signed in. Export and local reset are available
under Profile → My data. The profile links to favorites and supports an account name and photo when
Supabase is configured.

## Run locally

Requires Node.js 20.19 or later.

```sh
npm ci
npm start
npm run build
```

Use Expo Go to open the project on a compatible phone or press `w` for the web
preview. The build command exports JavaScript bundles for iOS, Android and web.

## Pilot

Recruit 20–30 participants and ask them to add their current pantry, plan a meal
and use the shopping list. With consent, record each participant's first-use date
and whether they used the app again during days 7–13. Report the number who
returned and the percentage of the original cohort. This version has no automatic
analytics. Store participants' contact details separately from their responses.

## Install the Android APK from GitHub

1. For accounts and sync, add the repository secrets `EXPO_PUBLIC_SUPABASE_URL`
   and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` under **Settings → Secrets and
   variables → Actions → Secrets**. Use the project URL and publishable key only.
   With either value missing, the APK works with data stored on the device.
2. Open **Actions → Build Android APK → Run workflow** and select `main`.
   Pushes to `main` also start a build.
3. Open the successful run and download **WhatToCook-debug-apk** under
   **Artifacts**. Extract the ZIP and open `app-debug.apk` on your Android phone.
   If Android asks, allow installs from the app that opens this trusted file.
   The download stays available for 14 days.

The APK includes the app bundle and uses Android's standard debug signature.
For Google Play, prepare a signed production Android App Bundle separately.
For custom artwork, use a 1024×1024 PNG at `assets/icon.png`. The current
`src/assets/icon.png` also works. Without either file, Expo uses its default icon.

## Optional iOS preview

iOS installation needs signing and a paid Apple Developer membership
(usually USD 99 per year). Link the repository to an Expo EAS project first,
register the intended test iPhones, and set up the Apple signing credentials
and an internal distribution profile in EAS before using the workflow.
Add an Expo access token from expo.dev as the repository secret `EXPO_TOKEN`.
If the build needs accounts and sync, configure the same two public Supabase
variables in the EAS build environment. Run **Actions → Build iOS preview with
EAS → Run workflow** manually and use the install link from the EAS build.
The separately defined `production` profile is for future store builds.

## GitHub Pages

In the repository, open **Settings → Pages** and select **GitHub Actions**
as the source. Then open **Actions**, select **Deploy WhatToCook to GitHub
Pages**, and run it from `main`. Later pushes to `main` publish automatically.
The deployment job shows the public app URL.

## Accounts and profile photos

Create a Supabase project for WhatToCook and run [supabase/profiles.sql](supabase/profiles.sql)
in its SQL Editor. Under Authentication → URL Configuration, set the Site URL to
`https://lilmlil.github.io/WhatToCook./`. Allow your Expo web preview address in
Redirect URLs if you want to test email confirmation locally.

Copy `.env.example` to `.env`, set the project URL and the publishable
`sb_publishable_` key, and restart Expo. For GitHub Pages, add both variables
with the same names in Settings → Secrets and variables → Actions → Variables,
then run the Pages workflow again. Pages can also use the Android workflow's
repository secrets when the Variables are absent. With neither source configured,
the site still builds, and accounts and sync are unavailable. Use the publishable key only.

In Authentication → Providers → Email, enable Email. If Confirm email is
enabled, each new user must confirm their address before signing in.

Supabase stores the account, profile and photo. When signed in, the pantry,
favorites, meal plan, shopping check marks, prices, activity, purchase history
and local profile name are also saved to the account. Device-only settings
and manual shopping entries stay on the device. Reset clears the device copy
and leaves the account copy available for recovery.
