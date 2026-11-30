'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Loader2,
  RefreshCw,
  ClipboardCheck,
  Factory,
  KeyRound,
  Fingerprint,
  LogIn,
  LogOut,
  Edit2,
  Filter,
  History,
  ShieldAlert,
  CheckCircle2,
  Save,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'

interface MovimientoItem {
  id: string
  tipo: string
  accion: string
  titulo: string
  descripcion: string
  fecha: string
  autor: string
  autorRol?: string
  editable: boolean
  before?: any
  after?: any
  reason?: string
  targetId?: string
  solicitud?: {
    id: string
    numero: string | null
    estado: string
    prioridad: string
    notas?: string | null
    respuesta?: string | null
    resuelto_por?: string | null
    items?: { producto_nombre?: string; cantidad: number }[]
    total_unidades?: number
  }
  movimientoProduccion?: {
    id: string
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
}

type FilterType = 'todos' | 'solicitud' | 'movimiento_produccion' | 'user' | 'credential' | 'session' | 'por_admin'

const FILTERS: { value: FilterType; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'por_admin', label: 'Hechos por admin' },
  { value: 'solicitud', label: 'Solicitudes' },
  { value: 'movimiento_produccion', label: 'Producción' },
  { value: 'user', label: 'Contraseñas' },
  { value: 'credential', label: 'Huellas' },
  { value: 'session', label: 'Sesiones' },
]

const TYPE_META: Record<string, { icon: typeof History; color: string; label: string }> = {
  solicitud: { icon: ClipboardCheck, color: 'text-sky-600 bg-sky-50', label: 'Solicitud' },
  movimiento_produccion: { icon: Factory, color: 'text-emerald-600 bg-emerald-50', label: 'Producción' },
  user: { icon: KeyRound, color: 'text-amber-600 bg-amber-50', label: 'Usuario' },
  credential: { icon: Fingerprint, color: 'text-purple-600 bg-purple-50', label: 'Huella' },
  session: { icon: LogIn, color: 'text-slate-600 bg-slate-100', label: 'Sesión' },
}

export function MovimientosView() {
  const [movimientos, setMovimientos] = useState<MovimientoItem[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<FilterType>('todos')
  const [editDialog, setEditDialog] = useState<{
    open: boolean
    item: MovimientoItem | null
  }>({ open: false, item: null })
  const { toast } = useToast()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/movimientos', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'No se pudieron cargar los movimientos')
      }
      setMovimientos(data.movimientos || [])
    } catch (e) {
      toast({
        title: 'Error al cargar',
        description: e instanceof Error ? e.message : 'Intenta nuevamente',
        variant: 'destructive',
      })
      setMovimientos([])
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  const openEdit = (item: MovimientoItem) => {
    setEditDialog({ open: true, item })
  }

  const filtered = filter === 'todos'
    ? movimientos
    : filter === 'por_admin'
      ? movimientos.filter((m) => m.autorRol === 'admin_limitado' || m.autor === 'Administrador' || m.autor === 'Administrador Limitado')
      : movimientos.filter((m) => m.tipo === filter)

  return (
    <div className="space-y-4">
      {/* Header */}
      <Card className="p-4 bg-gradient-to-br from-slate-900 to-slate-800 text-white border-0">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center flex-shrink-0">
            <History className="w-5 h-5 text-sky-300" />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-base">Movimientos de administración</div>
            <div className="text-xs text-slate-300 mt-0.5">
              Registro cronológico de todo lo que hizo el propietario y el administrador. Las solicitudes resueltas y los movimientos de producción se pueden editar para mantener la información legal y correcta.
            </div>
          </div>
        </div>
      </Card>

      {/* Filters */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <Filter className="w-4 h-4 text-slate-400 flex-shrink-0" />
        {FILTERS.map((f) => (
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
          <div className="text-sm font-bold">Cargando movimientos…</div>
        </div>
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center border-slate-200 bg-white">
          <History className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <div className="font-bold text-slate-700 mb-1">No hay movimientos registrados</div>
          <div className="text-xs text-slate-500">
            Cuando el propietario o el administrador realicen acciones, aparecerán aquí.
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((m) => (
            <MovimientoCard key={m.id} item={m} onEdit={() => openEdit(m)} />
          ))}
        </div>
      )}

      {/* Edit dialog */}
      <EditMovimientoDialog
        open={editDialog.open}
        item={editDialog.item}
        onOpenChange={(open) => !open && setEditDialog({ open: false, item: null })}
        onSaved={() => {
          setEditDialog({ open: false, item: null })
          load()
        }}
      />
    </div>
  )
}

function MovimientoCard({ item, onEdit }: { item: MovimientoItem; onEdit: () => void }) {
  const meta = TYPE_META[item.tipo] || TYPE_META.session
  const Icon = meta.icon
  const fecha = new Date(item.fecha)
  const fechaStr = fecha.toLocaleString('es-BO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <Card className="p-4 border-slate-200 bg-white shadow-sm">
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${meta.color}`}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="font-extrabold text-slate-900 text-sm">{item.titulo}</span>
            <Badge variant="outline" className={`text-[10px] font-bold ${meta.color} border-transparent`}>
              {meta.label}
            </Badge>
            {(item.autorRol === 'admin_limitado' || item.autor === 'Administrador' || item.autor === 'Administrador Limitado') && (
              <Badge variant="outline" className="text-[10px] font-bold bg-amber-50 text-amber-700 border-amber-200">
                Por admin
              </Badge>
            )}
            {item.editable && (
              <Badge variant="outline" className="text-[10px] font-bold bg-sky-50 text-sky-700 border-sky-200">
                Editable
              </Badge>
            )}
          </div>
          <div className="text-xs text-slate-700 mb-1">{item.descripcion}</div>
          <div className="text-[11px] text-slate-500 font-bold flex items-center gap-3 flex-wrap">
            <span>{fechaStr}</span>
            <span>·</span>
            <span>por {item.autor}{item.autorRol ? ` (${item.autorRol})` : ''}</span>
          </div>

          {/* Before/After snapshot for audit entries */}
          {item.before && item.after && (
            <BeforeAfter before={item.before} after={item.after} />
          )}

          {/* Solicitud details */}
          {item.solicitud && (
            <div className="mt-2 text-[11px] text-slate-600 bg-slate-50 rounded-lg p-2 border border-slate-100">
              <div className="flex items-center gap-2 flex-wrap">
                <strong>Estado actual:</strong>
                <Badge variant="outline" className={`text-[10px] font-bold ${estadoBadgeClass(item.solicitud.estado)}`}>
                  {item.solicitud.estado}
                </Badge>
                {item.solicitud.respuesta && (
                  <span>· respuesta: {item.solicitud.respuesta}</span>
                )}
              </div>
              {(item.solicitud.items || []).length > 0 && (
                <div className="mt-1">
                  {(item.solicitud.items || [])
                    .map((i) => `${i.producto_nombre || 'Producto'} ×${i.cantidad}`)
                    .join(' · ')}
                </div>
              )}
            </div>
          )}

          {/* Movimiento de producción details */}
          {item.movimientoProduccion && (
            <div className="mt-2 text-[11px] text-slate-600 bg-slate-50 rounded-lg p-2 border border-slate-100 grid grid-cols-2 gap-2">
              <div>
                <strong>Cantidad:</strong> {item.movimientoProduccion.cantidad} {item.movimientoProduccion.unidad_medida}
              </div>
              <div>
                <strong>Costo unitario:</strong> {item.movimientoProduccion.costo_unitario.toFixed(2)} BOB
              </div>
              <div>
                <strong>Costo total:</strong> {item.movimientoProduccion.costo_total.toFixed(2)} BOB
              </div>
              <div>
                <strong>Motivo:</strong> {item.movimientoProduccion.motivo}
              </div>
            </div>
          )}

          {item.editable && (
            <div className="mt-3 pt-3 border-t border-slate-100">
              <Button onClick={onEdit} size="sm" variant="outline" className="border-sky-200 text-sky-700 hover:bg-sky-50 h-8">
                <Edit2 className="w-3.5 h-3.5" />
                <span className="ml-1 text-xs font-bold">Editar movimiento</span>
              </Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}

function BeforeAfter({ before, after }: { before: any; after: any }) {
  const beforeKeys = Object.keys(before || {})
  const afterKeys = Object.keys(after || {})
  const keys = Array.from(new Set([...beforeKeys, ...afterKeys]))

  const changed = keys.filter((k) => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]))
  if (changed.length === 0) return null

  return (
    <div className="mt-2 text-[11px] bg-amber-50 border border-amber-100 rounded-lg p-2">
      <div className="font-bold text-amber-800 mb-1 flex items-center gap-1">
        <ShieldAlert className="w-3 h-3" />
        Cambios registrados:
      </div>
      <div className="space-y-0.5">
        {changed.map((k) => (
          <div key={k} className="text-amber-900">
            <strong>{k}:</strong>{' '}
            <span className="line-through opacity-70">{formatValue(before?.[k])}</span>
            {' → '}
            <span className="font-bold">{formatValue(after?.[k])}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function formatValue(v: any): string {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

function estadoBadgeClass(estado: string): string {
  return (
    {
      Pendiente: 'bg-amber-100 text-amber-800 border-amber-200',
      Aprobada: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      Rechazada: 'bg-rose-100 text-rose-800 border-rose-200',
    }[estado] || 'bg-slate-100 text-slate-600 border-slate-200'
  )
}

function EditMovimientoDialog({
  open,
  item,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  item: MovimientoItem | null
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const [submitting, setSubmitting] = useState(false)

  // Solicitud edit fields
  const [estado, setEstado] = useState<'Pendiente' | 'Aprobada' | 'Rechazada'>('Aprobada')
  const [respuesta, setRespuesta] = useState('')
  const [motivoEdicion, setMotivoEdicion] = useState('')

  // Producción edit fields
  const [cantidad, setCantidad] = useState('')
  const [costoUnitario, setCostoUnitario] = useState('')
  const [motivo, setMotivo] = useState('')

  useEffect(() => {
    if (!item) return
    if (item.solicitud) {
      setEstado(item.solicitud.estado as any)
      setRespuesta(item.solicitud.respuesta || '')
    } else if (item.movimientoProduccion) {
      setCantidad(String(item.movimientoProduccion.cantidad))
      setCostoUnitario(String(item.movimientoProduccion.costo_unitario))
      setMotivo(item.movimientoProduccion.motivo)
    }
    setMotivoEdicion('')
  }, [item])

  if (!item) return null

  const isSolicitud = item.tipo === 'solicitud'
  const isProduccion = item.tipo === 'movimiento_produccion'

  const submit = async () => {
    if (!item.targetId) return
    if (!motivoEdicion.trim()) {
      toast({
        title: 'Motivo requerido',
        description: 'Indica el motivo de la edición (para auditoría)',
        variant: 'destructive',
      })
      return
    }
    setSubmitting(true)
    try {
      let url: string
      let body: any
      if (isSolicitud) {
        url = `/api/admin/solicitudes/${encodeURIComponent(item.targetId)}`
        body = {
          estado,
          respuesta: respuesta.trim() || null,
          motivo: motivoEdicion.trim(),
        }
      } else if (isProduccion) {
        url = `/api/admin/produccion/${encodeURIComponent(item.targetId)}`
        body = {
          cantidad: parseInt(cantidad, 10),
          costo_unitario: parseFloat(costoUnitario),
          motivo,
          motivo_edicion: motivoEdicion.trim(),
        }
      } else {
        return
      }

      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar')
      }
      toast({
        title: 'Movimiento actualizado',
        description: 'El cambio quedó registrado en el log de auditoría con su motivo.',
      })
      onSaved()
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Edit2 className="w-5 h-5 text-sky-600" />
            Editar movimiento
          </DialogTitle>
          <DialogDescription>
            {item.titulo}
            <br />
            <span className="text-[11px] text-slate-500">Los cambios quedan registrados con antes/después para auditoría.</span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {isSolicitud && item.solicitud && (
            <>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Estado
                </Label>
                <div className="flex gap-2">
                  {(['Pendiente', 'Aprobada', 'Rechazada'] as const).map((est) => (
                    <button
                      key={est}
                      type="button"
                      onClick={() => setEstado(est)}
                      className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
                        estado === est
                          ? est === 'Aprobada'
                            ? 'bg-emerald-600 text-white'
                            : est === 'Rechazada'
                              ? 'bg-rose-600 text-white'
                              : 'bg-amber-500 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {est}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="respuesta" className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Respuesta / Nota
                </Label>
                <Textarea
                  id="respuesta"
                  value={respuesta}
                  onChange={(e) => setRespuesta(e.target.value)}
                  placeholder="Nota para el chofer"
                  rows={2}
                />
              </div>
            </>
          )}

          {isProduccion && item.movimientoProduccion && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="cantidad" className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Cantidad
                  </Label>
                  <Input
                    id="cantidad"
                    type="number"
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value)}
                    min={1}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="costo" className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Costo unitario (BOB)
                  </Label>
                  <Input
                    id="costo"
                    type="number"
                    step="0.01"
                    value={costoUnitario}
                    onChange={(e) => setCostoUnitario(e.target.value)}
                    min={0}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="motivo" className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Motivo
                </Label>
                <Input
                  id="motivo"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              </div>
              <div className="text-[11px] text-slate-500 bg-slate-50 rounded-lg p-2">
                Costo total: <strong>{(parseFloat(costoUnitario || '0') * parseInt(cantidad || '0', 10)).toFixed(2)} BOB</strong>
              </div>
            </>
          )}

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <Label htmlFor="motivoEdicion" className="text-xs font-bold uppercase tracking-wide text-amber-700">
              Motivo de la edición (requerido · para auditoría)
            </Label>
            <Textarea
              id="motivoEdicion"
              value={motivoEdicion}
              onChange={(e) => setMotivoEdicion(e.target.value)}
              placeholder={
                isSolicitud
                  ? 'Ej. Se aprobó por error, devolver a Pendiente'
                  : 'Ej. Cantidad mal registrada, corregir a 80'
              }
              rows={2}
              autoFocus
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={submitting} className="bg-sky-600 hover:bg-sky-700 text-white">
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Guardando…
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" /> Guardar cambios
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
