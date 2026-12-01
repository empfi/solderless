# Solderless

An Arduino Uno and breadboard simulator in the browser: write a sketch, wire
parts to the board, and watch the circuit run. Boards are kept on the device,
and can be published to a public gallery.

Live at [solderless.pages.dev](https://solderless.pages.dev).

## Run locally

```sh
bun install
bun run db:migrate   # first time: create the local D1 tables
bun run dev          # app on http://127.0.0.1:5173
bun run api          # gallery API on http://127.0.0.1:8787, proxied at /api
```

Copy `.env.example` to `.env.local` and fill in your Clerk keys; the simulator
works without them, sign-in and the gallery do not.

## Deploy to Cloudflare Pages

One-time setup:

```sh
bunx wrangler login
bunx wrangler pages project create solderless --production-branch master
bunx wrangler d1 create solderless      # put the id in wrangler.jsonc and wrangler.pages.jsonc
bun run db:migrate:remote
bunx wrangler pages secret put CLERK_PUBLISHABLE_KEY --project-name solderless
```

Then, for every release:

```sh
bun run deploy    # typecheck, build, upload dist/ with its Functions
```

`wrangler.pages.jsonc` declares the Pages project (D1 binding included);
`scripts/deploy-pages.mjs` points `wrangler pages deploy` at it, because
wrangler only reads `wrangler.jsonc` by default. The build embeds
`VITE_CLERK_PUBLISHABLE_KEY`, so set it to the production key before deploying.

The API runs as a Pages Function in `functions/`, sharing its code with the
Worker used in development (`worker/`).

## Checks

```sh
bun run typecheck
bun run build
```
