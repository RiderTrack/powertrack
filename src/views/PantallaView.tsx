import { useEffect, useState } from 'react'
import { BatteryCharging, BatteryLow, Bluetooth, Flame, Infinity as Infinito, MoonStar, Smartphone, PowerOff, ShieldAlert, Timer } from 'lucide-react'
import { gestorPantalla } from '@/core/pantalla/wakeLock'
import { vibrar } from '@/core/natives/plataforma'
import { AppsPrimerPlano } from '@/components/pantalla/AppsPrimerPlano'
import { PermisoBurbuja } from '@/components/pantalla/PermisoBurbuja'
import { Boton } from '@/components/ui/Boton'
import { KPI } from '@/components/ui/KPI'
import { useToast } from '@/components/ui/Toast'
import type { OpcionPantalla } from '@/types'

// ═══════════════════════════════════════════════════════════
// 🖥️ PANTALLA — v1.0.9: OPCIONES INDEPENDIENTES (como las
// apps pro): «Siempre», «Mientras carga», «Apps en primer
// plano» y más, cada una con su interruptor — prendé TODAS
// las que quieras a la vez. En el APK un SERVICIO nativo
// sostiene la pantalla si CUALQUIERA se cumple.
// ═══════════════════════════════════════════════════════════

const MINUTOS_RAPIDOS = [15, 30, 60, 120, 240]

function FilaOpcion({
  icono: Icono,
  titulo,
  desc,
  activo,
  onToggle,
  deshabilitado = false,
}: {
  icono: typeof PowerOff
  titulo: string
  desc: string
  activo: boolean
  onToggle: (activar: boolean) => void
  deshabilitado?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl bg-neutral-50 px-3 py-2.5 dark:bg-neutral-800/60">
      <div className="flex min-w-0 items-start gap-2.5">
        <Icono className="mt-0.5 h-4 w-4 shrink-0 text-acento" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-neutral-900 dark:text-white">{titulo}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">{desc}</p>
        </div>
      </div>
      <button
        onClick={() => onToggle(!activo)}
        role="switch"
        aria-checked={activo}
        aria-label={titulo}
        disabled={deshabilitado}
        className={`h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-40 ${
          activo ? 'bg-acento' : 'bg-neutral-300 dark:bg-neutral-700'
        }`}
      >
        <span
          className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${
            activo ? 'translate-x-7' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  )
}

export function PantallaView() {
  const { mostrar } = useToast()
  const [, setTick] = useState(0)
  const gestor = gestorPantalla
  const e = gestor.estado

  useEffect(() => {
    const desuscribir = gestor.suscribir(() => setTick((t) => t + 1))
    return desuscribir
  }, [gestor])

  async function cambiarOpcion(opcion: OpcionPantalla, activar: boolean) {
    vibrar()
    await gestor.fijarOpcion(opcion, activar)
    switch (opcion) {
      case 'siempre':
        mostrar(
          activar ? 'Pantalla SIEMPRE encendida — nativo + burbujita 🟢' : 'Opción «Siempre» apagada',
          activar ? 'ok' : 'info',
          activar ? 3600 : 2400,
        )
        break
      case 'carga':
        mostrar(
          activar ? 'Pantalla encendida mientras cargue — se apaga al desenchufar' : 'Opción «Mientras carga» apagada',
          'info',
          3200,
        )
        break
      case 'temporizador':
        mostrar(activar ? `Pantalla encendida por ${gestor.estado.minutos} min` : 'Temporizador cancelado', 'ok', 3200)
        break
      case 'bluetooth':
        mostrar('Opción Bluetooth ' + (activar ? 'activada (experimental)' : 'desactivada'), 'info')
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
    if (e.temporizador) mostrar(`Temporizador reiniciado: ${n} min`, 'info')
  }

  const opcionesResumen = [
    e.siempre && 'siempre',
    e.carga && 'carga',
    e.temporizador && 'temporizador',
    e.bluetooth && 'bluetooth',
  ].filter(Boolean) as string[]

  return (
    <div className="space-y-4">
      {/* Estado */}
      <section className="grid grid-cols-2 gap-3">
        <KPI
          icono={e.activo ? <MoonStar className="h-4 w-4" /> : <PowerOff className="h-4 w-4" />}
          etiqueta="Wake Lock"
          valor={e.activo ? 'ACTIVO' : opcionesResumen.length > 0 ? 'En espera' : 'Libre'}
          detalle={e.activo ? e.motivo : opcionesResumen.length > 0 ? opcionesResumen.join(' + ') : 'sin opciones'}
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
              Este navegador/WebView no soporta la Wake Lock API — las opciones de abajo funcionan mejor en <b>Chrome</b>{' '}
              (mismo repo, GitHub Pages). En el <b>APK</b> todo es <b>nativo</b> y funciona siempre, hasta para otras
              apps como Termux.
            </p>
          </div>
        </div>
      )}

      {/* Opciones (como las apps pro) */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-400">Mantener pantalla encendida</h2>
        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
          Interruptores <b>independientes</b> — prendé todos los que quieras: basta que <b>uno</b> se cumpla.
        </p>
        <div className="mt-3 space-y-2">
          <FilaOpcion
            icono={Infinito}
            titulo="Siempre"
            desc="TODO el tiempo, aunque PowerTrack esté cerrada o en segundo plano — la burbujita 🟢 flota sobre la app que uses (pide «Mostrar sobre otras apps» una sola vez)."
            activo={e.siempre}
            onToggle={(v) => void cambiarOpcion('siempre', v)}
          />
          <FilaOpcion
            icono={BatteryCharging}
            titulo="Mientras carga"
            desc="Encendida mientras esté enchufada al cargador — con cualquier app abierta; ideal para el celular servidor 24/7. Se apaga sola al desenchufar."
            activo={e.carga}
            onToggle={(v) => void cambiarOpcion('carga', v)}
          />
          <FilaOpcion
            icono={Timer}
            titulo={`Temporizador${e.temporizador && e.minutosRestantes !== null ? ` · ${e.minutosRestantes} min` : ''}`}
            desc={`Encendida por ${e.minutos} min y se apaga sola (cuenta regresiva).`}
            activo={e.temporizador}
            onToggle={(v) => void cambiarOpcion('temporizador', v)}
          />
          <p className="flex items-start gap-2 rounded-xl bg-neutral-50 px-3 py-2 text-xs leading-relaxed text-neutral-500 dark:bg-neutral-800/60 dark:text-neutral-400">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-acento" />
            <span>
              <b>«Apps en primer plano»</b> (Termux y las que elijas) tiene su propio interruptor con su selector de
              apps <b>acá abajo</b> — se combina con todas estas igual.
            </span>
          </p>
          <FilaOpcion
            icono={Bluetooth}
            titulo="Bluetooth"
            desc="Mientras haya Bluetooth disponible (experimental, web)."
            activo={e.bluetooth}
            onToggle={(v) => void cambiarOpcion('bluetooth', v)}
          />
        </div>

        {/* Config del temporizador */}
        {e.temporizador && (
          <div className="mt-3 rounded-xl bg-neutral-50 p-3 dark:bg-neutral-800">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">Duración</p>
              {e.minutosRestantes !== null && (
                <p className="text-xs font-bold tabular-nums text-acento">{e.minutosRestantes} min restantes</p>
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
        {e.bluetooth && (
          <p className="mt-2 text-xs text-neutral-500 dark:text-neutral-400">
            Bluetooth disponible: <b>{e.bluetoothDisponible === null ? 'desconocido' : e.bluetoothDisponible ? 'sí' : 'no'}</b> — se re-verifica cada 30 s.
          </p>
        )}
      </section>

      {/* v1.0.8 — permiso de la burbujita (aparece solo si falta) */}
      <PermisoBurbuja />

      {/* v1.0.4 / v1.0.9 — apps en primer plano (su propio interruptor) */}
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
            <b>Opciones independientes (v1.0.9, como las apps pro):</b> «Siempre», «Mientras carga», «Apps en primer
            plano» y «Temporizador» se <b>prenden y apagan por separado</b> — combinálas como quieras: el servicio
            nativo sostiene la pantalla si <b>CUALQUIERA</b> de las prendidas se cumple. Antes se pisaban entre sí
            (apagabas «Siempre» y la de Termux quedaba colgada): arreglado.
          </li>
          <li>
            <b>«Mientras carga»:</b> con el celular servidor enchufado 24/7, la pantalla queda encendida{' '}
            <b>con cualquier app abierta</b> (Termux incluido) — y si lo desenchufás para usarlo, se apaga sola.
          </li>
          <li>
            <b>Burbuja flotante (v1.0.8, 🟢):</b> mientras sostiene la pantalla con otra app al frente, una{' '}
            <b>burbujita verde «ON»</b> flota sobre Termux (o la app en uso): <b>arrastrala</b> donde quieras y{' '}
            <b>tocala</b> para volver a PowerTrack. Requiere el permiso <b>«Mostrar sobre otras apps»</b> (una sola
            vez) — el aviso amarillo de arriba aparece si falta.
          </li>
          <li>
            <b>Apps en primer plano:</b> el vigilante corre <b>fuera de la WebView</b> y sigue cuidando la pantalla
            aunque PowerTrack esté cerrada — elegí las apps en su tarjeta de abajo. El estado en vivo te dice{' '}
            <b>qué app está viendo</b> ahora.
          </li>
          <li>
            <b>Recomendado para el celular servidor:</b> «Mientras carga» + <b>modo vela</b> (enchufado 24/7 sin
            quemar la pantalla) + «Apps en primer plano» con Termux.
          </li>
          <li>
            En Termux seguí usando <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">termux-wake-lock</code> para el CPU — esta app cubre la <b>pantalla</b>, entre ambas tu mini-servidor queda completo.
          </li>
          <li>Las opciones quedan guardadas: al abrir la app se rearmán solas según lo que prendiste.</li>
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
