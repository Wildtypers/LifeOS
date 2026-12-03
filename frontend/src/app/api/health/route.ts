export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'no-store' }

function unavailable() {
  return Response.json({ status: 'unavailable' }, { status: 503, headers })
}

export async function GET() {
  const backendUrl = process.env.BACKEND_URL
  if (!backendUrl) return unavailable()

  try {
    const response = await fetch(new URL('health', backendUrl), {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return unavailable()

    const health: { status?: string } | null = await response.json()
    return health?.status === 'ok' ? Response.json({ status: 'ok' }, { headers }) : unavailable()
  } catch {
    return unavailable()
  }
}
