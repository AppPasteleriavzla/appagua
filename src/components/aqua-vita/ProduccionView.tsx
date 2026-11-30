'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Loader2,
  Factory,
  Package,
  Printer,
  RefreshCw,
  CalendarDays,
  Droplet,
  Boxes,
  TrendingUp,
  FileText,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import type { AuthUser } from '@/hooks/use-auth'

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
  flota_id: string | null
}

interface ReporteData {
  configured: boolean
  desde: string
  hasta: string
  generado_por: string
  generado_at: string
  movimientos: MovimientoProduccion[]
  movimientos_fabrica: any[]
  inventario: { stock_llenos: number; stock_vacios: number }
  resumen: {
    total_unidades: number
    costo_total: number
    cantidad_movimientos: number
    por_producto: { producto_id: string; nombre: string; cantidad: number; costo_total: number }[]
  }
}

interface ProduccionViewProps {
  user: AuthUser
}

export function ProduccionView({ user }: ProduccionViewProps) {
  const today = new Date().toISOString().slice(0, 10)
  const [desde, setDesde] = useState(today)
  const [hasta, setHasta] = useState(today)
  const [data, setData] = useState<ReporteData | null>(null)
  const [loading, setLoading] = useState(true)
  const [printingId, setPrintingId] = useState<string | null>(null)
  const { toast } = useToast()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/produccion/reporte?desde=${desde}&hasta=${hasta}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'No se pudo cargar el reporte')
      }
      setData(json)
    } catch (e) {
      toast({
        title: 'Error al cargar',
        description: e instanceof Error ? e.message : 'Intenta nuevamente',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [desde, hasta, toast])

  useEffect(() => {
    load()
  }, [load])

  const printComprobante = (mov: MovimientoProduccion) => {
    setPrintingId(mov.id)
    setTimeout(() => {
      window.print()
      setPrintingId(null)
    }, 50)
  }

  const printResumen = () => {
    setPrintingId('resumen')
    setTimeout(() => {
      window.print()
      setPrintingId(null)
    }, 50)
  }

  return (
    <div className="space-y-4 no-print">
      {/* Date range */}
      <Card className="p-4 border-slate-200 bg-white">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[140px]">
            <Label htmlFor="desde" className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1 block">
              Desde
            </Label>
            <Input id="desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="h-10" />
          </div>
          <div className="flex-1 min-w-[140px]">
            <Label htmlFor="hasta" className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1 block">
              Hasta
            </Label>
            <Input id="hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="h-10" />
          </div>
          <Button onClick={load} disabled={loading} className="bg-sky-600 hover:bg-sky-700 text-white h-10">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span className="ml-1.5 text-xs font-bold">Actualizar</span>
          </Button>
          <Button
            onClick={printResumen}
            variant="outline"
            disabled={!data || data.movimientos.length === 0}
            className="border-slate-300 h-10"
          >
            <Printer className="w-4 h-4" />
            <span className="ml-1.5 text-xs font-bold">Imprimir resumen</span>
          </Button>
        </div>
      </Card>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mb-2" />
          <div className="text-sm font-bold">Cargando reporte…</div>
        </div>
      ) : !data ? (
        <Card className="p-6 text-center text-slate-500">Sin datos</Card>
      ) : !data.configured ? (
        <Card className="p-6 text-center border-amber-200 bg-amber-50">
          <Factory className="w-8 h-8 text-amber-500 mx-auto mb-2" />
          <div className="font-bold text-amber-800 mb-1">Supabase no configurado</div>
          <div className="text-xs text-amber-700">
            Configura las variables de entorno para ver los movimientos reales de producción.
          </div>
        </Card>
      ) : data.movimientos.length === 0 ? (
        <Card className="p-8 text-center border-slate-200 bg-white">
          <Factory className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <div className="font-bold text-slate-700 mb-1">Sin producción registrada</div>
          <div className="text-xs text-slate-500">
            No hay movimientos de producción entre {desde} y {hasta}.
          </div>
        </Card>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-3 gap-3">
            <Card className="p-3 bg-gradient-to-br from-sky-600 to-sky-800 text-white border-0">
              <div className="flex items-center justify-between mb-1">
                <Droplet className="w-4 h-4 text-sky-200" />
              </div>
              <div className="text-2xl font-extrabold">{data.resumen.total_unidades}</div>
              <div className="text-[10px] uppercase tracking-wider text-sky-200 font-bold">Unidades</div>
            </Card>
            <Card className="p-3 border-slate-200 bg-white">
              <div className="flex items-center justify-between mb-1">
                <TrendingUp className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-2xl font-extrabold text-slate-800">
                {data.resumen.costo_total.toFixed(2)}
              </div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Costo Bs</div>
            </Card>
            <Card className="p-3 border-slate-200 bg-white">
              <div className="flex items-center justify-between mb-1">
                <Boxes className="w-4 h-4 text-slate-400" />
              </div>
              <div className="text-2xl font-extrabold text-slate-800">{data.resumen.cantidad_movimientos}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Movimientos</div>
            </Card>
          </div>

          {/* Inventario */}
          <Card className="p-4 border-slate-200 bg-white">
            <div className="flex items-center gap-2 mb-3">
              <Boxes className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-extrabold text-slate-800">Inventario de Fábrica</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Botellones llenos</div>
                <div className="text-2xl font-extrabold text-emerald-800">{data.inventario.stock_llenos || 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-100">
                <div className="text-[10px] font-bold uppercase tracking-wide text-amber-700">Botellones vacíos</div>
                <div className="text-2xl font-extrabold text-amber-800">{data.inventario.stock_vacios || 0}</div>
              </div>
            </div>
          </Card>

          {/* Resumen por producto */}
          {data.resumen.por_producto.length > 0 && (
            <Card className="p-4 border-slate-200 bg-white">
              <div className="flex items-center gap-2 mb-3">
                <Package className="w-4 h-4 text-sky-600" />
                <h3 className="text-sm font-extrabold text-slate-800">Resumen por producto</h3>
              </div>
              <div className="space-y-2">
                {data.resumen.por_producto.map((p) => (
                  <div key={p.producto_id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                    <div className="font-semibold text-slate-800 text-sm">{p.nombre}</div>
                    <div className="flex items-center gap-3 text-xs font-bold">
                      <span className="text-slate-600">{p.cantidad} unid.</span>
                      <span className="text-emerald-700">{p.costo_total.toFixed(2)} Bs</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Movimientos */}
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-600" />
              Movimientos de producción
            </h3>
            <Badge variant="outline" className="text-[10px] font-bold bg-slate-100 text-slate-700">
              {data.movimientos.length} registro(s)
            </Badge>
          </div>
          <div className="space-y-3">
            {data.movimientos.map((m) => (
              <MovimientoCard
                key={m.id}
                movimiento={m}
                onPrint={() => printComprobante(m)}
              />
            ))}
          </div>
        </>
      )}

      {/* Print area */}
      {data && printingId && (
        <div id="print-area" className="hidden">
          {printingId === 'resumen' ? (
            <ComprobanteResumen data={data} />
          ) : (
            <ComprobanteMovimiento
              movimiento={data.movimientos.find((m) => m.id === printingId)!}
              generadoPor={data.generado_por}
            />
          )}
        </div>
      )}
    </div>
  )
}

function MovimientoCard({
  movimiento,
  onPrint,
}: {
  movimiento: MovimientoProduccion
  onPrint: () => void
}) {
  const fecha = new Date(movimiento.created_at)
  const fechaStr = fecha.toLocaleString('es-BO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  const comprobanteNum = `PROD-${fecha.getFullYear()}-${movimiento.id.slice(0, 8).toUpperCase()}`

  return (
    <Card className="p-4 border-slate-200 bg-white shadow-sm">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="font-extrabold text-slate-900 text-sm">{movimiento.producto_nombre}</span>
            {movimiento.producto_codigo && (
              <Badge variant="outline" className="text-[10px] font-bold bg-slate-100 text-slate-600">
                {movimiento.producto_codigo}
              </Badge>
            )}
          </div>
          <div className="text-[11px] text-slate-500 font-bold flex items-center gap-3 flex-wrap">
            <span className="flex items-center gap-1">
              <CalendarDays className="w-3 h-3" />
              {fechaStr}
            </span>
            <span>#{comprobanteNum}</span>
          </div>
        </div>
        <Button onClick={onPrint} size="sm" variant="outline" className="border-sky-200 text-sky-700 hover:bg-sky-50 h-8 px-2">
          <Printer className="w-3.5 h-3.5" />
          <span className="ml-1 text-xs font-bold">Comprobante</span>
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-100">
        <div className="p-2 rounded-lg bg-sky-50">
          <div className="text-[10px] uppercase tracking-wide text-sky-700 font-bold">Cantidad producida</div>
          <div className="text-lg font-extrabold text-sky-900">
            {movimiento.cantidad} <span className="text-xs font-bold text-sky-700">{movimiento.unidad_medida}</span>
          </div>
        </div>
        <div className="p-2 rounded-lg bg-emerald-50">
          <div className="text-[10px] uppercase tracking-wide text-emerald-700 font-bold">Costo total</div>
          <div className="text-lg font-extrabold text-emerald-900">{movimiento.costo_total.toFixed(2)} Bs</div>
          <div className="text-[10px] text-emerald-700 font-bold">
            {movimiento.costo_unitario.toFixed(2)} Bs/unid.
          </div>
        </div>
      </div>

      {movimiento.motivo && movimiento.motivo !== 'Producción' && (
        <div className="mt-2 text-xs text-slate-600">
          <strong>Motivo:</strong> {movimiento.motivo}
        </div>
      )}
      {movimiento.stock_antes !== null && movimiento.stock_despues !== null && (
        <div className="mt-2 text-[11px] text-slate-500 font-bold flex items-center gap-2">
          <span>Stock: {movimiento.stock_antes}</span>
          <span>→</span>
          <span>{movimiento.stock_despues}</span>
        </div>
      )}
    </Card>
  )
}

function ComprobanteHeader({ generadoPor }: { generadoPor: string }) {
  return (
    <div style={{ textAlign: 'center', borderBottom: '2px solid #0284c7', paddingBottom: '12px', marginBottom: '12px' }}>
      <div style={{ fontSize: '24px', fontWeight: 900, color: '#0284c7' }}>Aqua Vita</div>
      <div style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
        Comprobante de Producción
      </div>
      <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '4px' }}>
        Generado por: {generadoPor}
      </div>
    </div>
  )
}

function ComprobanteMovimiento({
  movimiento,
  generadoPor,
}: {
  movimiento: MovimientoProduccion
  generadoPor: string
}) {
  const fecha = new Date(movimiento.created_at)
  const fechaStr = fecha.toLocaleString('es-BO', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  const comprobanteNum = `PROD-${fecha.getFullYear()}-${movimiento.id.slice(0, 8).toUpperCase()}`

  return (
    <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', padding: '8mm', maxWidth: '500px', margin: '0 auto', color: '#0f172a' }}>
      <ComprobanteHeader generadoPor={generadoPor} />
      <div style={{ marginBottom: '8px' }}>
        <strong>N° Comprobante:</strong> {comprobanteNum}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
        <tbody>
          <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
            <td style={{ padding: '6px 0', fontWeight: 700, color: '#64748b' }}>Producto</td>
            <td style={{ padding: '6px 0', textAlign: 'right' }}>{movimiento.producto_nombre}</td>
          </tr>
          {movimiento.producto_codigo && (
            <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
              <td style={{ padding: '6px 0', fontWeight: 700, color: '#64748b' }}>Código</td>
              <td style={{ padding: '6px 0', textAlign: 'right' }}>{movimiento.producto_codigo}</td>
            </tr>
          )}
          <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
            <td style={{ padding: '6px 0', fontWeight: 700, color: '#64748b' }}>Fecha y hora</td>
            <td style={{ padding: '6px 0', textAlign: 'right' }}>{fechaStr}</td>
          </tr>
          <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
            <td style={{ padding: '6px 0', fontWeight: 700, color: '#64748b' }}>Cantidad</td>
            <td style={{ padding: '6px 0', textAlign: 'right', fontWeight: 900 }}>
              {movimiento.cantidad} {movimiento.unidad_medida}
            </td>
          </tr>
          <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
            <td style={{ padding: '6px 0', fontWeight: 700, color: '#64748b' }}>Costo unitario</td>
            <td style={{ padding: '6px 0', textAlign: 'right' }}>{movimiento.costo_unitario.toFixed(2)} BOB</td>
          </tr>
          <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
            <td style={{ padding: '6px 0', fontWeight: 700, color: '#64748b' }}>Stock anterior</td>
            <td style={{ padding: '6px 0', textAlign: 'right' }}>{movimiento.stock_antes ?? '—'}</td>
          </tr>
          <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
            <td style={{ padding: '6px 0', fontWeight: 700, color: '#64748b' }}>Stock posterior</td>
            <td style={{ padding: '6px 0', textAlign: 'right' }}>{movimiento.stock_despues ?? '—'}</td>
          </tr>
          {movimiento.motivo && (
            <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
              <td style={{ padding: '6px 0', fontWeight: 700, color: '#64748b' }}>Motivo</td>
              <td style={{ padding: '6px 0', textAlign: 'right' }}>{movimiento.motivo}</td>
            </tr>
          )}
          <tr>
            <td style={{ padding: '12px 0', fontWeight: 900, fontSize: '14px', color: '#0284c7' }}>COSTO TOTAL</td>
            <td style={{ padding: '12px 0', textAlign: 'right', fontWeight: 900, fontSize: '18px', color: '#0284c7' }}>
              {movimiento.costo_total.toFixed(2)} BOB
            </td>
          </tr>
        </tbody>
      </table>
      <div style={{ marginTop: '20px', paddingTop: '10px', borderTop: '1px dashed #cbd5e1', fontSize: '10px', color: '#94a3b8', textAlign: 'center' }}>
        Este comprobante es generado automáticamente por el sistema Aqua Vita · Producción.
      </div>
    </div>
  )
}

function ComprobanteResumen({ data }: { data: ReporteData }) {
  return (
    <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', padding: '8mm', maxWidth: '600px', margin: '0 auto', color: '#0f172a' }}>
      <ComprobanteHeader generadoPor={data.generado_por} />
      <div style={{ marginBottom: '12px', display: 'flex', justifyContent: 'space-between', fontSize: '11px' }}>
        <div>
          <strong>Desde:</strong> {data.desde}
        </div>
        <div>
          <strong>Hasta:</strong> {data.hasta}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', marginBottom: '12px' }}>
        <div style={{ flex: 1, background: '#e0f2fe', borderRadius: '10px', padding: '10px' }}>
          <div style={{ fontSize: '10px', textTransform: 'uppercase', color: '#0369a1', fontWeight: 700 }}>Total unidades</div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#0c4a6e' }}>{data.resumen.total_unidades}</div>
        </div>
        <div style={{ flex: 1, background: '#d1fae5', borderRadius: '10px', padding: '10px' }}>
          <div style={{ fontSize: '10px', textTransform: 'uppercase', color: '#065f46', fontWeight: 700 }}>Costo total</div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#064e3b' }}>{data.resumen.costo_total.toFixed(2)} BOB</div>
        </div>
      </div>

      <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>Resumen por producto</h3>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', marginBottom: '12px' }}>
        <thead>
          <tr style={{ borderBottom: '2px solid #0284c7' }}>
            <th style={{ padding: '6px 0', textAlign: 'left', color: '#64748b' }}>Producto</th>
            <th style={{ padding: '6px 0', textAlign: 'right', color: '#64748b' }}>Cantidad</th>
            <th style={{ padding: '6px 0', textAlign: 'right', color: '#64748b' }}>Costo</th>
          </tr>
        </thead>
        <tbody>
          {data.resumen.por_producto.map((p) => (
            <tr key={p.producto_id} style={{ borderBottom: '1px solid #e2e8f0' }}>
              <td style={{ padding: '6px 0', fontWeight: 700 }}>{p.nombre}</td>
              <td style={{ padding: '6px 0', textAlign: 'right' }}>{p.cantidad}</td>
              <td style={{ padding: '6px 0', textAlign: 'right', fontWeight: 700 }}>{p.costo_total.toFixed(2)} BOB</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 style={{ fontSize: '13px', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>Inventario de fábrica</h3>
      <div style={{ display: 'flex', gap: '12px', fontSize: '11px' }}>
        <div style={{ flex: 1, background: '#d1fae5', borderRadius: '10px', padding: '8px' }}>
          <strong>Botellones llenos:</strong> {data.inventario.stock_llenos || 0}
        </div>
        <div style={{ flex: 1, background: '#fef3c7', borderRadius: '10px', padding: '8px' }}>
          <strong>Botellones vacíos:</strong> {data.inventario.stock_vacios || 0}
        </div>
      </div>

      <div style={{ marginTop: '20px', paddingTop: '10px', borderTop: '1px dashed #cbd5e1', fontSize: '10px', color: '#94a3b8', textAlign: 'center' }}>
        Reporte generado el {new Date(data.generado_at).toLocaleString('es-BO')} por {data.generado_por}.
      </div>
    </div>
  )
}
