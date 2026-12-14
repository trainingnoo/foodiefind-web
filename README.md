# FoodieFind Web (PWA) — starter launch build

A mobile-first React website with installable PWA shell. It is designed to be deployed without App Store or Google Play publication.

## What's included
- Responsive dark premium interface
- Swipe-style discovery via pass/like controls
- Restaurant search and cuisine/price/rating filters
- Explore, saved, profile and FoodieFind+ screens
- Local-device persistence for saved/liked demo restaurants
- Browser geolocation permission flow
- PWA manifest, icon and basic service worker
- Supabase PostgreSQL schema starter with row-level security policies

## Important current limitations
- Restaurant records are fictional demonstration entries, not verified businesses.
- Saved/liked data is stored only in the current browser/device.
- Explore map is a placeholder; no map provider is connected.
- Supabase schema is provided but no project credentials or live backend are connected.
- FoodieFind+ is a pricing preview only. No trial is activated and no payment is collected.
- Do not use client-side code to set subscription status. Implement payment checkout and signed webhooks in a trusted server function before charging users.
- Images are loaded from Unsplash URLs and require internet access.

## Run locally
1. Install Node.js LTS on your laptop: https://nodejs.org/
2. Extract this ZIP and open the `foodiefind-web` folder in VS Code.
3. In a terminal, run:
   ```bash
   npm install
   npm run dev
   ```
4. Open the local URL shown by Vite (usually http://localhost:5173).
5. For a production build, run `npm run build`. Output is in `dist/`.

## Deploy on Cloudflare Pages (free static hosting option)
1. Create a GitHub account and a new repository.
2. Upload/push the contents of this folder to that repository.
3. Sign in to https://dash.cloudflare.com/ and open **Workers & Pages → Create → Pages → Connect to Git**.
4. Select the repository. Framework preset: **Vite**. Build command: `npm run build`. Build output directory: `dist`.
5. Deploy. Cloudflare provides a `*.pages.dev` address; a custom domain is optional.
6. Check Cloudflare's current plan terms, usage limits and any applicable business/commercial-use conditions before accepting payments or operating at scale. Do not assume all free tiers permit every commercial use.

Note: Vercel Hobby is restricted to personal/non-commercial use under its terms, so it is not the recommended free host for a revenue-generating FoodieFind deployment. See https://vercel.com/legal/terms and https://developers.cloudflare.com/pages/platform/limits/.

## Supabase next step
1. Create a Supabase project: https://supabase.com/
2. Open SQL Editor and run `supabase/schema.sql`.
3. Add Supabase client integration using environment variables from `.env.example` (never commit secrets).
4. Replace the demo restaurant array with a query to `restaurants`.
5. Implement auth, server-side authorization and storage policies before real users.

## Monetisation plan (not active yet)
- FoodieFind+ proposed price: US$3.99/month or US$29.99/year, with a proposed 7-day trial.
- Restaurant sponsored placements and business subscriptions.
- For web subscriptions, use a payment provider available to your business country. Implement server-created checkout sessions, signed webhook verification, cancellation and refund handling. Do not store card details yourself.
- Confirm tax, consumer-protection, privacy and recurring-payment requirements for each launch country.

## Before public launch
- Replace all fictional listings with licensed/verified restaurant data.
- Add real map and geocoding provider with terms-compliant usage.
- Add Supabase auth and persistent user data; review RLS policies.
- Add privacy policy, terms, cookie/analytics disclosures and account deletion.
- Add payment checkout and webhook-based entitlement management.
- Test mobile Safari/Chrome, accessibility, performance, offline behavior and security.
