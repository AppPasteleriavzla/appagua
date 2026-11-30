import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'
import { db } from '@/lib/db'

// GET: list all users (only propietario). Used to display and manage credentials/passwords.
export async function GET() {
  const currentUser = await getCurrentUser()
  if (!currentUser) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }
  if (currentUser.role !== 'propietario') {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
  }

  const users = await db.user.findMany({
    where: { role: { in: ['propietario', 'admin_limitado'] } },
    select: {
      id: true,
      username: true,
      displayName: true,
      role: true,
      active: true,
      createdAt: true,
      _count: { select: { credentials: true } },
    },
    orderBy: { role: 'asc' },
  })

  return NextResponse.json({
    users: users.map((u) => ({
      ...u,
      hasPassword: true, // all users have a password hash by default
      fingerprintCount: u._count.credentials,
    })),
  })
}
