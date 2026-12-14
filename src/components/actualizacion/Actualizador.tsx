import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { APP_VERSION, APP_BUILD } from '@/version'
import { APK_URL, buscarActualizacion, type InfoRelease } from '@/services/actualizador'
import { Modal } from '@/components/ui/Modal'
import { Boton } from '@/components/ui/Boton'
import { vibrar, abrirURL } from '@/core/natives/plataforma'

// ═══════════════════════════════════════════════════════════
// ⚡ ACTUALIZADOR IN-APP — se monta una sola vez en App.tsx.
// Al abrir la app pregunta (silencioso) a GitHub Releases cuál
// es el último build; si es más nuevo que el instalado, abre
// este modal con descarga directa del APK.
//
// "Ahora no" guarda el build rechazado → no vuelve a molestar
// para ese mismo build (en Ajustes siempre podés re-buscar).
// ═══════════════════════════════════════════════════════════

const CLAVE_IGNORADO = 'powertrack_update_ignorado'

export function Actualizador() {
  const [info, setInfo] = useState<InfoRelease | null>(null)
  const [abierto, setAbierto] = useState(false)

  useEffect(() => {
    let vivo = true
    void buscarActualizacion(APP_BUILD).then((r) => {
      if (!vivo || r.estado !== 'disponible') return
      setInfo(r.actual)
      const ignorado = Number(localStorage.getItem(CLAVE_IGNORADO) ?? 0)
      if (ignorado !== r.actual.build) {
        // pequeño delay: deja que la app pinte primero
        window.setTimeout(() => setAbierto(true), 900)
      }
    })
    return () => {
      vivo = false
    }
  }, [])

  function descartar() {
    if (!info) return
    try {
      localStorage.setItem(CLAVE_IGNORADO, String(info.build))
    } catch {
      /* sin espacio — no importa, solo volverá a avisar */
    }
    setAbierto(false)
  }

  async function descargar() {
    vibrar()
    await abrirURL(APK_URL)
  }

  if (!info) return null

  return (
    <Modal abierto={abierto} onCerrar={() => setAbierto(false)} titulo="⚡ Nueva actualización disponible">
      <div className="space-y-4">
        <div>
          <p className="text-sm font-bold text-neutral-900 dark:text-white">{info.titulo}</p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Tenés instalada la v{APP_VERSION} (build {APP_BUILD}) — esta es la build {info.build}.
          </p>
        </div>

        <ol className="space-y-2 rounded-xl bg-neutral-50 p-3 text-sm leading-relaxed text-neutral-600 dark:bg-neutral-800/60 dark:text-neutral-300">
          <li>
            <b>1.</b> Tocá <b>Descargar</b> — se abre el navegador y baja el APK (~6 MB).
          </li>
          <li>
            <b>2.</b> Al terminar, abrí la <b>notificación de descarga</b> (o el archivo desde Descargas).
          </li>
          <li>
            <b>3.</b> Tocá <b>Instalar</b> — se instala ENCIMA de la actual: tus lecturas, ajustes y token quedan intactos.
          </li>
        </ol>

        <Boton tamano="lg" className="w-full" icono={<Download className="h-5 w-5" />} onClick={descargar}>
          Descargar actualización
        </Boton>

        <button
          type="button"
          onClick={descartar}
          className="w-full text-center text-sm font-medium text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
        >
          Ahora no — seguir con la versión actual
        </button>
      </div>
    </Modal>
  )
}
