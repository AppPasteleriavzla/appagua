import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'
import { updateUserPassword, ROLE_LABELS } from '@/lib/auth'
import { db } from '@/lib/db'
import { logAction } from '@/lib/audit'

// POST: propietario sets/resets the password of a user (admin limitado, produccion, or propietario).
// Body: { targetUserId?: string, targetRole?: 'admin_limitado'|'produccion'|'propietario', newPassword: string }
export async function POST(req: NextRequest) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
    }
    if (currentUser.role !== 'propietario') {
      return NextResponse.json(
        { error: 'Solo el propietario puede cambiar contraseñas' },
        { status: 403 },
      )
    }

    const body = await req.json()
    const newPassword = String(body.newPassword || '')
    const targetUserId = body.targetUserId ? String(body.targetUserId) : null
    const targetRole = body.targetRole as 'admin_limitado' | 'produccion' | 'propietario' | undefined

    if (!newPassword || newPassword.length < 4) {
      return NextResponse.json(
        { error: 'La contraseña debe tener al menos 4 caracteres' },
        { status: 400 },
      )
    }

    let target
    if (targetUserId) {
      target = await db.user.findUnique({ where: { id: targetUserId } })
    } else if (targetRole) {
      target = await db.user.findFirst({ where: { role: targetRole } })
    } else {
      return NextResponse.json(
        { error: 'Debe indicar targetUserId o targetRole' },
        { status: 400 },
      )
    }

    if (!target) {
      return NextResponse.json({ error: 'Usuario objetivo no encontrado' }, { status: 404 })
    }

    await updateUserPassword(target.id, newPassword)

    await logAction({
      ctx: { userId: currentUser.id, userName: currentUser.displayName, userRole: currentUser.role },
      action: 'password.cambiar',
      targetType: 'user',
      targetId: target.id,
      before: { username: target.username, role: target.role },
      after: { username: target.username, role: target.role, changed: true },
    })

    return NextResponse.json({
      updated: true,
      target: {
        id: target.id,
        username: target.username,
        displayName: target.displayName,
        role: target.role,
        roleLabel: ROLE_LABELS[target.role as keyof typeof ROLE_LABELS] || target.role,
      },
    })
  } catch (e) {
    console.error('[set-password] error', e)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
