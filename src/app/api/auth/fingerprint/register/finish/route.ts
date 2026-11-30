import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { verifyRegistration } from '@/lib/webauthn'
import { logAction } from '@/lib/audit'

export async function POST(req: NextRequest) {
  try {
    const session = await getSession()
    if (!session.userId) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
    }
    if (session.role !== 'propietario' && session.role !== 'admin_limitado') {
      return NextResponse.json(
        { error: 'Solo el propietario y el admin limitado pueden registrar huella' },
        { status: 403 },
      )
    }

    const body = await req.json()
    const response = body?.response
    if (!response) {
      return NextResponse.json({ error: 'Falta la respuesta biométrica' }, { status: 400 })
    }

    const result = await verifyRegistration(session.userId, response)

    if (result.verified) {
      await logAction({
        ctx: {
          userId: session.userId,
          userName: session.displayName || '—',
          userRole: session.role,
        },
        action: 'fingerprint.registrar',
        targetType: 'credential',
        targetId: result.credentialId,
        after: { registered: true },
      })
    }

    return NextResponse.json(result)
  } catch (e) {
    console.error('[fingerprint/register/finish] error', e)
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Error al verificar registro' },
      { status: 500 },
    )
  }
}
