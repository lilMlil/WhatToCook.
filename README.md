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
then run the Pages workflow again. GitHub Actions uses the project’s .env as a
fallback when the variables are empty. Use the publishable key only.

In Authentication → Providers → Email, enable Email. If Confirm email is
enabled, each new user must confirm their address before signing in.

Supabase stores the account, profile and photo. When signed in, the pantry,
favorites, meal plan, shopping check marks, prices, activity, purchase history
and local profile name are also saved to the account. Device-only settings
and manual shopping entries stay on the device. Reset clears the device copy
and leaves the account copy available for recovery.
