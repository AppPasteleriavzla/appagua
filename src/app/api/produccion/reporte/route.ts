import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'
import { supabase, supabaseConfigured } from '@/lib/supabase'

// GET: production report
// Query params:
//   desde=YYYY-MM-DD (default: today)
//   hasta=YYYY-MM-DD (default: today)
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }
  if (user.role !== 'admin_limitado' && user.role !== 'propietario') {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const today = new Date().toISOString().slice(0, 10)
  const desde = searchParams.get('desde') || today
  const hasta = searchParams.get('hasta') || today

  if (!supabaseConfigured) {
    return NextResponse.json({
      configured: false,
      desde,
      hasta,
      movimientos: [],
      inventario: { stock_llenos: 0, stock_vacios: 0 },
      resumen: {
        total_unidades: 0,
        costo_total: 0,
        cantidad_movimientos: 0,
      },
    })
  }

  // Fetch movimientos_producto where tipo='produccion' in date range
  const desdeIso = `${desde}T00:00:00.000Z`
  const hastaIso = `${hasta}T23:59:59.999Z`

  const [movRes, invRes, fabRes] = await Promise.all([
    supabase
      .from('movimientos_producto')
      .select(
        'id, producto_id, cantidad, stock_antes, stock_despues, costo_unitario, motivo, created_at, flota_id, productos(nombre, codigo, unidad_medida)',
      )
      .eq('tipo', 'produccion')
      .gte('created_at', desdeIso)
      .lte('created_at', hastaIso)
      .order('created_at', { ascending: 'asc' }),
    supabase.from('inventario_fabrica').select('stock_llenos, stock_vacios').eq('id', 1).single(),
    supabase
      .from('movimientos_fabrica')
      .select('id, tipo, cantidad_llenos, cantidad_vacios, descripcion, created_at, flota_id')
      .gte('created_at', desdeIso)
      .lte('created_at', hastaIso)
      .order('created_at', { ascending: 'asc' }),
  ])

  if (movRes.error) {
    console.error('[produccion/reporte] movimientos error', movRes.error)
  }
  if (invRes.error && invRes.error.code !== 'PGRST116') {
    console.error('[produccion/reporte] inventario error', invRes.error)
  }

  const movimientos = (movRes.data || []).map((m: any) => ({
    id: m.id,
    producto_id: m.producto_id,
    producto_nombre: m.productos?.nombre || 'Producto',
    producto_codigo: m.productos?.codigo || null,
    unidad_medida: m.productos?.unidad_medida || 'unidad',
    cantidad: Number(m.cantidad || 0),
    stock_antes: m.stock_antes,
    stock_despues: m.stock_despues,
    costo_unitario: Number(m.costo_unitario || 0),
    costo_total: Number(m.costo_unitario || 0) * Number(m.cantidad || 0),
    motivo: m.motivo || 'Producción',
    created_at: m.created_at,
    flota_id: m.flota_id,
  }))

  const totalUnidades = movimientos.reduce((acc, m) => acc + m.cantidad, 0)
  const costoTotal = movimientos.reduce((acc, m) => acc + m.costo_total, 0)

  // Group by producto for the summary
  const porProducto: Record<string, { nombre: string; cantidad: number; costo_total: number }> = {}
  for (const m of movimientos) {
    const key = m.producto_id
    if (!porProducto[key]) {
      porProducto[key] = { nombre: m.producto_nombre, cantidad: 0, costo_total: 0 }
    }
    porProducto[key].cantidad += m.cantidad
    porProducto[key].costo_total += m.costo_total
  }

  return NextResponse.json({
    configured: true,
    desde,
    hasta,
    generado_por: user.displayName,
    generado_at: new Date().toISOString(),
    movimientos,
    movimientos_fabrica: fabRes.data || [],
    inventario: invRes.data || { stock_llenos: 0, stock_vacios: 0 },
    resumen: {
      total_unidades: totalUnidades,
      costo_total: costoTotal,
      cantidad_movimientos: movimientos.length,
      por_producto: Object.entries(porProducto).map(([id, v]) => ({
        producto_id: id,
        nombre: v.nombre,
        cantidad: v.cantidad,
        costo_total: v.costo_total,
      })),
    },
  })
}
