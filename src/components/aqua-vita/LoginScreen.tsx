'use client'

import { useState, useEffect } from 'react'
import { Droplet, Fingerprint, KeyRound, ShieldCheck, Loader2, ArrowRight, UserCog, Crown } from 'lucide-react'
import { useFingerprint } from '@/hooks/use-fingerprint'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import type { AuthUser } from '@/hooks/use-auth'

type Role = 'propietario' | 'admin_limitado'

const ROLE_CARDS: { role: Role; title: string; subtitle: string; icon: typeof Crown; username: string }[] = [
  { role: 'propietario', title: 'Propietario', subtitle: 'Acceso total · configura contraseñas y huella', icon: Crown, username: 'propietario' },
  { role: 'admin_limitado', title: 'Administrador', subtitle: 'Aprueba solicitudes · imprime comprobantes', icon: UserCog, username: 'admin' },
]

interface LoginScreenProps {
  onLogin: (user: AuthUser) => void
}

export function LoginScreen({ onLogin }: LoginScreenProps) {
  const [selectedRole, setSelectedRole] = useState<Role | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [webauthnSupported, setWebauthnSupported] = useState(false)
  const { toast } = useToast()

  const fp = useFingerprint(async () => {
    const res = await fetch('/api/auth/me', { cache: 'no-store' })
    const data = await res.json()
    if (data.user) {
      toast({ title: 'Bienvenido', description: `Acceso concedido a ${data.user.displayName}` })
      onLogin(data.user)
    }
  })

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setWebauthnSupported(
        window.PublicKeyCredential !== undefined &&
          typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function',
      )
    }
  }, [])

  const selectRole = (role: Role, defaultUsername: string) => {
    setSelectedRole(role)
    setUsername(defaultUsername)
    setPassword('')
    fp.clearError()
  }

  const supportsFingerprint = webauthnSupported

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!username || !password) {
      toast({ title: 'Faltan datos', description: 'Ingresa usuario y contraseña', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Credenciales incorrectas')
      }
      toast({ title: 'Acceso concedido', description: `Bienvenido, ${data.user.displayName}` })
      onLogin(data.user)
    } catch (e) {
      toast({
        title: 'Acceso denegado',
        description: e instanceof Error ? e.message : 'Error al iniciar sesión',
        variant: 'destructive',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleFingerprintLogin = async () => {
    if (!selectedRole) return
    const success = await fp.verify({ username })
    if (!success && fp.error) {
      toast({
        title: 'Huella no reconocida',
        description: fp.error,
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-sky-50 via-white to-sky-100">
      <header className="px-5 py-4 flex items-center justify-between bg-slate-900 text-white sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-sky-600 flex items-center justify-center">
            <Droplet className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight">Aqua Vita</div>
            <div className="text-[10px] text-slate-300 uppercase tracking-widest font-bold">Acceso por Roles</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-sky-300">
          <ShieldCheck className="w-4 h-4" />
          <span>Acceso seguro</span>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-5 py-8">
        <div className="w-full max-w-md">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-sky-500 to-sky-700 shadow-lg shadow-sky-500/30 mb-4">
              <Droplet className="w-10 h-10 text-white" />
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900">Bienvenido</h1>
            <p className="text-sm text-slate-500 mt-1">Selecciona tu rol para continuar</p>
          </div>

          {!selectedRole && (
            <div className="grid gap-3 fade-in">
              {ROLE_CARDS.map(({ role, title, subtitle, icon: Icon, username: u }) => (
                <button
                  key={role}
                  onClick={() => selectRole(role, u)}
                  className="group flex items-center gap-4 p-4 rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-md hover:border-sky-300 transition-all text-left active:scale-[0.98]"
                >
                  <div className="w-12 h-12 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600 group-hover:bg-sky-100 transition-colors flex-shrink-0">
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-900">{title}</div>
                    <div className="text-xs text-slate-500 truncate">{subtitle}</div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-slate-300 group-hover:text-sky-500 group-hover:translate-x-0.5 transition-all" />
                </button>
              ))}
              <div className="mt-2 p-3 rounded-xl bg-sky-50 border border-sky-100 text-xs text-sky-700 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <div>
                  <strong>Contraseña inicial:</strong> <code className="font-mono bg-white px-1.5 py-0.5 rounded">admin123</code> para todos los roles. El propietario puede cambiarla después.
                </div>
              </div>
            </div>
          )}

          {selectedRole && (
            <form onSubmit={handlePasswordLogin} className="space-y-4 fade-in">
              <button
                type="button"
                onClick={() => setSelectedRole(null)}
                className="text-xs text-slate-500 hover:text-sky-600 font-bold uppercase tracking-wide"
              >
                ← Cambiar de rol
              </button>

              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                  <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600">
                    {(() => {
                      const card = ROLE_CARDS.find((r) => r.role === selectedRole)!
                      const Icon = card.icon
                      return <Icon className="w-5 h-5" />
                    })()}
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">
                      {ROLE_CARDS.find((r) => r.role === selectedRole)!.title}
                    </div>
                    <div className="text-xs text-slate-500">
                      {ROLE_CARDS.find((r) => r.role === selectedRole)!.subtitle}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="username" className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Usuario
                  </Label>
                  <Input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="usuario"
                    autoComplete="username"
                    required
                    className="h-11"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password" className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Contraseña
                  </Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    autoComplete="current-password"
                    required
                    className="h-11"
                    autoFocus
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 bg-sky-600 hover:bg-sky-700 text-white font-bold"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Verificando…
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4 mr-2" /> Ingresar con contraseña
                    </>
                  )}
                </Button>

                {supportsFingerprint && (
                  <>
                    <div className="relative my-2">
                      <div className="absolute inset-0 flex items-center">
                        <span className="w-full border-t border-slate-200" />
                      </div>
                      <div className="relative flex justify-center text-xs uppercase">
                        <span className="bg-white px-3 text-slate-400 font-bold tracking-wide">o</span>
                      </div>
                    </div>

                    <Button
                      type="button"
                      onClick={handleFingerprintLogin}
                      disabled={fp.verifying}
                      variant="outline"
                      className="w-full h-11 border-sky-200 text-sky-700 hover:bg-sky-50 font-bold"
                    >
                      {fp.verifying ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Esperando huella…
                        </>
                      ) : (
                        <>
                          <Fingerprint className="w-5 h-5 mr-2" /> Ingresar con huella
                        </>
                      )}
                    </Button>

                    {fp.error && (
                      <div className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-lg p-2">
                        {fp.error}
                      </div>
                    )}
                  </>
                )}

                {!webauthnSupported && (
                  <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg p-2">
                    Tu navegador no soporta autenticación biométrica. Usa la contraseña o prueba con Chrome/Edge + Touch ID / Windows Hello.
                  </div>
                )}
              </div>
            </form>
          )}
        </div>
      </main>

      <footer className="py-3 text-center text-[11px] text-slate-400 font-bold uppercase tracking-widest">
        Aqua Vita · Distribución inteligente
      </footer>
    </div>
  )
}
