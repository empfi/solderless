// `wrangler pages deploy` only reads ./wrangler.jsonc, so the Pages settings
// live in wrangler.pages.jsonc and this points wrangler at them for one deploy.
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

// The key is baked into the build, so this is what the deployed site will use.
const bundled = readdirSync('dist/assets')
  .filter((name) => name.endsWith('.js'))
  .map((name) => readFileSync(`dist/assets/${name}`, 'utf8'))
  .join('')
const keys = bundled.match(/pk_(?:test|live)_[\w+/=-]{20,}/g) ?? []
if (!keys.some((key) => key.startsWith('pk_live_'))) {
  console.warn(
    '\nThis build uses a development Clerk key, so sign-in will run in Clerk\n' +
      'development mode. Set VITE_CLERK_PUBLISHABLE_KEY=pk_live_... in\n' +
      '.env.production, then deploy again.\n',
  )
}

const redirect = '.wrangler/deploy/config.json'
// The folder outlives the redirect, and Bun throws EEXIST if it is already there.
if (!existsSync('.wrangler/deploy')) mkdirSync('.wrangler/deploy', { recursive: true })
writeFileSync(redirect, JSON.stringify({ configPath: '../../wrangler.pages.jsonc' }))

try {
  execSync('bunx wrangler pages deploy dist --project-name solderless --branch master', {
    stdio: 'inherit',
  })
} finally {
  rmSync(redirect, { force: true })
}
