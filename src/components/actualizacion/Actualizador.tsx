import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { APP_VERSION, APP_BUILD } from '@/version'
import { buscarActualizacion, type InfoRelease } from '@/services/actualizador'
import { Modal } from '@/components/ui/Modal'
import { Boton } from '@/components/ui/Boton'
import { useInstalar } from '@/components/actualizacion/useInstalar'
import { BarraDescarga } from '@/components/actualizacion/BarraDescarga'

// ═══════════════════════════════════════════════════════════
// ⚡ ACTUALIZADOR IN-APP — se monta una sola vez en App.tsx.
// Al abrir la app pregunta (silencioso) a GitHub Releases cuál
// es el último build; si es más nuevo que el instalado, abre
// este modal.
//
// v1.0.3: "Descargar e instalar" hace TODO dentro de la app —
// descarga con barra de progreso y dispara el instalador de
// Android directo (sin navegador, sin notificaciones).
//
// "Ahora no" guarda el build rechazado → no vuelve a molestar
// para ese mismo build (en Ajustes siempre podés re-buscar).
// ═══════════════════════════════════════════════════════════

const CLAVE_IGNORADO = 'powertrack_update_ignorado'

export function Actualizador() {
  const [info, setInfo] = useState<InfoRelease | null>(null)
  const [abierto, setAbierto] = useState(false)
  const { fase, bytes, total, instalar } = useInstalar()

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

  if (!info) return null
  const enCurso = fase === 'bajando' || fase === 'instalando'

  async function iniciar() {
    const como = await instalar()
    if (como === 'navegador') {
      // degradó al navegador (web o plan B) — no rompe nada
      setAbierto(false)
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={() => { if (!enCurso) setAbierto(false) }} titulo="⚡ Nueva actualización disponible">
      <div className="space-y-4">
        <div>
          <p className="text-sm font-bold text-neutral-900 dark:text-white">{info.titulo}</p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Tenés instalada la v{APP_VERSION} (build {APP_BUILD}) — esta es la build {info.build}.
          </p>
        </div>

        {fase === 'bajando' ? (
          <BarraDescarga bytes={bytes} total={total} />
        ) : fase === 'instalando' ? (
          <p className="rounded-xl bg-neutral-50 p-4 text-sm leading-relaxed text-neutral-600 dark:bg-neutral-800/60 dark:text-neutral-300">
            Abriendo el instalador… Si Android pregunta <b>“Permitir instalar apps desconocidas”</b> (o “desde esta fuente”), aceptalo <b>una sola vez</b> y volvé a tocar <b>Instalar</b>.
          </p>
        ) : fase === 'fallo' ? (
          <p className="rounded-xl bg-red-50 p-4 text-sm leading-relaxed text-red-600 dark:bg-red-950/40 dark:text-red-300">
            No se pudo abrir el instalador. Reintentá — y si vuelve a fallar, en Ajustes podés bajar el APK desde el navegador.
          </p>
        ) : (
          <ol className="space-y-2 rounded-xl bg-neutral-50 p-3 text-sm leading-relaxed text-neutral-600 dark:bg-neutral-800/60 dark:text-neutral-300">
            <li>
              <b>1.</b> Tocá <b>Descargar e instalar</b> — todo pasa adentro de la app (~6 MB), con barra de progreso.
            </li>
            <li>
              <b>2.</b> Si Android pide <b>“Permitir instalar apps desconocidas”</b>, aceptalo una vez — después instala solo.
            </li>
            <li>
              <b>3.</b> Se instala <b>ENCIMA</b> de la actual: lecturas, ajustes y token quedan intactos.
            </li>
          </ol>
        )}

        {fase !== 'bajando' && fase !== 'instalando' && (
          <Boton
            tamano="lg"
            className="w-full"
            icono={<Download className="h-5 w-5" />}
            variante={fase === 'fallo' ? 'secundario' : 'primario'}
            onClick={() => void iniciar()}
          >
            {fase === 'fallo' ? 'Reintentar' : 'Descargar e instalar'}
          </Boton>
        )}

        <button
          type="button"
          onClick={descartar}
          disabled={enCurso}
          className="w-full text-center text-sm font-medium text-neutral-500 hover:text-neutral-700 disabled:opacity-40 dark:hover:text-neutral-300"
        >
          Ahora no — seguir con la versión actual
        </button>
      </div>
    </Modal>
  )
}
