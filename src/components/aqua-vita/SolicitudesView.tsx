'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  XCircle,
  Loader2,
  Package,
  Clock,
  Truck,
  AlertTriangle,
  RefreshCw,
  Filter,
  Check,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'

interface SolicitudItem {
  producto_nombre?: string
  cantidad: number
  cantidad_despachada?: number
}

interface Solicitud {
  id: string
  numero: string | null
  estado: string
  prioridad: string
  notas?: string | null
  respuesta?: string | null
  solicitado_por?: string | null
  resuelto_por?: string | null
  created_at: string
  chofer_nombre?: string | null
  flota_nombre?: string | null
  items?: SolicitudItem[]
  total_unidades?: number
}

export function SolicitudesView() {
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'Pendiente' | 'Aprobada' | 'Rechazada' | 'Todas'>('Pendiente')
  const [configured, setConfigured] = useState(true)
  const [actionDialog, setActionDialog] = useState<{
    open: boolean
    solicitud: Solicitud | null
    accion: 'Aprobar' | 'Rechazar' | null
  }>({ open: false, solicitud: null, accion: null })
  const [respuesta, setRespuesta] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/solicitudes?estado=${filter}`, { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'No se pudieron cargar las solicitudes')
      }
      setSolicitudes(data.solicitudes || [])
      setConfigured(data.configured !== false)
    } catch (e) {
      toast({
        title: 'Error al cargar',
        description: e instanceof Error ? e.message : 'Intenta nuevamente',
        variant: 'destructive',
      })
      setSolicitudes([])
    } finally {
      setLoading(false)
    }
  }, [filter, toast])

  useEffect(() => {
    load()
  }, [load])

  const openAction = (solicitud: Solicitud, accion: 'Aprobar' | 'Rechazar') => {
    setRespuesta('')
    setActionDialog({ open: true, solicitud, accion })
  }

  const submitAction = async () => {
    if (!actionDialog.solicitud || !actionDialog.accion) return
    if (actionDialog.accion === 'Rechazar' && !respuesta.trim()) {
      toast({ title: 'Motivo requerido', description: 'Indica el motivo del rechazo', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/solicitudes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: actionDialog.solicitud.id,
          accion: actionDialog.accion,
          respuesta: respuesta.trim() || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar')
      }
      toast({
        title: actionDialog.accion === 'Aprobar' ? 'Solicitud aprobada' : 'Solicitud rechazada',
        description: `${actionDialog.solicitud.numero || 'Solicitud'} marcada como ${actionDialog.accion === 'Aprobar' ? 'Aprobada' : 'Rechazada'}`,
      })
      setActionDialog({ open: false, solicitud: null, accion: null })
      load()
    } catch (e) {
      toast({
        title: 'Error',
        description: e instanceof Error ? e.message : 'Intenta nuevamente',
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const pendientes = solicitudes.filter((s) => s.estado === 'Pendiente').length
  const urgentes = solicitudes.filter((s) => s.estado === 'Pendiente' && s.prioridad === 'Urgente').length

  const filters: { value: typeof filter; label: string; count?: number }[] = [
    { value: 'Pendiente', label: 'Pendientes', count: pendientes },
    { value: 'Aprobada', label: 'Aprobadas' },
    { value: 'Rechazada', label: 'Rechazadas' },
    { value: 'Todas', label: 'Todas' },
  ]

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 bg-gradient-to-br from-slate-900 to-slate-800 text-white border-0">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Pendientes</span>
            <Clock className="w-4 h-4 text-sky-300" />
          </div>
          <div className="text-3xl font-extrabold">{pendientes}</div>
          <div className="text-[11px] text-slate-300 mt-1 font-bold">esperando aprobación</div>
        </Card>
        <Card className={`p-4 border ${urgentes > 0 ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Urgentes</span>
            <AlertTriangle className={`w-4 h-4 ${urgentes > 0 ? 'text-amber-500' : 'text-slate-300'}`} />
          </div>
          <div className={`text-3xl font-extrabold ${urgentes > 0 ? 'text-amber-700' : 'text-slate-700'}`}>{urgentes}</div>
          <div className="text-[11px] text-slate-500 mt-1 font-bold">prioridad alta</div>
        </Card>
      </div>

      {/* Filter chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <Filter className="w-4 h-4 text-slate-400 flex-shrink-0" />
        {filters.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
              filter === f.value
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            {f.label}
            {f.count !== undefined && f.count > 0 && (
              <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] ${filter === f.value ? 'bg-white/20' : 'bg-slate-100'}`}>
                {f.count}
              </span>
            )}
          </button>
        ))}
        <Button
          onClick={load}
          variant="ghost"
          size="sm"
          className="ml-auto text-slate-500 hover:text-sky-600 h-8 px-2 flex-shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin mb-2" />
          <div className="text-sm font-bold">Cargando solicitudes…</div>
        </div>
      ) : !configured ? (
        <Card className="p-6 text-center border-amber-200 bg-amber-50">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
          <div className="font-bold text-amber-800 mb-1">Supabase no configurado</div>
          <div className="text-xs text-amber-700">
            Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY para ver las solicitudes reales.
          </div>
        </Card>
      ) : solicitudes.length === 0 ? (
        <Card className="p-8 text-center border-slate-200 bg-white">
          <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <div className="font-bold text-slate-700 mb-1">No hay solicitudes {filter === 'Todas' ? '' : filter.toLowerCase() + 's'}</div>
          <div className="text-xs text-slate-500">
            {filter === 'Pendiente'
              ? 'Cuando los choferes envíen solicitudes de recarga aparecerán aquí.'
              : 'Cambia el filtro para ver otras solicitudes.'}
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {solicitudes.map((s) => (
            <SolicitudCard
              key={s.id}
              solicitud={s}
              onApprove={() => openAction(s, 'Aprobar')}
              onReject={() => openAction(s, 'Rechazar')}
            />
          ))}
        </div>
      )}

      {/* Action dialog */}
      <Dialog
        open={actionDialog.open}
        onOpenChange={(open) => !open && setActionDialog({ open: false, solicitud: null, accion: null })}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {actionDialog.accion === 'Aprobar' ? (
                <>
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  Aprobar solicitud
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 text-rose-600" />
                  Rechazar solicitud
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {actionDialog.solicitud?.numero || 'Solicitud'} ·{' '}
              {(actionDialog.solicitud?.items || [])
                .map((i) => `${i.producto_nombre || 'Producto'} ×${i.cantidad}`)
                .join(', ') || 'Sin productos'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="respuesta" className="text-xs font-bold uppercase tracking-wide text-slate-600">
                {actionDialog.accion === 'Aprobar'
                  ? 'Notas para el chofer (opcional)'
                  : 'Motivo del rechazo (requerido)'}
              </Label>
              <Textarea
                id="respuesta"
                value={respuesta}
                onChange={(e) => setRespuesta(e.target.value)}
                placeholder={
                  actionDialog.accion === 'Aprobar'
                    ? 'Ej. Despachar antes de las 5pm'
                    : 'Ej. Stock insuficiente en planta'
                }
                rows={3}
                autoFocus
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setActionDialog({ open: false, solicitud: null, accion: null })}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              onClick={submitAction}
              disabled={submitting}
              className={
                actionDialog.accion === 'Aprobar'
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Procesando…
                </>
              ) : actionDialog.accion === 'Aprobar' ? (
                <>
                  <Check className="w-4 h-4 mr-2" /> Confirmar aprobación
                </>
              ) : (
                <>
                  <X className="w-4 h-4 mr-2" /> Confirmar rechazo
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SolicitudCard({
  solicitud,
  onApprove,
  onReject,
}: {
  solicitud: Solicitud
  onApprove: () => void
  onReject: () => void
}) {
  const items = solicitud.items || []
  const resumen = items.map((i) => `${i.producto_nombre || 'Producto'} ×${i.cantidad}`).join(' · ')
  const total = solicitud.total_unidades ?? items.reduce((acc, i) => acc + Number(i.cantidad || 0), 0)
  const fecha = new Date(solicitud.created_at)
  const fechaStr = fecha.toLocaleString('es-BO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

  const estadoBadge =
    {
      Pendiente: { label: 'Pendiente', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
      Aprobada: { label: 'Aprobada', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
      Rechazada: { label: 'Rechazada', cls: 'bg-rose-100 text-rose-800 border-rose-200' },
      Despachada: { label: 'Despachada', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
      Cancelada: { label: 'Cancelada', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    }[solicitud.estado] || { label: solicitud.estado, cls: 'bg-slate-100 text-slate-600 border-slate-200' }

  return (
    <Card className="p-4 border-slate-200 bg-white shadow-sm">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="font-extrabold text-slate-900 text-sm">
              {solicitud.numero || 'SOLICITUD'}
            </span>
            <Badge variant="outline" className={`text-[10px] font-bold ${estadoBadge.cls}`}>
              {estadoBadge.label}
            </Badge>
            {solicitud.prioridad === 'Urgente' && (
              <Badge variant="outline" className="text-[10px] font-bold bg-rose-50 text-rose-700 border-rose-200">
                <AlertTriangle className="w-3 h-3 mr-1" />
                Urgente
              </Badge>
            )}
          </div>
          <div className="text-sm font-semibold text-slate-800 mb-1">
            {resumen || 'Sin productos'}
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-500 font-bold flex-wrap">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {fechaStr}
            </span>
            <span className="flex items-center gap-1">
              <Package className="w-3 h-3" />
              {total} unidad(es)
            </span>
            {solicitud.chofer_nombre && (
              <span className="flex items-center gap-1">
                <Truck className="w-3 h-3" />
                {solicitud.chofer_nombre}
                {solicitud.flota_nombre ? ` · ${solicitud.flota_nombre}` : ''}
              </span>
            )}
          </div>
          {solicitud.notas && (
            <div className="mt-2 text-xs text-slate-600 bg-slate-50 rounded-lg p-2 border border-slate-100">
              <strong className="text-slate-700">Notas del chofer:</strong> {solicitud.notas}
            </div>
          )}
          {solicitud.respuesta && (
            <div className="mt-2 text-xs text-sky-700 bg-sky-50 rounded-lg p-2 border border-sky-100">
              <strong>Respuesta:</strong> {solicitud.respuesta}
              {solicitud.resuelto_por ? ` · ${solicitud.resuelto_por}` : ''}
            </div>
          )}
        </div>
      </div>

      {solicitud.estado === 'Pendiente' && (
        <div className="flex gap-2 mt-3 pt-3 border-t border-slate-100">
          <Button
            onClick={onApprove}
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-700 text-white flex-1 h-9"
          >
            <CheckCircle2 className="w-4 h-4 mr-1.5" />
            Aprobar
          </Button>
          <Button
            onClick={onReject}
            size="sm"
            variant="outline"
            className="border-rose-200 text-rose-700 hover:bg-rose-50 flex-1 h-9"
          >
            <XCircle className="w-4 h-4 mr-1.5" />
            Rechazar
          </Button>
        </div>
      )}
    </Card>
  )
}
