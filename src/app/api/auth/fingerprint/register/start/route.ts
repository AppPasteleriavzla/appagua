import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/session'
import { createRegistrationOptions } from '@/lib/webauthn'

// POST: start fingerprint registration. Requires an authenticated user (the propietario registers their own fingerprint, or admin registers their own).
export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session.userId) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
    }

    // Allow registration only for propietario and admin_limitado (per requirements)
    if (session.role !== 'propietario' && session.role !== 'admin_limitado') {
      return NextResponse.json(
        { error: 'Solo el propietario y el admin limitado pueden registrar huella' },
        { status: 403 },
      )
    }

    const user = await db.user.findUnique({ where: { id: session.userId } })
    if (!user) {
      return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })
    }

    const options = await createRegistrationOptions(user.id, user.username)
    return NextResponse.json(options)
  } catch (e) {
    console.error('[fingerprint/register/start] error', e)
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Error al iniciar registro' },
      { status: 500 },
    )
  }
}
