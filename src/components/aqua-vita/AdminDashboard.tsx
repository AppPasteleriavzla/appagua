'use client'

import { ClipboardCheck, Factory } from 'lucide-react'
import { Topbar } from './Topbar'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { SolicitudesView } from './SolicitudesView'
import { ProduccionView } from './ProduccionView'
import type { AuthUser } from '@/hooks/use-auth'

interface AdminDashboardProps {
  user: AuthUser
  onLogout: () => void
}

export function AdminDashboard({ user, onLogout }: AdminDashboardProps) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Topbar
        user={user}
        onLogout={onLogout}
        title="Aqua Vita"
        subtitle="Administración · solicitudes y producción"
      />

      <Tabs defaultValue="solicitudes" className="flex-1 flex flex-col">
        <div className="bg-white border-b border-slate-200 px-3 sticky top-[57px] z-20">
          <TabsList className="bg-transparent h-auto p-0 gap-1 overflow-x-auto w-full justify-start">
            <TabsTrigger
              value="solicitudes"
              className="data-[state=active]:bg-sky-50 data-[state=active]:text-sky-700 rounded-lg px-3 py-2 text-xs font-bold gap-1.5"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              Solicitudes de recarga
            </TabsTrigger>
            <TabsTrigger
              value="produccion"
              className="data-[state=active]:bg-sky-50 data-[state=active]:text-sky-700 rounded-lg px-3 py-2 text-xs font-bold gap-1.5"
            >
              <Factory className="w-3.5 h-3.5" />
              Producción · comprobantes
            </TabsTrigger>
          </TabsList>
        </div>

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
