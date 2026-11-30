import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/session'
import { verifyPassword, seedIfEmpty } from '@/lib/auth'
import { logAction } from '@/lib/audit'

export async function POST(req: NextRequest) {
  try {
    await seedIfEmpty()
    const body = await req.json()
    const username = String(body.username || '').trim().toLowerCase()
    const password = String(body.password || '')

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Usuario y contraseña son requeridos' },
        { status: 400 },
      )
    }

    const user = await db.user.findUnique({ where: { username } })
    if (!user || !user.active) {
      return NextResponse.json({ error: 'Usuario o contraseña incorrectos' }, { status: 401 })
    }

    const ok = await verifyPassword(password, user.passwordHash)
    if (!ok) {
      return NextResponse.json({ error: 'Usuario o contraseña incorrectos' }, { status: 401 })
    }

    const session = await getSession()
    session.userId = user.id
    session.role = user.role as typeof session.role
    session.username = user.username
    session.displayName = user.displayName
    session.loginMethod = 'password'
    session.loggedInAt = Date.now()
    await session.save()

    await logAction({
      ctx: { userId: user.id, userName: user.displayName, userRole: user.role },
      action: 'login',
      targetType: 'session',
      targetId: user.id,
      after: { username: user.username, method: 'password' },
    })

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
      },
    })
  } catch (e) {
    console.error('[auth/login] error', e)
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 })
  }
}
