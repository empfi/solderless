// Responses every endpoint uses, so errors read the same wherever they start.

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

export function fail(status, error) {
  return json({ error }, status)
}

/** 429 with the wait in seconds, so the client can say how long it is. */
export function slowDown(retryAfter) {
  return new Response(
    JSON.stringify({ error: 'too many requests - wait a moment and try again' }),
    {
      status: 429,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'retry-after': String(retryAfter),
      },
    },
  )
}
