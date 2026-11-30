import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { logAction } from '@/lib/audit'

// PATCH /api/admin/produccion/[id]
// Body: { cantidad?: number, costo_unitario?: number, motivo?: string, motivo_edicion?: string }
// Allows the propietario to edit a production movement (cantidad, costo_unitario, motivo).
// Recomputes costo_total locally (the DB column is virtual/computed).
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
  const nuevaCantidad = body.cantidad === undefined ? undefined : parseInt(body.cantidad, 10)
  const nuevoCosto = body.costo_unitario === undefined ? undefined : parseFloat(body.costo_unitario)
  const nuevoMotivo = body.motivo === undefined ? undefined : String(body.motivo)
  const motivoEdicion = body.motivo_edicion ? String(body.motivo_edicion) : null

  if (nuevaCantidad === undefined && nuevoCosto === undefined && nuevoMotivo === undefined) {
    return NextResponse.json(
      { error: 'Indica al menos un campo a cambiar (cantidad, costo_unitario o motivo)' },
      { status: 400 },
    )
  }
  if (nuevaCantidad !== undefined && (isNaN(nuevaCantidad) || nuevaCantidad <= 0)) {
    return NextResponse.json({ error: 'Cantidad inválida' }, { status: 400 })
  }
  if (nuevoCosto !== undefined && (isNaN(nuevoCosto) || nuevoCosto < 0)) {
    return NextResponse.json({ error: 'Costo unitario inválido' }, { status: 400 })
  }

  if (!supabaseConfigured) {
    return NextResponse.json(
      { error: 'Supabase no configurado, no se puede actualizar' },
      { status: 503 },
    )
  }

  // ====== TRY RPC FIRST (server-side audit logging) ======
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    'rpc_editar_movimiento_produccion',
    {
      p_movimiento_id: id,
      p_cantidad: nuevaCantidad ?? null,
      p_costo_unitario: nuevoCosto ?? null,
      p_motivo: nuevoMotivo ?? null,
      p_motivo_edicion: motivoEdicion || 'Edición desde panel',
      p_usuario: user.displayName,
    },
  )
  const rpcAvailable =
    !rpcError && !/^Could not find|function.*does not exist|404/i.test(rpcError?.message || '')

  if (rpcAvailable && rpcData?.ok) {
    const mov = rpcData.movimiento
    const costoTotalAfter = Number(mov.costo_unitario || 0) * Number(mov.cantidad || 0)
    await logAction({
      ctx: { userId: user.id, userName: user.displayName, userRole: user.role },
      action: 'produccion.editar',
      targetType: 'movimiento_produccion',
      targetId: id,
      after: {
        cantidad: mov.cantidad,
        costo_unitario: mov.costo_unitario,
        costo_total: costoTotalAfter,
        motivo: mov.motivo,
        stock_antes: mov.stock_antes,
        stock_despues: mov.stock_despues,
      },
      reason: motivoEdicion,
    })
    return NextResponse.json({ ok: true, movimiento: mov, rpcAudit: true })
  }

  // ====== FALLBACK: direct UPDATE + local audit log ======
  const { data: before, error: errBefore } = await supabase
    .from('movimientos_producto')
    .select('id, producto_id, cantidad, stock_antes, stock_despues, costo_unitario, motivo, tipo, created_at')
    .eq('id', id)
    .single()

  if (errBefore || !before) {
    return NextResponse.json(
      { error: 'Movimiento no encontrado', detalle: errBefore?.message },
      { status: 404 },
    )
  }

  // Only allow editing production movements
  if (before.tipo !== 'produccion') {
    return NextResponse.json(
      { error: 'Solo se pueden editar movimientos de producción' },
      { status: 400 },
    )
  }

  const update: any = {
    // updated_at is auto-handled by the DB trigger if present
  }
  if (nuevaCantidad !== undefined) {
    update.cantidad = nuevaCantidad
    // Recompute stock_despues = stock_antes + nuevaCantidad
    if (before.stock_antes !== null && before.stock_antes !== undefined) {
      update.stock_despues = before.stock_antes + nuevaCantidad
    }
  }
  if (nuevoCosto !== undefined) update.costo_unitario = nuevoCosto
  if (nuevoMotivo !== undefined) update.motivo = nuevoMotivo

  const { data: after, error: errUpdate } = await supabase
    .from('movimientos_producto')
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

  const costoTotalBefore = Number(before.costo_unitario || 0) * Number(before.cantidad || 0)
  const costoTotalAfter = Number(after.costo_unitario || 0) * Number(after.cantidad || 0)

  await logAction({
    ctx: { userId: user.id, userName: user.displayName, userRole: user.role },
    action: 'produccion.editar',
    targetType: 'movimiento_produccion',
    targetId: id,
    before: {
      cantidad: before.cantidad,
      costo_unitario: before.costo_unitario,
      costo_total: costoTotalBefore,
      motivo: before.motivo,
      stock_antes: before.stock_antes,
      stock_despues: before.stock_despues,
    },
    after: {
      cantidad: after.cantidad,
      costo_unitario: after.costo_unitario,
      costo_total: costoTotalAfter,
      motivo: after.motivo,
      stock_antes: after.stock_antes,
      stock_despues: after.stock_despues,
    },
    reason: motivoEdicion,
  })

  return NextResponse.json({ ok: true, movimiento: after })
}
