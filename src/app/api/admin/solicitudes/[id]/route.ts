import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { logAction } from '@/lib/audit'

// PATCH /api/admin/solicitudes/[id]
// Body: { estado?: 'Pendiente'|'Aprobada'|'Rechazada', respuesta?: string|null, motivo?: string }
// Allows the propietario to edit a previously resolved solicitud (change decision or response text).
// All changes are logged in the local audit table with before/after snapshots.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }
  if (user.role !== 'propietario' && user.role !== 'admin_limitado') {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
  }

  const { id } = await params
  if (!id) {
    return NextResponse.json({ error: 'Falta id' }, { status: 400 })
  }

  const body = await req.json()
  const nuevoEstado = body.estado as 'Pendiente' | 'Aprobada' | 'Rechazada' | undefined
  const nuevaRespuesta = body.respuesta === undefined ? undefined : body.respuesta ? String(body.respuesta) : null
  const motivo = body.motivo ? String(body.motivo) : null

  if (!nuevoEstado && nuevaRespuesta === undefined) {
    return NextResponse.json(
      { error: 'Indica al menos un campo a cambiar (estado o respuesta)' },
      { status: 400 },
    )
  }

  if (nuevoEstado && !['Pendiente', 'Aprobada', 'Rechazada'].includes(nuevoEstado)) {
    return NextResponse.json({ error: 'Estado inválido' }, { status: 400 })
  }

  if (!supabaseConfigured) {
    return NextResponse.json(
      { error: 'Supabase no configurado, no se puede actualizar' },
      { status: 503 },
    )
  }

  // ====== TRY RPC FIRST (server-side audit logging) ======
  const estadoForRpc = nuevoEstado || 'Aprobada'
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    'rpc_editar_solicitud',
    {
      p_solicitud_id: id,
      p_nuevo_estado: estadoForRpc,
      p_respuesta: nuevaRespuesta ?? null,
      p_motivo_edicion: motivo || 'Edición desde panel',
      p_usuario: user.displayName,
    },
  )
  const rpcAvailable =
    !rpcError && !/^Could not find|function.*does not exist|404/i.test(rpcError?.message || '')

  if (rpcAvailable && rpcData?.ok) {
    await logAction({
      ctx: { userId: user.id, userName: user.displayName, userRole: user.role },
      action: 'solicitud.editar',
      targetType: 'solicitud',
      targetId: id,
      after: rpcData.solicitud,
      reason: motivo,
    })
    return NextResponse.json({ ok: true, solicitud: rpcData.solicitud, rpcAudit: true })
  }

  // ====== FALLBACK: direct UPDATE + local audit log ======
  // Fetch the current state for the before snapshot
  const { data: before, error: errBefore } = await supabase
    .from('solicitudes_producto')
    .select('id, numero, estado, respuesta, resuelto_por, resuelto_at')
    .eq('id', id)
    .single()

  if (errBefore || !before) {
    return NextResponse.json(
      { error: 'Solicitud no encontrada', detalle: errBefore?.message },
      { status: 404 },
    )
  }

  const update: any = {
    updated_at: new Date().toISOString(),
  }
  if (nuevoEstado) {
    update.estado = nuevoEstado
    // Reset resolution metadata when reverting to Pendiente
    if (nuevoEstado === 'Pendiente') {
      update.resuelto_por = null
      update.resuelto_at = null
      update.respuesta = null
    } else {
      update.resuelto_por = user.displayName
      update.resuelto_at = new Date().toISOString()
    }
  }
  if (nuevaRespuesta !== undefined && nuevoEstado !== 'Pendiente') {
    update.respuesta = nuevaRespuesta
  }

  const { data: after, error: errUpdate } = await supabase
    .from('solicitudes_producto')
    .update(update)
    .eq('id', id)
    .select()
    .single()

  if (errUpdate || !after) {
    return NextResponse.json(
      { error: 'No se pudo actualizar', detalle: errUpdate?.message },
      { status: 502 },
    )
  }

  await logAction({
    ctx: { userId: user.id, userName: user.displayName, userRole: user.role },
    action: 'solicitud.editar',
    targetType: 'solicitud',
    targetId: id,
    before: {
      numero: before.numero,
      estado: before.estado,
      respuesta: before.respuesta,
      resuelto_por: before.resuelto_por,
    },
    after: {
      numero: after.numero,
      estado: after.estado,
      respuesta: after.respuesta,
      resuelto_por: after.resuelto_por,
    },
    reason: motivo,
  })

  return NextResponse.json({ ok: true, solicitud: after })
}
