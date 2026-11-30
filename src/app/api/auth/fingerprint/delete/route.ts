import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'
import { deleteCredential } from '@/lib/webauthn'
import { logAction } from '@/lib/audit'

// DELETE: remove a fingerprint credential by credentialId
export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }
  const { searchParams } = new URL(req.url)
  const credentialId = searchParams.get('credentialId')
  if (!credentialId) {
    return NextResponse.json({ error: 'Falta credentialId' }, { status: 400 })
  }
  try {
    await deleteCredential(user.id, credentialId)
    await logAction({
      ctx: { userId: user.id, userName: user.displayName, userRole: user.role },
      action: 'fingerprint.eliminar',
      targetType: 'credential',
      targetId: credentialId,
      before: { credentialId },
    })
    return NextResponse.json({ deleted: true })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Error al eliminar huella' },
      { status: 500 },
    )
  }
}
