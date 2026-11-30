'use client'

import { Loader2, Droplet } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { LoginScreen } from '@/components/aqua-vita/LoginScreen'
import { AdminDashboard } from '@/components/aqua-vita/AdminDashboard'
import { PropietarioDashboard } from '@/components/aqua-vita/PropietarioDashboard'

export default function Home() {
  const { user, loading, logout, refresh } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 text-slate-400 gap-3">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 to-sky-700 flex items-center justify-center shadow-lg shadow-sky-500/30">
          <Droplet className="w-7 h-7 text-white" />
        </div>
        <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
        <div className="text-xs font-bold uppercase tracking-widest">Cargando Aqua Vita…</div>
      </div>
    )
  }

  if (!user) {
    return <LoginScreen onLogin={refresh} />
  }

  const handleLogout = async () => {
    await logout()
    await refresh()
  }

  switch (user.role) {
    case 'propietario':
      return <PropietarioDashboard user={user} onLogout={handleLogout} />
    case 'admin_limitado':
      return <AdminDashboard user={user} onLogout={handleLogout} />
    default:
      return <LoginScreen onLogin={refresh} />
  }
}
