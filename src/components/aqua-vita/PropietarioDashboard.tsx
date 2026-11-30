'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Loader2,
  Fingerprint,
  KeyRound,
  Trash2,
  Plus,
  ShieldCheck,
  Users,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Crown,
  UserCog,
  History,
} from 'lucide-react'
import { Topbar } from './Topbar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { useFingerprint } from '@/hooks/use-fingerprint'
import { SolicitudesView } from './SolicitudesView'
import { ProduccionView } from './ProduccionView'
import { MovimientosView } from './MovimientosView'
import type { AuthUser } from '@/hooks/use-auth'

interface UserRow {
  id: string
  username: string
  displayName: string
  role: string
  active: boolean
  hasPassword: boolean
  fingerprintCount: number
  createdAt: string
}

interface CredentialRow {
  id: string
  credentialId: string
  deviceType: string | null
  createdAt: string
}

interface PropietarioDashboardProps {
  user: AuthUser
  onLogout: () => Promise<void> | void
}

const ROLE_LABELS: Record<string, string> = {
  propietario: 'Propietario',
  admin_limitado: 'Admin',
}

const ROLE_ICONS: Record<string, typeof Crown> = {
  propietario: Crown,
  admin_limitado: UserCog,
}

export function PropietarioDashboard({ user, onLogout }: PropietarioDashboardProps) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Topbar
        user={user}
        onLogout={onLogout}
        title="Aqua Vita"
        subtitle="Panel del propietario"
      />

      <Tabs defaultValue="config" className="flex-1 flex flex-col">
        <div className="bg-white border-b border-slate-200 px-3 sticky top-[57px] z-20">
          <TabsList className="bg-transparent h-auto p-0 gap-1 overflow-x-auto w-full justify-start">
            <TabsTrigger
              value="config"
              className="data-[state=active]:bg-sky-50 data-[state=active]:text-sky-700 rounded-lg px-3 py-2 text-xs font-bold gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Configuración
            </TabsTrigger>
            <TabsTrigger
              value="huella"
              className="data-[state=active]:bg-sky-50 data-[state=active]:text-sky-700 rounded-lg px-3 py-2 text-xs font-bold gap-1.5"
            >
              <Fingerprint className="w-3.5 h-3.5" />
              Mi huella
            </TabsTrigger>
            <TabsTrigger
              value="movimientos"
              className="data-[state=active]:bg-sky-50 data-[state=active]:text-sky-700 rounded-lg px-3 py-2 text-xs font-bold gap-1.5"
            >
              <History className="w-3.5 h-3.5" />
              Movimientos
            </TabsTrigger>
            <TabsTrigger
              value="solicitudes"
              className="data-[state=active]:bg-sky-50 data-[state=active]:text-sky-700 rounded-lg px-3 py-2 text-xs font-bold gap-1.5"
            >
              Solicitudes
            </TabsTrigger>
            <TabsTrigger
              value="produccion"
              className="data-[state=active]:bg-sky-50 data-[state=active]:text-sky-700 rounded-lg px-3 py-2 text-xs font-bold gap-1.5"
            >
              Producción
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="config" className="flex-1 mt-0 p-4 max-w-3xl mx-auto w-full">
          <ConfigTab currentUser={user} />
        </TabsContent>
        <TabsContent value="huella" className="flex-1 mt-0 p-4 max-w-3xl mx-auto w-full">
          <HuellaTab user={user} />
        </TabsContent>
        <TabsContent value="movimientos" className="flex-1 mt-0 p-4 max-w-3xl mx-auto w-full">
          <MovimientosView />
        </TabsContent>
        <TabsContent value="solicitudes" className="flex-1 mt-0 p-4 max-w-3xl mx-auto w-full">
          <SolicitudesView />
        </TabsContent>
        <TabsContent value="produccion" className="flex-1 mt-0 p-4 max-w-3xl mx-auto w-full">
          <ProduccionView user={user} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ConfigTab({ currentUser }: { currentUser: AuthUser }) {
  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [dialog, setDialog] = useState<{ open: boolean; user: UserRow | null }>({ open: false, user: null })
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/auth/users', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'No se pudieron cargar los usuarios')
      }
      setUsers(data.users || [])
    } catch (e) {
      toast({
        title: 'Error',
        description: e instanceof Error ? e.message : 'Intenta nuevamente',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  const openDialog = (u: UserRow) => {
    setNewPassword('')
    setConfirmPassword('')
    setDialog({ open: true, user: u })
  }

  const submitPassword = async () => {
    if (!dialog.user) return
    if (newPassword.length < 4) {
      toast({ title: 'Contraseña muy corta', description: 'Mínimo 4 caracteres', variant: 'destructive' })
      return
    }
    if (newPassword !== confirmPassword) {
      toast({ title: 'Las contraseñas no coinciden', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUserId: dialog.user.id,
          newPassword,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar la contraseña')
      }
      toast({
        title: 'Contraseña actualizada',
        description: `La contraseña de ${data.target.displayName} (${ROLE_LABELS[data.target.role]}) fue actualizada.`,
      })
      setDialog({ open: false, user: null })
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

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin mb-2" />
        <div className="text-sm font-bold">Cargando usuarios…</div>
      </div>
    )
  }

  return (
    <div className="space-y-4 fade-in">
      <Card className="p-4 bg-gradient-to-br from-slate-900 to-slate-800 text-white border-0">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center flex-shrink-0">
            <ShieldCheck className="w-5 h-5 text-sky-300" />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-base">Gestión de accesos</div>
            <div className="text-xs text-slate-300 mt-0.5">
              Como propietario puedes cambiar la contraseña de la interfaz del administrador o de tu propia interfaz de propietario. Recuerda compartir la nueva contraseña con el responsable correspondiente.
            </div>
          </div>
        </div>
      </Card>

      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
          <Users className="w-4 h-4 text-sky-600" />
          Usuarios del sistema
        </h3>
        <Button onClick={load} variant="ghost" size="sm" className="text-slate-500 hover:text-sky-600 h-8 px-2">
          <RefreshCw className="w-3.5 h-3.5" />
        </Button>
      </div>

      <div className="space-y-3">
        {users.map((u) => {
          const Icon = ROLE_ICONS[u.role] || UserCog
          const isCurrent = u.id === currentUser.id
          return (
            <Card key={u.id} className={`p-4 border ${isCurrent ? 'border-sky-300 bg-sky-50/50' : 'border-slate-200 bg-white'}`}>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                  u.role === 'propietario' ? 'bg-amber-100 text-amber-700' :
                  u.role === 'admin_limitado' ? 'bg-sky-100 text-sky-700' :
                  'bg-emerald-100 text-emerald-700'
                }`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 text-sm">{u.displayName}</span>
                    {isCurrent && (
                      <Badge variant="outline" className="text-[10px] font-bold bg-sky-100 text-sky-700 border-sky-200">
                        Tú
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 font-bold">
                    @{u.username} · {ROLE_LABELS[u.role]}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-3 flex-wrap">
                    <span className="flex items-center gap-1">
                      <KeyRound className="w-3 h-3" />
                      Contraseña: activa
                    </span>
                    <span className="flex items-center gap-1">
                      <Fingerprint className="w-3 h-3" />
                      {u.fingerprintCount} huella(s)
                    </span>
                  </div>
                </div>
                <Button
                  onClick={() => openDialog(u)}
                  size="sm"
                  variant="outline"
                  className="border-slate-300 text-slate-700 hover:bg-slate-50 h-8"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span className="ml-1 text-xs font-bold">Cambiar contraseña</span>
                </Button>
              </div>
            </Card>
          )
        })}
      </div>

      <Dialog open={dialog.open} onOpenChange={(open) => !open && setDialog({ open: false, user: null })}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-sky-600" />
              Cambiar contraseña
            </DialogTitle>
            <DialogDescription>
              {dialog.user?.displayName} · {dialog.user ? ROLE_LABELS[dialog.user.role] : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="newPassword" className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Nueva contraseña
              </Label>
              <Input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 4 caracteres"
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword" className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Confirmar contraseña
              </Label>
              <Input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite la nueva contraseña"
              />
            </div>
            {dialog.user?.role === 'admin_limitado' && (
              <div className="text-[11px] text-sky-700 bg-sky-50 border border-sky-100 rounded-lg p-2 flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                <span>
                  Esta contraseña es la que usará el administrador para ingresar a aprobar solicitudes de recarga e imprimir comprobantes de producción.
                </span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDialog({ open: false, user: null })}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              onClick={submitPassword}
              disabled={submitting}
              className="bg-sky-600 hover:bg-sky-700 text-white"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Guardando…
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 mr-2" /> Guardar contraseña
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function HuellaTab({ user }: { user: AuthUser }) {
  const [credentials, setCredentials] = useState<CredentialRow[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const { toast } = useToast()
  const fp = useFingerprint(async () => {
    await loadCreds()
  })

  const loadCreds = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/auth/fingerprint/list', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'No se pudieron cargar las huellas')
      }
      setCredentials(data.credentials || [])
    } catch (e) {
      // Ignore if not authenticated
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCreds()
  }, [loadCreds])

  const handleRegister = async () => {
    setSubmitting(true)
    const success = await fp.register()
    setSubmitting(false)
    if (success) {
      toast({
        title: 'Huella registrada',
        description: 'Ya puedes usar esta huella para ingresar como propietario o administrador.',
      })
      loadCreds()
    } else if (fp.error) {
      toast({
        title: 'No se pudo registrar',
        description: fp.error,
        variant: 'destructive',
      })
    }
  }

  const handleDelete = async (credId: string) => {
    if (!confirm('¿Eliminar esta huella registrada? Ya no se podrá usar para ingresar.')) return
    try {
      const res = await fetch(`/api/auth/fingerprint/delete?credentialId=${encodeURIComponent(credId)}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo eliminar')
      }
      toast({ title: 'Huella eliminada', description: 'La credencial biométrica fue removida.' })
      loadCreds()
    } catch (e) {
      toast({
        title: 'Error',
        description: e instanceof Error ? e.message : 'Intenta nuevamente',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="space-y-4 fade-in">
      <Card className="p-5 bg-gradient-to-br from-sky-600 to-sky-800 text-white border-0 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/10 mb-3 relative overflow-hidden">
          <Fingerprint className={`w-9 h-9 text-white ${submitting || fp.registering ? 'fp-pulse' : ''}`} />
          {submitting && <div className="fp-scanline" />}
        </div>
        <div className="font-extrabold text-lg">Registrar mi huella digital</div>
        <div className="text-xs text-sky-100 mt-1 mb-4 max-w-md mx-auto">
          Registra tu huella (Touch ID, Windows Hello o sensor biométrico) para ingresar como propietario sin contraseña.
          El administrador también puede registrar su propia huella desde su sesión.
        </div>
        <Button
          onClick={handleRegister}
          disabled={submitting || fp.registering}
          className="bg-white text-sky-700 hover:bg-sky-50 font-bold h-11 px-6"
        >
          {submitting || fp.registering ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Esperando sensor…
            </>
          ) : (
            <>
              <Plus className="w-4 h-4 mr-2" /> Registrar nueva huella
            </>
          )}
        </Button>
        {fp.error && (
          <div className="mt-3 text-xs text-rose-100 bg-rose-500/20 border border-rose-400/30 rounded-lg p-2">
            {fp.error}
          </div>
        )}
      </Card>

      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
          <Fingerprint className="w-4 h-4 text-sky-600" />
          Huellas registradas
        </h3>
        <Button onClick={loadCreds} variant="ghost" size="sm" className="text-slate-500 hover:text-sky-600 h-8 px-2">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-10 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mb-2" />
          <div className="text-xs font-bold">Cargando…</div>
        </div>
      ) : credentials.length === 0 ? (
        <Card className="p-6 text-center border-slate-200 bg-white">
          <Fingerprint className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <div className="font-bold text-slate-700 text-sm">No tienes huellas registradas</div>
          <div className="text-xs text-slate-500 mt-1">
            Usa el botón de arriba para registrar tu primera huella.
          </div>
        </Card>
      ) : (
        <div className="space-y-2">
          {credentials.map((c) => (
            <Card key={c.id} className="p-3 border-slate-200 bg-white flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center flex-shrink-0">
                <Fingerprint className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-slate-800">
                  {c.deviceType || 'Sensor biométrico'}
                </div>
                <div className="text-[11px] text-slate-500 font-mono truncate">
                  {c.credentialId.slice(0, 24)}…
                </div>
                <div className="text-[10px] text-slate-400">
                  Registrada el {new Date(c.createdAt).toLocaleString('es-BO')}
                </div>
              </div>
              <Button
                onClick={() => handleDelete(c.credentialId)}
                size="sm"
                variant="ghost"
                className="text-rose-500 hover:bg-rose-50 h-8 px-2"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </Card>
          ))}
        </div>
      )}

      <div className="text-[11px] text-slate-500 bg-slate-100 rounded-lg p-3 flex items-start gap-2">
        <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5 text-slate-400" />
        <div>
          <strong>Seguridad:</strong> Las huellas se almacenan localmente en este dispositivo usando WebAuthn.
          El sistema nunca guarda la imagen ni el patrón biométrico real, solo una credencial criptográfica que solo funciona en este navegador.
        </div>
      </div>
    </div>
  )
}
