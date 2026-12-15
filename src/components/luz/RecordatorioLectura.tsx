import { useEffect, useState } from 'react'
import { Bell, BellRing, ShieldAlert } from 'lucide-react'
import { leer, guardar } from '@/core/storage/almacenamiento'
import { esNativo, vibrar } from '@/core/natives/plataforma'
import { pedirPermisoNotificaciones } from '@/core/notificaciones/notificaciones'
import {
  cancelarRecordatorio,
  estadoRecordatorio,
  programarRecordatorio,
  probarRecordatorio,
  type EstadoRecordatorio,
} from '@/core/natives/recordatorio'
import { Boton } from '@/components/ui/Boton'
import { useToast } from '@/components/ui/Toast'

// ═══════════════════════════════════════════════════════════
// 🔔 v1.0.5 — RECORDATORIO DE LECTURA: aviso DIARIO nativo
// (AlarmManager) a la hora que el usuario elija, para que no
// se le pase anotar la lectura del medidor. Suena aunque
// PowerTrack esté cerrada y se rearma solo tras reiniciar el
// teléfono. En web no aplica → se deshabilita.
// ═══════════════════════════════════════════════════════════

const CLAVE = 'recordatorio'

interface ConfigRecordatorio {
  activo: boolean
  hora: number
  minuto: number
}

const POR_DEFECTO: ConfigRecordatorio = { activo: false, hora: 19, minuto: 0 }

function hhmm(hora: number, minuto: number): string {
  return `${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}`
}

function textoProximo(ms: number): string {
  if (!ms) return '—'
  const d = new Date(ms)
  const hoy = new Date()
  const esHoy = d.toDateString() === hoy.toDateString()
  const manana = new Date(hoy)
  manana.setDate(hoy.getDate() + 1)
  const esManana = d.toDateString() === manana.toDateString()
  const hora = d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })
  if (esHoy) return `hoy ${hora}`
  if (esManana) return `mañana ${hora}`
  return `${d.toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric' })} ${hora}`
}

export function RecordatorioLectura() {
  const { mostrar } = useToast()
  const nativo = esNativo()

  const [cfg, setCfg] = useState<ConfigRecordatorio>(() => leer<ConfigRecordatorio>(CLAVE, POR_DEFECTO))
  const [estado, setEstado] = useState<EstadoRecordatorio | null>(null)
  const [probando, setProbando] = useState(false)

  function persistir(parcial: Partial<ConfigRecordatorio>): ConfigRecordatorio {
    const nueva = { ...cfg, ...parcial }
    setCfg(nueva)
    guardar(CLAVE, nueva)
    return nueva
  }

  // al montar: rearma la alarma nativa si está activa (idempotente,
  // cubre el caso de "forzar detención" de Android que borra alarmas)
  useEffect(() => {
    if (!nativo) return
    const guardada = leer<ConfigRecordatorio>(CLAVE, POR_DEFECTO)
    if (guardada.activo) {
      void programarRecordatorio(guardada.hora, guardada.minuto).then((ok) => {
        if (!ok) mostrar('No pude rearmar el recordatorio', 'error', 4000)
      })
    }
    void estadoRecordatorio().then((e) => {
      if (e) setEstado(e)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativo])

  async function cambiarHora(hora: number, minuto: number) {
    const activoAntes = cfg.activo
    persistir({ hora, minuto })
    if (!activoAntes) return
    const ok = await programarRecordatorio(hora, minuto)
    const e = await estadoRecordatorio()
    setEstado(e)
    if (!ok) mostrar('No pude actualizar la hora', 'error', 4000)
  }

  async function toggle() {
    vibrar()
    if (cfg.activo) {
      persistir({ activo: false })
      await cancelarRecordatorio()
      setEstado(null)
      mostrar('Recordatorio apagado', 'info')
      return
    }
    // encender: primero el permiso de notificaciones (Android 13+)
    const permiso = await pedirPermisoNotificaciones()
    const nueva = persistir({ activo: true })
    const ok = await programarRecordatorio(nueva.hora, nueva.minuto)
    const e = await estadoRecordatorio()
    setEstado(e)
    if (ok && permiso) mostrar(`Listo: te aviso todos los días a las ${hhmm(nueva.hora, nueva.minuto)}`, 'ok', 3500)
    else if (ok && !permiso)
      mostrar('Programado, pero sin el permiso de avisos Android no va a sonar — activá PowerTrack en Notificaciones', 'info', 5000)
    else mostrar('No pude programar el recordatorio', 'error', 4000)
  }

  async function probar() {
    vibrar()
    setProbando(true)
    const ok = await probarRecordatorio()
    if (ok) mostrar('Aviso de prueba en unos segundos…', 'ok', 3000)
    else mostrar('No pude lanzar la prueba', 'error', 4000)
    setProbando(false)
  }

  const permisoAvisos = estado ? estado.notificaciones : true

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-900 dark:text-white">
            <Bell className="h-4 w-4 text-acento" /> Recordatorio de lectura
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
            Aviso <b>nativo</b> todos los días a la hora que elijas, para que no se te pase anotar el medidor. Suena
            aunque PowerTrack esté cerrada.
          </p>
        </div>
        <button
          onClick={() => void toggle()}
          role="switch"
          aria-checked={cfg.activo}
          aria-label="Recordatorio de lectura"
          disabled={!nativo}
          className={`h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-40 ${
            cfg.activo ? 'bg-acento' : 'bg-neutral-300 dark:bg-neutral-700'
          }`}
        >
          <span
            className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${
              cfg.activo ? 'translate-x-7' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {cfg.activo && (
        <>
          {/* hora del aviso */}
          <div className="mt-3 flex items-center gap-3">
            <label htmlFor="hora-recordatorio" className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              Hora del aviso
            </label>
            <input
              id="hora-recordatorio"
              type="time"
              value={hhmm(cfg.hora, cfg.minuto)}
              onChange={(e) => {
                const [h, m] = e.target.value.split(':').map(Number)
                if (Number.isFinite(h) && Number.isFinite(m)) void cambiarHora(h, m)
              }}
              className="h-10 rounded-xl border border-neutral-300 bg-transparent px-3 text-sm font-semibold tabular-nums outline-none transition-colors focus:border-acento dark:border-neutral-700 dark:[color-scheme:dark]"
            />
          </div>

          {/* estado en vivo */}
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-neutral-50 px-3 py-2 dark:bg-neutral-800/60">
            <span className="h-2 w-2 shrink-0 rounded-full bg-acento" />
            <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
              Próximo aviso: {textoProximo(estado?.proximoMs ?? 0)}
            </p>
          </div>

          <Boton
            variante="secundario"
            tamano="sm"
            className="mt-3 w-full"
            icono={<BellRing className="h-4 w-4" />}
            onClick={() => void probar()}
            cargando={probando}
            disabled={!nativo}
          >
            Probar aviso (suena en unos segundos)
          </Boton>

          {/* permiso de notificaciones faltante */}
          {nativo && !permisoAvisos && (
            <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  Android no va a mostrar el aviso sin el <b>permiso de notificaciones</b>. Mantené presionado el ícono
                  de PowerTrack → <b>i</b> → Notificaciones → activar, o reintentá acá.
                </p>
              </div>
              <Boton
                variante="primario"
                tamano="sm"
                className="mt-2 w-full"
                onClick={() => {
                  void pedirPermisoNotificaciones().then(async (ok) => {
                    if (ok) {
                      const e = await estadoRecordatorio()
                      setEstado(e)
                      mostrar('Permiso concedido — avisos activados', 'ok')
                    } else {
                      mostrar('Todavía negado — activá PowerTrack en Notificaciones', 'info', 4500)
                    }
                  })
                }}
              >
                Reintentar permiso
              </Boton>
            </div>
          )}

          <p className="mt-2 text-[11px] leading-relaxed text-neutral-400 dark:text-neutral-500">
            Si reiniciás el teléfono, el recordatorio se rearma solo — no hay que volver a configurarlo.
          </p>
        </>
      )}

      {!nativo && (
        <p className="mt-2 text-[11px] text-neutral-400 dark:text-neutral-500">
          Solo disponible en la app Android (APK).
        </p>
      )}
    </section>
  )
}
