import { useEffect, useState } from 'react'
import { MousePointerClick, ShieldAlert } from 'lucide-react'
import { esNativo, vibrar } from '@/core/natives/plataforma'
import { abrirAjustesEncima, estadoVigilante } from '@/core/natives/vigilante'
import { Boton } from '@/components/ui/Boton'
import { useToast } from '@/components/ui/Toast'

// ═══════════════════════════════════════════════════════════
// 🟢 v1.0.8 — AVISO DE PERMISO PARA LA BURBUJITA: cuando el
// vigilante de pantalla corre pero falta el permiso «Mostrar
// sobre otras apps», este cartel amarillo aparece solo en la
// pestaña Pantalla. Con ese permiso, la burbujita verde «ON»
// flota sobre la app en uso (Termux incluido) y sostiene la
// pantalla desde afuera — es el mecanismo que faltaba para que
// NO se apague con otras apps en primer plano.
// ═══════════════════════════════════════════════════════════

export function PermisoBurbuja() {
  const { mostrar } = useToast()
  const nativo = esNativo()
  const [falta, setFalta] = useState(false)

  // latido + re-chequeo al volver de los ajustes
  useEffect(() => {
    if (!nativo) return
    const chequear = () => {
      void estadoVigilante().then((e) => {
        setFalta(!!e && e.corriendo && e.permisoEncima === false)
      })
    }
    chequear()
    const t = window.setInterval(chequear, 4000)
    document.addEventListener('visibilitychange', chequear)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', chequear)
    }
  }, [nativo])

  if (!nativo || !falta) return null

  async function pedir() {
    vibrar()
    const ok = await abrirAjustesEncima()
    if (!ok) {
      mostrar('No pude abrir el ajuste — buscá «Mostrar sobre otras apps»', 'error', 4000)
      return
    }
    mostrar('Activá «Permitir mostrar sobre otras apps» para PowerTrack', 'info', 5000)
  }

  return (
    <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
      <div className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="min-w-0">
          <p>
            <b>Un permisito más para la burbujita 🟢</b> — para que la pantalla <b>NO se apague</b> mientras
            usás <b>Termux</b> u otras apps, Android pide activar <b>«Mostrar sobre otras apps»</b> —{' '}
            <b>una sola vez</b>. Con eso aparece una burbujita verde <b>«ON»</b> sobre la app en uso que
            sostiene la pantalla encendida desde afuera.
          </p>
          <p className="mt-1 flex items-center gap-1 text-[11px] opacity-80">
            <MousePointerClick className="h-3 w-3" /> la burbujita se arrastra con el dedo y al tocarla
            abre PowerTrack.
          </p>
          <Boton variante="primario" tamano="sm" className="mt-2 w-full" onClick={() => void pedir()}>
            Permitir burbujita (una sola vez)
          </Boton>
        </div>
      </div>
    </div>
  )
}
