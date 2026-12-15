import { useEffect, useState } from 'react'
import { BatteryCharging, BatteryLow, Bluetooth, Flame, Infinity as Infinito, MoonStar, PowerOff, ShieldAlert, Timer } from 'lucide-react'
import { gestorPantalla } from '@/core/pantalla/wakeLock'
import { vibrar } from '@/core/natives/plataforma'
import { AppsPrimerPlano } from '@/components/pantalla/AppsPrimerPlano'
import { PermisoBurbuja } from '@/components/pantalla/PermisoBurbuja'
import { Boton } from '@/components/ui/Boton'
import { KPI } from '@/components/ui/KPI'
import { useToast } from '@/components/ui/Toast'
import type { ModoPantalla } from '@/types'

// ═══════════════════════════════════════════════════════════
// 🖥️ PANTALLA — control del Wake Lock para el celular servidor:
// mantené la pantalla encendida mientras PowerTrack esté en
// primer plano (modo vela para atenuar y cuidar el AMOLED).
// v1.0.4: + "Apps en primer plano" — vigilante NATIVO que
// mantiene la pantalla mientras Termux (o las apps elegidas)
// estén en uso, aunque PowerTrack esté cerrada.
// Ideal: celular secundario enchufado 24/7 corriendo Termux.
// ═══════════════════════════════════════════════════════════

const MODOS: Array<{ id: ModoPantalla; etiqueta: string; icono: typeof PowerOff; ayuda: string }> = [
  { id: 'apagado', etiqueta: 'Apagado', icono: PowerOff, ayuda: 'sin bloqueo — la pantalla duerme normal' },
  { id: 'siempre', etiqueta: 'Siempre', icono: Infinito, ayuda: 'pantalla encendida TODO el tiempo — el servicio nativo la sostiene y una burbujita verde «ON» flota sobre la app que uses (necesita el permiso «Mostrar sobre otras apps», el botón amarillo lo pide)' },
  { id: 'cargando', etiqueta: 'Cargando', icono: BatteryCharging, ayuda: 'solo mientras esté enchufado al cargador' },
  { id: 'bluetooth', etiqueta: 'Bluetooth', icono: Bluetooth, ayuda: 'mientras haya Bluetooth disponible (experimental)' },
  { id: 'temporizador', etiqueta: 'Temporizador', icono: Timer, ayuda: 'durante N minutos con cuenta regresiva' },
]

const MINUTOS_RAPIDOS = [15, 30, 60, 120, 240]

export function PantallaView() {
  const { mostrar } = useToast()
  const [, setTick] = useState(0)
  const gestor = gestorPantalla
  const e = gestor.estado

  useEffect(() => {
    const desuscribir = gestor.suscribir(() => setTick((t) => t + 1))
    return desuscribir
  }, [gestor])

  async function cambiarModo(modo: ModoPantalla) {
    vibrar()
    await gestor.fijarModo(modo)
    switch (modo) {
      case 'apagado':
        mostrar('Pantalla: bloqueo liberado', 'info')
        break
      case 'siempre':
        mostrar('Pantalla SIEMPRE encendida — nativo + burbujita 🟢 sobre la app que uses', 'ok', 3600)
        break
      case 'cargando':
        mostrar(
          e.cargando === true ? 'Manteniendo pantalla (enchufado)' : 'Listo: se activará cuando enchufes',
          e.cargando === true ? 'ok' : 'info',
        )
        break
      case 'bluetooth':
        mostrar('Modo Bluetooth activado (experimental)', 'info')
        break
      case 'temporizador':
        mostrar(`Pantalla encendida por ${gestor.estado.minutos} min`, 'ok', 3200)
        break
    }
  }

  function toggleVela() {
    vibrar('media')
    gestor.fijarVela(!e.vela)
    mostrar(e.vela ? 'Modo vela desactivado' : 'Modo vela: pantalla atenuada (sigue encendida)', 'ok')
  }

  async function cambiarMinutos(n: number) {
    vibrar()
    await gestor.fijarMinutos(n)
    if (e.modo === 'temporizador') mostrar(`Temporizador reiniciado: ${n} min`, 'info')
  }

  return (
    <div className="space-y-4">
      {/* Estado */}
      <section className="grid grid-cols-2 gap-3">
        <KPI
          icono={e.activo ? <MoonStar className="h-4 w-4" /> : <PowerOff className="h-4 w-4" />}
          etiqueta="Wake Lock"
          valor={e.activo ? 'ACTIVO' : e.modo === 'apagado' ? 'Libre' : 'En espera'}
          detalle={e.activo ? e.motivo : e.soporte ? `modo: ${e.modo}` : 'no soportado acá'}
        />
        <KPI
          icono={e.cargando ? <BatteryCharging className="h-4 w-4" /> : <BatteryLow className="h-4 w-4" />}
          etiqueta="Batería"
          valor={e.cargando === null ? '—' : e.cargando ? 'Enchufado' : 'Con batería'}
          detalle={e.nivelBateria !== null ? `${e.nivelBateria}%` : 'sin datos'}
        />
      </section>

      {/* Aviso de soporte */}
      {!e.soporte && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2.5 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Este navegador/WebView no soporta la Wake Lock API — los modos de arriba solo funcionan en <b>Chrome</b>
              (mismo repo, GitHub Pages). En el <b>APK</b> usá <b>«Siempre»</b> o <b>«Apps en primer plano»</b>
              (nativos): funcionan siempre y hasta para otras apps como Termux.
            </p>
          </div>
        </div>
      )}

      {/* Selector de modo */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-neutral-400">Mantener pantalla</h2>
        <div className="grid grid-cols-2 gap-2">
          {MODOS.map(({ id, etiqueta, icono: Icono, ayuda }) => {
            const activoAhora = e.modo === id
            return (
              <button
                key={id}
                onClick={() => cambiarModo(id)}
                title={ayuda}
                className={`flex h-16 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold transition-all active:scale-95 ${
                  activoAhora
                    ? 'bg-acento text-black shadow-sm'
                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'
                }`}
              >
                <Icono className="h-5 w-5" />
                {etiqueta}
              </button>
            )
          })}
        </div>

        {/* Config del temporizador */}
        {e.modo === 'temporizador' && (
          <div className="mt-3 rounded-xl bg-neutral-50 p-3 dark:bg-neutral-800">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">Duración</p>
              {e.minutosRestantes !== null && (
                <p className="text-xs font-bold tabular-nums text-acento">
                  {e.minutosRestantes} min restantes
                </p>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {MINUTOS_RAPIDOS.map((m) => (
                <button
                  key={m}
                  onClick={() => cambiarMinutos(m)}
                  className={`h-8 rounded-lg px-3 text-xs font-semibold transition-all active:scale-95 ${
                    e.minutos === m
                      ? 'bg-acento text-black'
                      : 'bg-neutral-200 text-neutral-600 hover:bg-neutral-300 dark:bg-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {m < 60 ? `${m} min` : `${m / 60} h`}
                </button>
              ))}
              <div className="flex h-8 items-center gap-1 rounded-lg bg-neutral-200 px-2 dark:bg-neutral-700">
                <input
                  type="number"
                  min="1"
                  max="720"
                  value={e.minutos}
                  onChange={(ev) => gestor.fijarMinutos(Number(ev.target.value) || 60)}
                  className="w-14 bg-transparent text-xs font-semibold tabular-nums outline-none"
                  aria-label="Minutos personalizados"
                />
                <span className="text-xs text-neutral-500 dark:text-neutral-400">min</span>
              </div>
            </div>
          </div>
        )}

        {/* Estado bluetooth */}
        {e.modo === 'bluetooth' && (
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Bluetooth disponible: <b>{e.bluetoothDisponible === null ? 'desconocido' : e.bluetoothDisponible ? 'sí' : 'no'}</b> — se re-verifica cada 30 s.
          </p>
        )}
      </section>

      {/* v1.0.8 — permiso de la burbujita (aparece solo si falta) */}
      <PermisoBurbuja />

      {/* v1.0.4 — vigilante nativo para otras apps (ej. Termux) */}
      <AppsPrimerPlano />

      {/* Modo vela */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-900 dark:text-white">
              <Flame className="h-4 w-4 text-acento" /> Modo vela
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Atenúa la pantalla casi a negro sin soltar el bloqueo — cuidá el AMOLED de tu celular servidor.
            </p>
          </div>
          <button
            onClick={toggleVela}
            role="switch"
            aria-checked={e.vela}
            aria-label="Modo vela"
            className={`h-8 w-14 shrink-0 rounded-full transition-colors ${
              e.vela ? 'bg-acento' : 'bg-neutral-300 dark:bg-neutral-700'
            }`}
          >
            <span
              className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                e.vela ? 'translate-x-7' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Cómo funciona */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 text-sm leading-relaxed text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-neutral-400">Cómo funciona</h2>
        <ul className="space-y-2">
          <li>
            <b>Modo «Siempre» (v1.0.7/v1.0.8, nativo):</b> un servicio propio sostiene la pantalla encendida{' '}
            <b>todo el tiempo</b>, incluso con PowerTrack en segundo plano o cerrada — y se rearma solo al
            reiniciar el teléfono. Así tu Termux con pm2 y los bots de WhatsApp nunca se reinician.
          </li>
          <li>
            <b>Burbuja flotante (v1.0.8, 🟢):</b> mientras sostiene la pantalla con otra app en uso, una{' '}
            <b>burbujita verde «ON»</b> flota sobre Termux (o la app que estés cuidando): <b>arrastrala</b>{' '}
            donde quieras y <b>tocala</b> para volver a PowerTrack. Requiere el permiso{' '}
            <b>«Mostrar sobre otras apps»</b> (una sola vez) — el aviso amarillo de arriba aparece si falta.
          </li>
          <li>
            <b>v1.0.4 — Apps en primer plano (nativo):</b> a diferencia de los modos de arriba, el vigilante corre
            <b>fuera de la WebView</b> — funciona en el APK siempre, y sigue cuidando la pantalla mientras usás
            <b>otras apps</b> como Termux (elegilo más arriba en «Apps en primer plano»).
          </li>
          <li>
            <b>Si cambiás de app</b> el bloqueo se libera (así funciona la API), pero al volver a PowerTrack se <b>rearma solo</b> según tu modo.
          </li>
          <li>
            <b>Recomendado para el celular servidor:</b> modo <b>Cargando</b> (está enchufado 24/7) + <b>modo vela</b> para no quemar la pantalla.
          </li>
          <li>
            En Termux seguí usando <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">termux-wake-lock</code> para el CPU — esta app cubre la <b>pantalla</b>, entre ambas tu mini-servidor queda completo.
          </li>
          <li>El modo queda guardado: al abrir la app se rearma solo según lo que elegiste.</li>
        </ul>
      </section>

      {e.vela && (
        <Boton
          variante="secundario"
          className="w-full"
          icono={<Flame className="h-4 w-4" />}
          onClick={toggleVela}
        >
          Quitar modo vela (ver pantalla normal)
        </Boton>
      )}
    </div>
  )
}
