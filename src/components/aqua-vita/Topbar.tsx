'use client'

import { Droplet, LogOut, Fingerprint } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { AuthUser } from '@/hooks/use-auth'

interface TopbarProps {
  user: AuthUser
  onLogout: () => void
  title?: string
  subtitle?: string
}

const ROLE_LABELS: Record<string, string> = {
  propietario: 'Propietario',
  admin_limitado: 'Administrador',
}

const ROLE_BADGE_STYLES: Record<string, string> = {
  propietario: 'bg-amber-100 text-amber-800 border-amber-200',
  admin_limitado: 'bg-sky-100 text-sky-800 border-sky-200',
}

export function Topbar({ user, onLogout, title, subtitle }: TopbarProps) {
  return (
    <header className="sticky top-0 z-30 bg-slate-900 text-white">
      <div className="px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-sky-600 flex items-center justify-center flex-shrink-0">
            <Droplet className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-extrabold tracking-tight truncate">
              {title || 'Aqua Vita'}
            </div>
            {subtitle && (
              <div className="text-[10px] text-slate-300 uppercase tracking-widest font-bold truncate">
                {subtitle}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/15">
            {user.loginMethod === 'fingerprint' ? (
              <Fingerprint className="w-3.5 h-3.5 text-sky-300" />
            ) : null}
            <div className="text-xs">
              <div className="font-bold leading-tight">{user.displayName}</div>
              <div className="text-[10px] text-slate-300 leading-tight">
                {ROLE_LABELS[user.role] || user.role}
              </div>
            </div>
          </div>
          <div className={`sm:hidden px-2 py-1 rounded-md text-[10px] font-bold uppercase border ${ROLE_BADGE_STYLES[user.role] || ''}`}>
            {ROLE_LABELS[user.role]?.split(' ')[0] || user.role}
          </div>
          <Button
            onClick={onLogout}
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/10 hover:text-white h-9 px-3"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline ml-1.5 text-xs font-bold">Salir</span>
          </Button>
        </div>
      </div>
    </header>
  )
}
