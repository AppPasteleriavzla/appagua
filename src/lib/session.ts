import { SessionOptions, getIronSession } from 'iron-session'
import { cookies } from 'next/headers'
import { db } from './db'

export interface SessionData {
  userId?: string
  role?: 'propietario' | 'admin_limitado'
  username?: string
  displayName?: string
  loginMethod?: 'password' | 'fingerprint'
  loggedInAt?: number
}

export const sessionOptions: SessionOptions = {
  password: process.env.SESSION_SECRET || 'aqua-vita-secret-key-2026-very-long-and-secure-32chars',
  cookieName: 'aqua_vita_session',
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 12, // 12 hours
    path: '/',
  },
}

export async function getSession() {
  const c = await cookies()
  const session = await getIronSession<SessionData>(c, sessionOptions)
  return session
}

export async function getCurrentUser() {
  const session = await getSession()
  if (!session.userId) return null
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      role: true,
      username: true,
      displayName: true,
      active: true,
    },
  })
  if (!user || !user.active) return null
  return {
    ...user,
    role: user.role as 'propietario' | 'admin_limitado',
    loginMethod: session.loginMethod,
  }
}

export async function requireRole(role: 'propietario' | 'admin_limitado') {
  const user = await getCurrentUser()
  if (!user) {
    return { user: null, error: 'No autenticado', status: 401 }
  }
  if (user.role !== role) {
    return { user: null, error: 'Acceso denegado para este rol', status: 403 }
  }
  return { user, error: null, status: 200 }
}
