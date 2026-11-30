import { NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { logAction } from '@/lib/audit'

export async function POST() {
  const session = await getSession()
  if (session.userId && session.displayName) {
    await logAction({
      ctx: {
        userId: session.userId,
        userName: session.displayName,
        userRole: session.role,
      },
      action: 'logout',
      targetType: 'session',
      targetId: session.userId,
    })
  }
  session.destroy()
  return NextResponse.json({ ok: true })
}
