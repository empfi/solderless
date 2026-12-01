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

Copy `.env.example` to `.env.local` and fill in your Clerk keys, and put the
same key in `.dev.vars` for the API. The simulator works without them, sign-in
and the gallery do not.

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

A push to `master` deploys the same way: `.github/workflows/deploy.yml` runs it
on GitHub. Two repository secrets are needed, under Settings > Secrets and
variables > Actions:

- `CLOUDFLARE_API_TOKEN`, a token with the Cloudflare Pages permission (Edit).
- `VITE_CLERK_PUBLISHABLE_KEY`, because the cloud build has no `.env.production`.

`wrangler.pages.jsonc` declares the Pages project (D1 binding included);
`scripts/deploy-pages.mjs` points `wrangler pages deploy` at it, because
wrangler only reads `wrangler.jsonc` by default.

## Clerk keys: development and production

The two environments read different files, so a local build and a release build
never share a key:

| Build             | Key file           | Key        | Instance    |
| ----------------- | ------------------ | ---------- | ----------- |
| `bun run dev`     | `.env.local`       | `pk_test_` | development |
| `bun run deploy`  | `.env.production`  | `pk_live_` | production  |

So a release build only needs this file on the machine that deploys:

```sh
# .env.production
VITE_CLERK_PUBLISHABLE_KEY=pk_live_...
```

The API verifies session tokens with its own copy of the key, so the Pages
secret must hold the same production key:

```sh
bunx wrangler pages secret put CLERK_PUBLISHABLE_KEY --project-name solderless
bun run deploy
```

Both copies have to come from the same instance. A browser key from one
instance with a Worker key from another rejects every request with a 401, and a
`pk_test_` build keeps sign-in in Clerk's development mode (the label under the
sign-in form).

A production instance needs a domain you own, with a `clerk.` subdomain pointed
at Clerk, and its keys only work on that domain. Attach the domain to the Pages
project first, then create the production instance and set the keys above.

A `*.pages.dev` address cannot be the production domain: Clerk verifies the
domain through DNS records you add at your registrar, and `pages.dev` belongs to
Cloudflare. A production instance stays undeployed until those records exist,
so a `pk_live_` key deployed to `solderless.pages.dev` breaks sign-in
(`Production Keys are only allowed for domain ...`) instead of switching modes.
Until the site is on your own domain, keep the `pk_test_` key everywhere and
sign-in runs in development mode.

The API runs as a Pages Function in `functions/`, sharing its code with the
Worker used in development (`worker/`).

## Checks

```sh
bun run typecheck
bun run build
```
