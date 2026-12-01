// Verifying a Clerk session token without a server SDK.
//
// A Clerk session token is an RS256 JWT, so all this needs is the public key
// set the instance publishes: fetch it once, keep it for an hour, then check
// the signature and the time claims.

let cache = { host: '', keys: [], at: 0 }

/** pk_test_<base64 of the instance host plus "$"> - that host serves the keys. */
export function frontendApiFromKey(key) {
  const raw = key.replace(/^pk_(test|live)_/, '')
  const base64 = raw.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  return atob(padded).replace(/\$$/, '').trim()
}

function bytesOf(segment) {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  const text = atob(padded)
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i)
  return bytes
}

function jsonOf(segment) {
  return JSON.parse(new TextDecoder().decode(bytesOf(segment)))
}

async function keysFor(host) {
  const now = Date.now()
  if (cache.host === host && cache.keys.length > 0 && now - cache.at < 3_600_000) return cache.keys
  const response = await fetch(`https://${host}/.well-known/jwks.json`)
  if (!response.ok) throw new Error(`could not read the signing keys (${response.status})`)
  const body = await response.json()
  const keys = Array.isArray(body.keys) ? body.keys : []
  if (keys.length === 0) throw new Error('the instance published no signing keys')
  cache = { host, keys, at: now }
  return keys
}

/**
 * The session behind the request, or null when the token is missing, expired
 * or not signed by the instance. Throws only when the server itself is
 * misconfigured, which the caller reports as a 500.
 */
export async function sessionFrom(request, publishableKey) {
  if (!publishableKey) throw new Error('CLERK_PUBLISHABLE_KEY is not set')
  const header = request.headers.get('Authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) return null

  const [rawHead, rawPayload, rawSignature] = token.split('.')
  if (!rawHead || !rawPayload || !rawSignature) return null

  let head
  let claims
  try {
    head = jsonOf(rawHead)
    claims = jsonOf(rawPayload)
  } catch {
    return null
  }
  if (head.alg !== 'RS256') return null

  const keys = await keysFor(frontendApiFromKey(publishableKey))
  const jwk = keys.find((key) => key.kid === head.kid) ?? keys[0]
  if (!jwk) return null

  let verified = false
  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    verified = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      bytesOf(rawSignature),
      new TextEncoder().encode(`${rawHead}.${rawPayload}`),
    )
  } catch {
    return null
  }
  if (!verified) return null

  const now = Math.floor(Date.now() / 1000)
  if (typeof claims.exp === 'number' && claims.exp < now) return null
  if (typeof claims.nbf === 'number' && claims.nbf > now + 5) return null
  if (typeof claims.sub !== 'string' || claims.sub === '') return null

  return { userId: claims.sub }
}
