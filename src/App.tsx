import { useEffect, useState } from 'react'
import { TemaProvider } from '@/core/theme/TemaProvider'
import { AuthProvider } from '@/core/auth/useAuth'
import { ToastProvider } from '@/components/ui/Toast'
import { Header } from '@/components/layout/Header'
import { BottomNav } from '@/components/layout/BottomNav'
import { Actualizador } from '@/components/actualizacion/Actualizador'
import { DashboardView } from '@/views/DashboardView'
import { LuzView } from '@/views/LuzView'
import { PantallaView } from '@/views/PantallaView'
import { AjustesView } from '@/views/AjustesView'
import { gestorPantalla } from '@/core/pantalla/wakeLock'
import { leer } from '@/core/storage/almacenamiento'
import { programarRecordatorio } from '@/core/natives/recordatorio'
import type { PestannaId } from '@/types'

// ═══════════════════════════════════════════════════════════
// ⚡ ORQUESTADOR — PowerTrack:
// providers → pestañas (Inicio · Luz · Pantalla · Ajustes) +
// toasts + restauración del wake lock.
//
// v1.0.3: "Descargar e instalar" hace todo in-app (progreso +
// instalador de Android directo). v1.0.2: <Actualizador /> revisa
// GitHub al abrir la app y si hay un build más nuevo abre el modal.
// v1.0.1: sin llamadas nativas al arrancar (splash/status bar/
// google-auth) — eliminan posibles cierres en ciertos móviles.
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
    // rearma el modo de pantalla guardado (ej: "cargando")
    void gestorPantalla.restaurar()
  }, [])

  // v1.0.5 — rearma la alarma nativa del recordatorio de lectura
  // a los 5 s de abrir (idempotente: cubre el caso de "forzar
  // detención" de Android, que borra las alarmas de la app).
  useEffect(() => {
    const t = window.setTimeout(() => {
      const guardada = leer<{ activo: boolean; hora: number; minuto: number }>('recordatorio', {
        activo: false,
        hora: 19,
        minuto: 0,
      })
      if (guardada.activo) void programarRecordatorio(guardada.hora, guardada.minuto)
    }, 5000)
    return () => window.clearTimeout(t)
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
      <Actualizador />
    </div>
  )
}
