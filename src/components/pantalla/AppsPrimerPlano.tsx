import { useEffect, useMemo, useState } from 'react'
import { Check, MonitorSmartphone, Search, ShieldAlert, Smartphone, X } from 'lucide-react'
import { APP } from '@/data/app'
import { leer, guardar } from '@/core/storage/almacenamiento'
import { esNativo, vibrar } from '@/core/natives/plataforma'
import {
  abrirAjustesUso,
  detenerVigilante,
  estadoVigilante,
  iniciarVigilante,
  listarAppsInstaladas,
  permisoUso,
  type AppInstalada,
} from '@/core/natives/vigilante'
import { Boton } from '@/components/ui/Boton'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'

// ═══════════════════════════════════════════════════════════
// 📱 v1.0.4 — APPS EN PRIMER PLANO: vigilante nativo que
// mantiene la pantalla encendida mientras las apps elegidas
// (ej. Termux) estén en uso — igual que la opción PRO de las
// apps de pago, pero acá gratis y adentro de PowerTrack.
// Funciona aunque PowerTrack esté cerrada; se rearma solo tras
// reiniciar el teléfono.
// ═══════════════════════════════════════════════════════════

const CLAVE_ACTIVO = 'vigilante_activo'
const CLAVE_APPS = 'vigilante_apps'

/** Fila especial: PowerTrack mismo (en el APK los modos web no siempre funcionan). */
const PROPIA: AppInstalada = { nombre: 'PowerTrack (esta app)', paquete: APP.id }

export function AppsPrimerPlano() {
  const { mostrar } = useToast()
  const nativo = esNativo()

  const [activado, setActivado] = useState(() => leer<boolean>(CLAVE_ACTIVO, false))
  const [elegidas, setElegidas] = useState<AppInstalada[]>(() => leer<AppInstalada[]>(CLAVE_APPS, []))
  const [permiso, setPermiso] = useState<boolean | null>(null)
  const [corriendo, setCorriendo] = useState(false)
  const [vigilando, setVigilando] = useState(false)
  const [cuidando, setCuidando] = useState('')
  const [burbuja, setBurbuja] = useState(false)
  const [ultima, setUltima] = useState('')
  const [permisoUsoSvc, setPermisoUsoSvc] = useState<boolean | null>(null)
  const [pickerAbierto, setPickerAbierto] = useState(false)
  const [apps, setApps] = useState<AppInstalada[]>([])
  const [cargandoLista, setCargandoLista] = useState(false)
  const [busqueda, setBusqueda] = useState('')

  // estado inicial: permiso de uso + estado del servicio
  useEffect(() => {
    if (!nativo) return
    void permisoUso().then(setPermiso)
    void estadoVigilante().then((e) => {
      if (e) {
        setCorriendo(e.corriendo)
        setVigilando(e.vigilando)
        setCuidando(e.cuidando)
        setBurbuja(e.burbuja === true)
        setUltima(e.ultima ?? '')
        setPermisoUsoSvc(e.permisoUso ?? null)
      }
    })
  }, [nativo])

  // latido: refrescar "cuidando…" cada 4 s mientras está activado
  useEffect(() => {
    if (!nativo || !activado) return
    const t = window.setInterval(() => {
      void estadoVigilante().then((e) => {
        if (e) {
          setCorriendo(e.corriendo)
          setVigilando(e.vigilando)
          setCuidando(e.cuidando)
          setBurbuja(e.burbuja === true)
          setUltima(e.ultima ?? '')
          setPermisoUsoSvc(e.permisoUso ?? null)
        }
      })
    }, 4000)
    return () => window.clearInterval(t)
  }, [nativo, activado])

  // al volver de los ajustes de uso: re-chequear el permiso
  useEffect(() => {
    if (!nativo || permiso !== false) return
    const alVolver = () => {
      void permisoUso().then((ok) => {
        if (ok) setPermiso(true)
      })
    }
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [nativo, permiso])

  // activado / app reabierta / apps cambiadas → arranca o
  // re-configura el servicio (en caliente). v1.0.6: arranca AUNQUE
  // falte el permiso de uso — así la pantalla de PowerTrack mismo
  // queda cuidada; el permiso solo hace falta para OTRAS apps.
  useEffect(() => {
    if (!nativo || !activado || elegidas.length === 0) return
    void (async () => {
      const ok = await iniciarVigilante(elegidas.map((a) => a.paquete))
      if (ok) {
        const e = await estadoVigilante()
        if (e) {
          setCorriendo(e.corriendo)
          setVigilando(e.vigilando)
          setCuidando(e.cuidando)
        }
      }
    })()
  }, [nativo, activado, elegidas])

  async function toggleVigilante() {
    vibrar()
    if (activado) {
      setActivado(false)
      guardar(CLAVE_ACTIVO, false)
      const ok = await detenerVigilante()
      setVigilando(false)
      setCuidando('')
      mostrar(ok ? 'Vigilante apagado' : 'No pude apagar el vigilante', ok ? 'info' : 'error')
      return
    }
    if (elegidas.length === 0) {
      setPickerAbierto(true)
      mostrar('Primero elegí al menos una app (ej.: Termux)', 'info', 3200)
      return
    }
    setActivado(true)
    guardar(CLAVE_ACTIVO, true)
    if (permiso === false) {
      mostrar('Vigilante activo — para cuidar otras apps (ej.: Termux) dá el permiso de uso', 'info', 4500)
      return
    }
    mostrar('Vigilante activo: pantalla encendida mientras uses esas apps', 'ok', 3200)
  }

  async function pedirPermiso() {
    vibrar()
    const ok = await abrirAjustesUso()
    if (!ok) {
      mostrar('No pude abrir los ajustes — buscá "Acceso de uso de apps"', 'error', 4000)
      return
    }
    mostrar('Buscá PowerTrack en la lista y activá "Permitir acceso de uso"', 'info', 5000)
  }

  function abrirPicker() {
    vibrar()
    setBusqueda('')
    setPickerAbierto(true)
    if (apps.length === 0) {
      setCargandoLista(true)
      void listarAppsInstaladas().then((lista) => {
        setApps(lista)
        setCargandoLista(false)
      })
    }
  }

  function alternarApp(app: AppInstalada) {
    vibrar()
    setElegidas((prev) => {
      const nueva = prev.some((a) => a.paquete === app.paquete)
        ? prev.filter((a) => a.paquete !== app.paquete)
        : [...prev, app]
      guardar(CLAVE_APPS, nueva)
      return nueva
    })
  }

  const nombreCuidando = useMemo(() => {
    if (!cuidando) return ''
    if (cuidando === APP.id) return 'PowerTrack'
    if (cuidando === 'cargador') return 'cargador 🔌'
    const encontrada = elegidas.find((a) => a.paquete === cuidando)
    return encontrada ? encontrada.nombre : cuidando
  }, [cuidando, elegidas])

  const nombreUltima = useMemo(() => {
    if (!ultima) return ''
    if (ultima === APP.id) return 'PowerTrack'
    const encontrada = elegidas.find((a) => a.paquete === ultima)
    return encontrada ? encontrada.nombre : ultima
  }, [ultima, elegidas])

  const estadoTexto = useMemo(() => {
    if (!nativo) return 'Solo disponible en la app Android (APK)'
    if (!activado) return 'Apagado'
    if (!corriendo) return 'Reiniciando el vigilante…'
    if (burbuja) return 'Cuidando pantalla · burbujita 🟢 ON sobre la app en uso'
    if (vigilando && nombreCuidando) return `Cuidando pantalla · ${nombreCuidando}`
    if (vigilando) return 'Cuidando pantalla'
    if (permiso === false || permisoUsoSvc === false) return 'Cuidando PowerTrack · falta permiso para otras apps'
    if (nombreUltima) return `Viendo: ${nombreUltima} — no está en tu lista`
    return 'Vigilando — abrí una app elegida y la pantalla no se apaga'
  }, [nativo, activado, corriendo, permiso, permisoUsoSvc, vigilando, burbuja, nombreCuidando, nombreUltima])

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    if (!q) return apps
    return apps.filter((a) => a.nombre.toLowerCase().includes(q) || a.paquete.toLowerCase().includes(q))
  }, [apps, busqueda])

  const propiaMarcada = elegidas.some((a) => a.paquete === PROPIA.paquete)

  return (
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold text-neutral-900 dark:text-white">
            <Smartphone className="h-4 w-4 text-acento" /> Apps en primer plano
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
            Vigilante <b>nativo</b>: la pantalla queda encendida mientras <b>PowerTrack</b> o las apps que elijas
            (ej. <b>Termux</b>) estén en uso — aunque la app esté cerrada. <b>Se combina con «Siempre» y «Mientras
            carga»</b>. Con el permiso de la burbujita, una <b>bolita verde «ON»</b> flota sobre la app en uso y la
            pantalla <b>no se apaga</b>.
          </p>
        </div>
        <button
          onClick={() => void toggleVigilante()}
          role="switch"
          aria-checked={activado}
          aria-label="Vigilante de apps en primer plano"
          disabled={!nativo}
          className={`h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-40 ${
            activado ? 'bg-acento' : 'bg-neutral-300 dark:bg-neutral-700'
          }`}
        >
          <span
            className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${
              activado ? 'translate-x-7' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* estado en vivo */}
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-neutral-50 px-3 py-2 dark:bg-neutral-800/60">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            activado ? (burbuja || vigilando ? 'bg-acento' : 'bg-blue-400') : 'bg-neutral-400'
          }`
        }
        />
        <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">{estadoTexto}</p>
      </div>

      {/* apps elegidas */}
      <div className="mt-3">
        {elegidas.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {elegidas.map((a) => (
              <span
                key={a.paquete}
                className="inline-flex items-center gap-1 rounded-lg bg-acento/15 px-2 py-1 text-xs font-semibold text-neutral-800 dark:text-amber-200"
              >
                {a.nombre}
                <button
                  onClick={() => alternarApp(a)}
                  aria-label={`Quitar ${a.nombre}`}
                  className="rounded p-0.5 hover:bg-acento/25"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-neutral-400 dark:text-neutral-500">Ninguna app elegida todavía.</p>
        )}
      </div>

      <Boton
        variante="secundario"
        tamano="sm"
        className="mt-3 w-full"
        icono={<MonitorSmartphone className="h-4 w-4" />}
        onClick={abrirPicker}
        disabled={!nativo}
      >
        {elegidas.length > 0 ? 'Cambiar apps' : 'Elegir apps (ej.: Termux)'}
      </Boton>

      {/* permiso de uso faltante */}
      {nativo && activado && permiso === false && (
        <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <b>PowerTrack ya está cuidando su propia pantalla.</b> Para que también cuide <b>Termux</b> y otras apps,
              Android pide otorgar el <b>acceso de uso de apps</b> — <b>una sola vez</b>. Sin eso no puede ver qué app
              está abierta.
            </p>
          </div>
          <Boton variante="primario" tamano="sm" className="mt-2 w-full" onClick={() => void pedirPermiso()}>
            Dar permiso (una sola vez)
          </Boton>
        </div>
      )}

      {nativo && activado && (
        <p className="mt-2 text-[11px] leading-relaxed text-neutral-400 dark:text-neutral-500">
          Vas a ver una notificación silenciosa «PowerTrack · pantalla cuidada» — es el aviso de Android para que no
          cierre el vigilante. Si reiniciás el teléfono, se rearma solo. Si concediste el permiso de la burbujita,
          esa verde «ON» que flota sobre la app en uso es la que sostiene la pantalla — arrastrala donde quieras.
        </p>
      )}

      {/* selector de apps */}
      <Modal abierto={pickerAbierto} onCerrar={() => setPickerAbierto(false)} titulo="Elegir apps">
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
            Mientras cualquiera de estas apps esté en primer plano, la pantalla no se apaga. Elegí <b>Termux</b> para el
            celular servidor.
          </p>

          {/* fila especial: PowerTrack */}
          <button
            onClick={() => alternarApp(PROPIA)}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-neutral-200 px-3 py-2.5 text-left dark:border-neutral-700"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-neutral-800 dark:text-neutral-100">
                {PROPIA.nombre}
              </span>
              <span className="block truncate text-[11px] text-neutral-400">
                útil en el APK (pantalla activa con PowerTrack abierta)
              </span>
            </span>
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                propiaMarcada ? 'border-acento bg-acento text-black' : 'border-neutral-300 dark:border-neutral-600'
              }`}
            >
              {propiaMarcada && <Check className="h-3.5 w-3.5" />}
            </span>
          </button>

          {/* buscador */}
          <div className="flex h-10 items-center gap-2 rounded-xl bg-neutral-100 px-3 dark:bg-neutral-800">
            <Search className="h-4 w-4 shrink-0 text-neutral-400" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar app…"
              aria-label="Buscar app"
              className="w-full bg-transparent text-sm text-neutral-800 outline-none placeholder:text-neutral-400 dark:text-neutral-100"
            />
          </div>

          {/* lista */}
          <div className="max-h-64 overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-700">
            {cargandoLista ? (
              <p className="p-4 text-center text-sm text-neutral-400">Cargando apps…</p>
            ) : filtradas.length === 0 ? (
              <p className="p-4 text-center text-sm text-neutral-400">
                {busqueda ? 'Ninguna app con ese nombre' : 'No encontré apps instaladas'}
              </p>
            ) : (
              filtradas.map((a) => {
                const marcada = elegidas.some((e) => e.paquete === a.paquete)
                return (
                  <button
                    key={a.paquete}
                    onClick={() => alternarApp(a)}
                    className="flex w-full items-center justify-between gap-3 border-b border-neutral-100 px-3 py-2.5 text-left last:border-0 dark:border-neutral-800"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-neutral-800 dark:text-neutral-100">
                        {a.nombre}
                      </span>
                      <span className="block truncate text-[11px] text-neutral-400">{a.paquete}</span>
                    </span>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        marcada ? 'border-acento bg-acento text-black' : 'border-neutral-300 dark:border-neutral-600'
                      }`}
                    >
                      {marcada && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                )
              })
            )}
          </div>

          <Boton variante="primario" className="w-full" onClick={() => setPickerAbierto(false)}>
            Listo {elegidas.length > 0 ? `· ${elegidas.length} elegida${elegidas.length === 1 ? '' : 's'}` : ''}
          </Boton>
        </div>
      </Modal>
    </section>
  )
}
