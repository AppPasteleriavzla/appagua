import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/session'
import { verifyAuthentication } from '@/lib/webauthn'
import { logAction } from '@/lib/audit'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const response = body?.response
    const expectedUsername = body?.username ? String(body.username).trim().toLowerCase() : undefined

    if (!response) {
      return NextResponse.json({ error: 'Falta la respuesta biométrica' }, { status: 400 })
    }

    const result = await verifyAuthentication(response, expectedUsername)
    if (!result.verified) {
      return NextResponse.json({ error: 'Huella no reconocida' }, { status: 401 })
    }

    // Only allow fingerprint login for propietario and admin_limitado (per requirements)
    if (result.role !== 'propietario' && result.role !== 'admin_limitado') {
      return NextResponse.json(
        { error: 'La autenticación por huella no está habilitada para este rol' },
        { status: 403 },
      )
    }

    const user = await db.user.findUnique({ where: { id: result.userId } })
    if (!user || !user.active) {
      return NextResponse.json({ error: 'Usuario inactivo' }, { status: 403 })
    }

    const session = await getSession()
    session.userId = user.id
    session.role = user.role as typeof session.role
    session.username = user.username
    session.displayName = user.displayName
    session.loginMethod = 'fingerprint'
    session.loggedInAt = Date.now()
    await session.save()

    await logAction({
      ctx: { userId: user.id, userName: user.displayName, userRole: user.role },
      action: 'login',
      targetType: 'session',
      targetId: user.id,
      after: { username: user.username, method: 'fingerprint' },
    })

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        loginMethod: 'fingerprint',
      },
    })
  } catch (e) {
    console.error('[fingerprint/verify/finish] error', e)
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Error al verificar huella' },
      { status: 500 },
    )
  }
}
