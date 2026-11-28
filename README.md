# WhatToCook.
The app focuses on budget and waste reduction.

## First MVP

An Expo app for iOS, Android and web. It opens in Latvian by default. The settings
button at the top switches between Latvian, English, Russian and French, and
between light and dark themes. Add a product to the pantry, choose a recipe and
serving count, then open the combined shopping list.
Tick the products you bought and move them into the pantry in one step.

The app contains 24 starter recipes. Prices are illustrative EUR estimates for
the quantity needed, so actual checkout prices may differ. For an ingredient entered
without a quantity, the app assumes there is enough. Pantry, favorites, shopping
and usage history are stored on the device. Export and deletion are available
under Profile → My data. A local profile can have a nickname and a food-themed
avatar, with shortcuts to favorites and settings.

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
