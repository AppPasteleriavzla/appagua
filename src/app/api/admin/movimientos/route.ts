import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/session'
import { listAuditEntries } from '@/lib/audit'
import { supabase, supabaseConfigured } from '@/lib/supabase'

// GET: returns a unified timeline of admin movements:
//   - local audit log entries (password changes, fingerprint, logins, edits, etc.)
//   - solicitudes resueltas fetched from Supabase (Aprobada/Rechazada)
//   - movimientos de producción fetched from Supabase (all, with product details)
// Sorted by date desc.
export async function GET() {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }
  if (user.role !== 'propietario' && user.role !== 'admin_limitado') {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
  }

  // 1) Local audit entries
  const auditEntries = await listAuditEntries({ limit: 200 })

  const timeline: TimelineItem[] = auditEntries.map((e) => {
    const meta = describeAuditEntry(e)
    return {
      id: `audit:${e.id}`,
      tipo: e.targetType,
      accion: e.action,
      titulo: meta.titulo,
      descripcion: meta.descripcion,
      fecha: e.createdAt,
      autor: e.userName,
      autorRol: e.userRole || undefined,
      editable: false, // audit entries themselves are not editable; the underlying resource may be
      before: e.before,
      after: e.after,
      reason: e.reason || undefined,
      targetId: e.targetId || undefined,
    }
  })

  // 2) Solicitudes resueltas from Supabase (only show resolved ones; pending ones are in the Admin dashboard)
  // 3) Movimientos de producción from Supabase
  // 4) Server-side audit entries from Supabase's auditoria table (tamper-proof history)
  if (supabaseConfigured) {
    const [solRes, prodRes, serverAudit] = await Promise.all([
      fetchSolicitudesResueltas(),
      fetchMovimientosProduccion(),
      fetchServerAuditEntries(),
    ])

    if (solRes) {
      for (const s of solRes) {
        timeline.push({
          id: `solicitud:${s.id}`,
          tipo: 'solicitud',
          accion: s.estado === 'Aprobada' ? 'solicitud.aprobar' : 'solicitud.rechazar',
          titulo: `${s.numero || 'Solicitud'} · ${s.estado}`,
          descripcion: buildSolicitudDescripcion(s),
          fecha: new Date(s.resuelto_at || s.updated_at || s.created_at),
          autor: s.resuelto_por || '—',
          editable: true,
          targetId: s.id,
          solicitud: s,
        })
      }
    }

    if (prodRes) {
      for (const m of prodRes) {
        timeline.push({
          id: `produccion:${m.id}`,
          tipo: 'movimiento_produccion',
          accion: 'produccion.registrar',
          titulo: `${m.producto_nombre} · ${m.cantidad} ${m.unidad_medida}`,
          descripcion: `Movimiento de producción registrado: ${m.cantidad} ${m.unidad_medida} de ${m.producto_nombre} · ${m.costo_total.toFixed(2)} BOB`,
          fecha: new Date(m.created_at),
          autor: 'Sistema',
          editable: true,
          targetId: m.id,
          movimientoProduccion: m,
        })
      }
    }

    if (serverAudit) {
      for (const e of serverAudit) {
        timeline.push({
          id: `server-audit:${e.id}`,
          tipo: e.tabla === 'movimientos_producto' ? 'movimiento_produccion' : 'solicitud',
          accion: e.accion,
          titulo: describeServerAuditTitle(e.accion),
          descripcion: `Registro de auditoría del servidor (Supabase) · ${e.tabla}`,
          fecha: new Date(e.created_at),
          autor: 'Supabase',
          editable: false,
          targetId: e.registro_id || undefined,
          before: e.datos_antes,
          after: e.datos_despues,
          reason: (e.datos_despues && (e.datos_despues as any).motivo) || undefined,
        })
      }
    }
  }

  timeline.sort((a, b) => b.fecha.getTime() - a.fecha.getTime())

  return NextResponse.json({
    movimientos: timeline.slice(0, 200).map((t) => ({
      ...t,
      fecha: t.fecha.toISOString(),
    })),
  })
}

interface SolicitudResuelta {
  id: string
  numero: string | null
  estado: string
  prioridad: string
  notas?: string | null
  respuesta?: string | null
  solicitado_por?: string | null
  resuelto_por?: string | null
  resuelto_at?: string | null
  created_at: string
  updated_at?: string | null
  chofer_nombre?: string | null
  flota_nombre?: string | null
  items?: { producto_nombre?: string; cantidad: number }[]
  total_unidades?: number
}

interface MovimientoProduccion {
  id: string
  producto_id: string
  producto_nombre: string
  producto_codigo: string | null
  unidad_medida: string
  cantidad: number
  stock_antes: number | null
  stock_despues: number | null
  costo_unitario: number
  costo_total: number
  motivo: string
  created_at: string
}

interface TimelineItem {
  id: string
  tipo: string
  accion: string
  titulo: string
  descripcion: string
  fecha: Date
  autor: string
  autorRol?: string
  editable: boolean
  before?: any
  after?: any
  reason?: string
  targetId?: string
  solicitud?: SolicitudResuelta
  movimientoProduccion?: MovimientoProduccion
}

async function fetchSolicitudesResueltas(): Promise<SolicitudResuelta[] | null> {
  try {
    const { data, error } = await supabase
      .from('v_solicitudes_producto')
      .select('*')
      .in('estado', ['Aprobada', 'Rechazada'])
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      // Fallback to base table
      if (/does not exist|Could not find|schema cache|42P01/i.test(error.message || '')) {
        const baseRes = await supabase
          .from('solicitudes_producto')
          .select(
            'id, numero, estado, prioridad, notas, respuesta, solicitado_por, resuelto_por, resuelto_at, created_at, updated_at, choferes(nombre), flota(nombre)',
          )
          .in('estado', ['Aprobada', 'Rechazada'])
          .order('created_at', { ascending: false })
          .limit(50)

        if (baseRes.error || !baseRes.data) return null
        return (baseRes.data as any[]).map((row: any) => ({
          id: row.id,
          numero: row.numero,
          estado: row.estado,
          prioridad: row.prioridad,
          notas: row.notas,
          respuesta: row.respuesta,
          solicitado_por: row.solicitado_por,
          resuelto_por: row.resuelto_por,
          resuelto_at: row.resuelto_at,
          created_at: row.created_at,
          updated_at: row.updated_at,
          chofer_nombre: row.choferes?.nombre || null,
          flota_nombre: row.flota?.nombre || null,
          items: [],
          total_unidades: 0,
        }))
      }
      console.error('[admin/movimientos] solicitudes error', error)
      return null
    }
    return (data || []) as SolicitudResuelta[]
  } catch (e) {
    console.error('[admin/movimientos] solicitudes exception', e)
    return null
  }
}

async function fetchMovimientosProduccion(): Promise<MovimientoProduccion[] | null> {
  try {
    const { data, error } = await supabase
      .from('movimientos_producto')
      .select(
        'id, producto_id, cantidad, stock_antes, stock_despues, costo_unitario, motivo, created_at, flota_id, productos(nombre, codigo, unidad_medida)',
      )
      .eq('tipo', 'produccion')
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      console.error('[admin/movimientos] produccion error', error)
      return null
    }
    return (data || []).map((m: any) => ({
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
    }))
  } catch (e) {
    console.error('[admin/movimientos] produccion exception', e)
    return null
  }
}

function buildSolicitudDescripcion(s: SolicitudResuelta): string {
  const items = s.items || []
  const resumen = items.map((i) => `${i.producto_nombre || 'Producto'} ×${i.cantidad}`).join(' · ')
  const total = s.total_unidades ?? items.reduce((acc, i) => acc + Number(i.cantidad || 0), 0)
  const parts: string[] = []
  if (resumen) parts.push(resumen)
  parts.push(`${total} unidad(es)`)
  if (s.chofer_nombre) parts.push(`chofer: ${s.chofer_nombre}`)
  if (s.respuesta) parts.push(`respuesta: ${s.respuesta}`)
  return parts.join(' · ')
}

function describeAuditEntry(e: any): { titulo: string; descripcion: string } {
  const who = e.userName
  const target = e.targetType
  const action = e.action
  const reason = e.reason ? ` · motivo: ${e.reason}` : ''

  const map: Record<string, { titulo: string; descripcion: string }> = {
    'solicitud.aprobar': {
      titulo: 'Solicitud aprobada',
      descripcion: `${who} aprobó una solicitud de recarga${reason}`,
    },
    'solicitud.rechazar': {
      titulo: 'Solicitud rechazada',
      descripcion: `${who} rechazó una solicitud de recarga${reason}`,
    },
    'solicitud.editar': {
      titulo: 'Solicitud editada',
      descripcion: `${who} modificó una solicitud resuelta${reason}`,
    },
    'produccion.editar': {
      titulo: 'Movimiento de producción editado',
      descripcion: `${who} modificó un movimiento de producción${reason}`,
    },
    'produccion.registrar': {
      titulo: 'Movimiento de producción registrado',
      descripcion: `${who} registró un movimiento de producción`,
    },
    'password.cambiar': {
      titulo: 'Contraseña cambiada',
      descripcion: `${who} cambió la contraseña de ${target === 'user' ? 'un usuario' : 'una interfaz'}${reason}`,
    },
    'fingerprint.registrar': {
      titulo: 'Huella registrada',
      descripcion: `${who} registró una nueva huella digital${reason}`,
    },
    'fingerprint.eliminar': {
      titulo: 'Huella eliminada',
      descripcion: `${who} eliminó una huella registrada${reason}`,
    },
    login: {
      titulo: 'Inicio de sesión',
      descripcion: `${who} ingresó al sistema`,
    },
    logout: {
      titulo: 'Cierre de sesión',
      descripcion: `${who} cerró sesión`,
    },
  }

  return (
    map[action] || {
      titulo: action,
      descripcion: `${who} realizó una acción sobre ${target}${reason}`,
    }
  )
}

/**
 * Fetch entries from Supabase's `auditoria` table (server-side audit log).
 * Only entries created by the RPC functions (rpc_resolver_solicitud,
 * rpc_editar_solicitud, rpc_editar_movimiento_produccion) appear here.
 * If the table has no entries yet (script not run or no edits done), returns null.
 */
async function fetchServerAuditEntries(): Promise<any[] | null> {
  try {
    const { data, error } = await supabase
      .from('auditoria')
      .select('id, tabla, registro_id, accion, datos_antes, datos_despues, created_at')
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      // Permission denied or table missing — fail silently (frontend falls back to local log only)
      return null
    }
    return data || []
  } catch (e) {
    return null
  }
}

function describeServerAuditTitle(accion: string): string {
  const map: Record<string, string> = {
    'solicitud.aprobar': 'Solicitud aprobada (audit server)',
    'solicitud.rechazar': 'Solicitud rechazada (audit server)',
    'solicitud.editar': 'Solicitud editada (audit server)',
    'produccion.editar': 'Producción editada (audit server)',
  }
  return map[accion] || `Auditoría: ${accion}`
}
