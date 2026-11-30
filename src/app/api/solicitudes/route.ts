import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { logAction } from '@/lib/audit'

// GET: list solicitudes_producto (default: only Pendientes)
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }
  if (user.role !== 'admin_limitado' && user.role !== 'propietario') {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const estado = searchParams.get('estado') // 'Pendiente' | 'Aprobada' | 'Rechazada' | 'Todas'

  if (!supabaseConfigured) {
    return NextResponse.json({
      solicitudes: [],
      configured: false,
      message: 'Supabase no configurado',
    })
  }

  try {
    // Try the view first (preferred - includes joined items as JSON array)
    let query = supabase
      .from('v_solicitudes_producto')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)

    if (estado && estado !== 'Todas') {
      query = query.eq('estado', estado)
    }

    let { data, error } = await query

    // Fallback: if the view does not exist, query the base table and join items manually
    if (error && /does not exist|Could not find|schema cache|42P01/i.test(error.message || '')) {
      let baseQuery = supabase
        .from('solicitudes_producto')
        .select(
          'id, numero, flota_id, chofer_id, estado, prioridad, notas, respuesta, solicitado_por, resuelto_por, resuelto_at, created_at, updated_at, choferes(nombre), flota(nombre)',
        )
        .order('created_at', { ascending: false })
        .limit(100)

      if (estado && estado !== 'Todas') {
        baseQuery = baseQuery.eq('estado', estado)
      }

      const baseRes = await baseQuery
      data = (baseRes.data || []).map((row: any) => ({
        ...row,
        chofer_nombre: row.choferes?.nombre || null,
        flota_nombre: row.flota?.nombre || null,
        choferes: undefined,
        flota: undefined,
      }))
      error = baseRes.error

      // Fetch items for each solicitud
      if (data && data.length > 0) {
        const ids = data.map((d: any) => d.id)
        const itemsRes = await supabase
          .from('solicitud_producto_items')
          .select('id, solicitud_id, producto_id, cantidad, cantidad_despachada, productos(nombre)')
          .in('solicitud_id', ids)

        if (itemsRes.data) {
          const bySolicitud: Record<string, any[]> = {}
          for (const it of itemsRes.data as any[]) {
            const arr = bySolicitud[it.solicitud_id] || []
            arr.push({
              producto_nombre: it.productos?.nombre || 'Producto',
              cantidad: it.cantidad,
              cantidad_despachada: it.cantidad_despachada,
            })
            bySolicitud[it.solicitud_id] = arr
          }
          data = data.map((row: any) => ({
            ...row,
            items: bySolicitud[row.id] || [],
            total_unidades: (bySolicitud[row.id] || []).reduce(
              (acc: number, i: any) => acc + Number(i.cantidad || 0),
              0,
            ),
          }))
        }
      }
    }

    if (error) {
      console.error('[solicitudes GET] supabase error', error)
      return NextResponse.json(
        { error: 'No se pudo cargar la lista de solicitudes', detalle: error.message },
        { status: 502 },
      )
    }

    return NextResponse.json({ solicitudes: data || [], configured: true })
  } catch (e) {
    console.error('[solicitudes GET] exception', e)
    return NextResponse.json(
      { error: 'Error al consultar solicitudes' },
      { status: 500 },
    )
  }
}

// PATCH: approve or reject a solicitud
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }
  if (user.role !== 'admin_limitado' && user.role !== 'propietario') {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
  }

  const body = await req.json()
  const { id, accion, respuesta } = body as {
    id: string
    accion: 'Aprobar' | 'Rechazar'
    respuesta?: string
  }

  if (!id || (accion !== 'Aprobar' && accion !== 'Rechazar')) {
    return NextResponse.json(
      { error: 'Se requiere id y accion (Aprobar|Rechazar)' },
      { status: 400 },
    )
  }

  const nuevoEstado = accion === 'Aprobar' ? 'Aprobada' : 'Rechazada'

  if (!supabaseConfigured) {
    return NextResponse.json({
      ok: true,
      simulated: true,
      id,
      estado: nuevoEstado,
      resuelto_por: user.displayName,
    })
  }

  // ====== TRY RPC FIRST (server-side audit logging) ======
  // If the rpc_resolver_solicitud function exists in Supabase (created by
  // download/supabase_auditoria.sql), it will validate + apply + audit the
  // change server-side. Fall back to direct UPDATE if the function is missing.
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    'rpc_resolver_solicitud',
    {
      p_solicitud_id: id,
      p_accion: accion,
      p_respuesta: respuesta || null,
      p_usuario: user.displayName,
    },
  )

  const rpcAvailable = !rpcError && !/^Could not find|function.*does not exist|404/i.test(rpcError?.message || '')

  if (rpcAvailable && rpcData?.ok) {
    // Server-side audit was already recorded by the RPC. Still log locally so
    // the frontend Movimientos timeline stays consistent.
    await logAction({
      ctx: { userId: user.id, userName: user.displayName, userRole: user.role },
      action: accion === 'Aprobar' ? 'solicitud.aprobar' : 'solicitud.rechazar',
      targetType: 'solicitud',
      targetId: id,
      before: { estado: 'Pendiente' },
      after: {
        estado: nuevoEstado,
        respuesta: respuesta || null,
        resuelto_por: user.displayName,
      },
      reason: respuesta || null,
    })
    return NextResponse.json({ ok: true, solicitud: rpcData.solicitud, rpcAudit: true })
  }

  // ====== FALLBACK: direct UPDATE + local audit log ======
  const { data, error } = await supabase
    .from('solicitudes_producto')
    .update({
      estado: nuevoEstado,
      respuesta: respuesta || null,
      resuelto_por: user.displayName,
      resuelto_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('estado', 'Pendiente') // optimistic lock: only pending can be resolved
    .select()

  if (error) {
    console.error('[solicitudes PATCH] supabase error', error)
    return NextResponse.json(
      { error: 'No se pudo actualizar la solicitud', detalle: error.message },
      { status: 502 },
    )
  }
  if (!data || data.length === 0) {
    return NextResponse.json(
      { error: 'La solicitud ya no está pendiente o no existe' },
      { status: 409 },
    )
  }

  await logAction({
    ctx: { userId: user.id, userName: user.displayName, userRole: user.role },
    action: accion === 'Aprobar' ? 'solicitud.aprobar' : 'solicitud.rechazar',
    targetType: 'solicitud',
    targetId: id,
    before: { estado: 'Pendiente' },
    after: {
      estado: nuevoEstado,
      respuesta: respuesta || null,
      resuelto_por: user.displayName,
    },
    reason: respuesta || null,
  })

  return NextResponse.json({ ok: true, solicitud: data[0] })
}
