// Rate limits for the API, counted in D1 so every isolate and every request
// sees the same number. Fixed windows: cheap, and impossible to reset by
// clearing cookies. If the table is missing the API stays open rather than
// breaking, because a limiter must never be the reason the site is down.
//
// Keys look like `read:<ip>`, `publish:user:<sub>`, `publish:day:<sub>`.

const STALE_MS = 2 * 24 * 60 * 60 * 1000

/** Count one hit. Returns { ok, retryAfter } with retryAfter in seconds. */
export async function takeToken(env, bucket, limit, windowMs) {
  if (!env.DB) return { ok: true }
  const now = Date.now()
  const start = now - (now % windowMs)

  try {
    const row = await env.DB.prepare(
      `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN window_start = ? THEN count + 1 ELSE 1 END,
         window_start = ?
       RETURNING count`,
    )
      .bind(bucket, start, start, start)
      .first()

    const count = typeof row?.count === 'number' ? row.count : 1

    // Rows only matter for their window; drop the rest now and then.
    if (count === 1) {
      await env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?')
        .bind(now - STALE_MS)
        .run()
        .catch(() => {})
    }

    if (count <= limit) return { ok: true, remaining: limit - count }
    return { ok: false, retryAfter: Math.max(1, Math.ceil((start + windowMs - now) / 1000)) }
  } catch (error) {
    console.error('ratelimit:', error instanceof Error ? error.message : error)
    return { ok: true }
  }
}

/** Check several buckets; the first one over its limit decides. */
export async function rateLimit(env, checks) {
  for (const check of checks) {
    const result = await takeToken(env, check.bucket, check.limit, check.windowMs)
    if (!result.ok) return result
  }
  return { ok: true }
}

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

/** The visitor's address, for the buckets that are not tied to an account. */
export function clientIp(request) {
  return request.headers.get('cf-connecting-ip') ?? 'local'
}
