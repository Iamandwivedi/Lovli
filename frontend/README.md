# Lovli on the web

The site at `app.lovli.in` is three pages: a landing page at `/`, and Terms and Privacy at `/terms` and `/privacy`. Nobody signs in or gets replies here. The product is the mobile app in `mobile/`.

- `/terms` and `/privacy` must stay at exactly those addresses, because the mobile app opens them. Every other address goes to `/`.
- The pages load nothing from any other site: no analytics, no hosted fonts. Both fonts are bundled.
- The look follows the app's Ivory & Cobalt theme in `mobile/src/theme`.

Run it with `yarn install`, then `yarn start`. Build with `yarn build`. Vercel deploys every push to `main`.
