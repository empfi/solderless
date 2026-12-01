# Solderless

An Arduino Uno and breadboard simulator in the browser: write a sketch, wire
parts to the board, and watch the circuit run. Boards are kept on the device,
and can be published to a public gallery.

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

```sh
bunx wrangler login
bunx wrangler d1 create solderless      # once; copy the id into wrangler.jsonc
bun run db:migrate:remote
bunx wrangler pages project create solderless --production-branch master
bun run deploy                          # typecheck, build, upload dist/
```

Then, in the Pages project settings:

- **D1 binding**: `DB` -> the `solderless` database.
- **Variables**: `CLERK_PUBLISHABLE_KEY` (`pk_live_...`) for the API.
- **Build variable** (only if Pages builds instead of `bun run deploy`):
  `VITE_CLERK_PUBLISHABLE_KEY`.

The API runs as a Pages Function in `functions/api/`, sharing its code with the
Worker used in development (`worker/`).

## Checks

```sh
bun run typecheck
bun run build
```
