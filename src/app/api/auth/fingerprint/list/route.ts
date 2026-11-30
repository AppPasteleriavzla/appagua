import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'
import { listUserCredentials } from '@/lib/webauthn'

// GET: list the current user's registered fingerprints
export async function GET() {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }
  const creds = await listUserCredentials(user.id)
  return NextResponse.json({ credentials: creds })
}
