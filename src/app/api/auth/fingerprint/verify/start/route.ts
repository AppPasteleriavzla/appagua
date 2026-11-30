import { NextRequest, NextResponse } from 'next/server'
import { createAuthenticationOptions } from '@/lib/webauthn'

// POST: start fingerprint verification. Body: { username?: string }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const username = body?.username ? String(body.username).trim().toLowerCase() : undefined

    const options = await createAuthenticationOptions(username)
    return NextResponse.json(options)
  } catch (e) {
    console.error('[fingerprint/verify/start] error', e)
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Error al iniciar verificación' },
      { status: 500 },
    )
  }
}
