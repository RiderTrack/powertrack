import { useEffect, useState } from 'react'
import { TemaProvider } from '@/core/theme/TemaProvider'
import { AuthProvider } from '@/core/auth/useAuth'
import { ToastProvider } from '@/components/ui/Toast'
import { Header } from '@/components/layout/Header'
import { BottomNav } from '@/components/layout/BottomNav'
import { DashboardView } from '@/views/DashboardView'
import { LuzView } from '@/views/LuzView'
import { PantallaView } from '@/views/PantallaView'
import { AjustesView } from '@/views/AjustesView'
import { arranqueNativo } from '@/core/natives/plataforma'
import { pedirPermisoNotificaciones } from '@/core/notificaciones/notificaciones'
import { gestorPantalla } from '@/core/pantalla/wakeLock'
import type { PestannaId } from '@/types'

// ═══════════════════════════════════════════════════════════
// ⚡ ORQUESTADOR — PowerTrack:
// providers → pestañas (Inicio · Luz · Pantalla · Ajustes) +
// toasts + arranque nativo + restauración del wake lock.
// ═══════════════════════════════════════════════════════════

export default function App() {
  return (
    <TemaProvider>
      <AuthProvider>
        <ToastProvider>
          <Contenido />
        </ToastProvider>
      </AuthProvider>
    </TemaProvider>
  )
}

function Contenido() {
  const [pestanna, setPestanna] = useState<PestannaId>('inicio')

  useEffect(() => {
    arranqueNativo()
    pedirPermisoNotificaciones()
    // rearma el modo de pantalla guardado (ej: "cargando")
    void gestorPantalla.restaurar()
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <Header />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-28 pt-5">
        {pestanna === 'inicio' && <DashboardView irA={setPestanna} />}
        {pestanna === 'luz' && <LuzView irA={setPestanna} />}
        {pestanna === 'pantalla' && <PantallaView />}
        {pestanna === 'ajustes' && <AjustesView />}
      </main>
      <BottomNav activa={pestanna} alCambiar={setPestanna} />
    </div>
  )
}
