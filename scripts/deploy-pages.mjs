// `wrangler pages deploy` only reads ./wrangler.jsonc, so the Pages settings
// live in wrangler.pages.jsonc and this points wrangler at them for one deploy.
import { execSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'

const redirect = '.wrangler/deploy/config.json'
mkdirSync('.wrangler/deploy', { recursive: true })
writeFileSync(redirect, JSON.stringify({ configPath: '../../wrangler.pages.jsonc' }))

try {
  execSync('bunx wrangler pages deploy dist --project-name solderless --branch master', {
    stdio: 'inherit',
  })
} finally {
  rmSync(redirect, { force: true })
}
