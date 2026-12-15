import { useEffect, useMemo, useState } from 'react'
import { Camera, ChevronDown, Gauge, Plus, ReceiptText, ScanLine, Settings2, Trash2, TriangleAlert, Zap } from 'lucide-react'
import { leer, guardar } from '@/core/storage/almacenamiento'
import { analizarImagenIA } from '@/core/ai/claude'
import { tomarFoto, vibrar } from '@/core/natives/plataforma'
import { RecordatorioLectura } from '@/components/luz/RecordatorioLectura'
import { Boton } from '@/components/ui/Boton'
import { EmptyState } from '@/components/ui/EmptyState'
import { KPI } from '@/components/ui/KPI'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import {
  AJUSTES_POR_DEFECTO,
  type Ajustes,
  type BloqueTarifa,
  type Lectura,
  type PestannaId,
  type Tarifa,
  type TipoLectura,
} from '@/types'
import {
  NOMBRE_MESES,
  TARIFA_POR_DEFECTO,
  kwh as fmtKwh,
  resumenesPorMes,
  soles,
  advertenciaLectura,
  extraerNumeroIA,
  type ResumenMes,
} from '@/core/luz/tarifas'

// ═══════════════════════════════════════════════════════════
// 🔦 LUZ — el corazón de PowerTrack:
//  • Lecturas del medidor (a mano o ESCANEADAS con la cámara + IA)
//  • Tarifa BT5B Lima por bloques (todo editable)
//  • Historial por meses + recibo estimado + proyección a fin de mes
//  • Validación: lectura menor a la anterior → advertencia + confirmación
// ═══════════════════════════════════════════════════════════

const CLAVE_LECTURAS = 'lecturas'
const CLAVE_TARIFA = 'tarifa'

const TIPOS: Array<{ id: TipoLectura; etiqueta: string; ayuda: string }> = [
  { id: 'inicio', etiqueta: 'Inicio de mes', ayuda: 'con esta arranca el período' },
  { id: 'intermedia', etiqueta: 'Intermedia', ayuda: 'para la proyección' },
  { id: 'fin', etiqueta: 'Cierre de mes', ayuda: 'lectura final del período' },
]

const PROMPT_MEDIDOR =
  'La imagen es la foto de un medidor eléctrico residencial de Lima, Perú. Leé el número del contador de kWh del display: SOLO los dígitos principales enteros (ignorá los decimales, generalmente en rojo, si los hubiera). Respondé ÚNICAMENTE con el número entero, sin texto, sin unidades, sin espacios.'

function hoyISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function nombreMes(mes: number, anio: number): string {
  const n = NOMBRE_MESES[mes] ?? '—'
  return `${n.charAt(0).toUpperCase()}${n.slice(1)} ${anio}`
}

export function LuzView({ irA }: { irA: (p: PestannaId) => void }) {
  const { mostrar } = useToast()
  const [lecturas, setLecturas] = useState<Lectura[]>(() => leer<Lectura[]>(CLAVE_LECTURAS, []))
  const [tarifa, setTarifa] = useState<Tarifa>(() => leer<Tarifa>(CLAVE_TARIFA, TARIFA_POR_DEFECTO))

  const [modalLectura, setModalLectura] = useState(false)
  const [modalTarifas, setModalTarifas] = useState(false)

  // ── formulario nueva lectura ──
  const [valorNuevo, setValorNuevo] = useState('')
  const [tipoNuevo, setTipoNuevo] = useState<TipoLectura>('intermedia')
  const [fechaNueva, setFechaNueva] = useState(hoyISO())
  const [origenNuevo, setOrigenNuevo] = useState<'manual' | 'ia'>('manual')
  const [fotoEscan, setFotoEscan] = useState<string | null>(null)
  const [advertencia, setAdvertencia] = useState<string | null>(null)
  const [confirmarMenor, setConfirmarMenor] = useState(false)

  // ── escáner IA ──
  const [escaneando, setEscaneando] = useState(false)

  // ── historial ──
  const [mesAbierto, setMesAbierto] = useState<string | null>(null)

  useEffect(() => {
    guardar(CLAVE_LECTURAS, lecturas)
  }, [lecturas])
  useEffect(() => {
    guardar(CLAVE_TARIFA, tarifa)
  }, [tarifa])

  const meses = useMemo(() => resumenesPorMes(lecturas, tarifa), [lecturas, tarifa])
  const mesActual = meses.find((m) => m.abierta) ?? null
  const ultima = useMemo(() => [...lecturas].sort((a, b) => a.fecha - b.fecha).at(-1) ?? null, [lecturas])
  const hayTokenIA = leer<Ajustes>('ajustes', AJUSTES_POR_DEFECTO).tokenIA !== ''

  // ── escáner con IA ───────────────────────────────────────

  async function escanearMedidor() {
    const ajustes = leer<Ajustes>('ajustes', AJUSTES_POR_DEFECTO)
    if (!ajustes.tokenIA) {
      irA('ajustes')
      mostrar('Primero poné tu token de Claude en Ajustes (es gratis con la API)', 'info', 3400)
      return
    }
    const foto = await tomarFoto(92)
    if (!foto) {
      mostrar('No se tomó la foto', 'info')
      return
    }
    setEscaneando(true)
    try {
      const respuesta = await analizarImagenIA({
        token: ajustes.tokenIA,
        modelo: ajustes.modeloIA,
        imagenDataUrl: foto,
        prompt: PROMPT_MEDIDOR,
        maxTokens: 60,
      })
      const numero = extraerNumeroIA(respuesta)
      if (numero === null) {
        throw new Error('La IA no pudo leer el número — probá con más luz y acercando la cámara al display')
      }
      setModalLectura(true)
      setValorNuevo(String(numero))
      setOrigenNuevo('ia')
      setFotoEscan(foto)
      setTipoNuevo(ultima ? 'intermedia' : 'inicio')
      setAdvertencia(null)
      setConfirmarMenor(false)
      mostrar('¡Lectura detectada! Confirmala antes de guardar', 'ok', 3000)
    } catch (e) {
      mostrar(e instanceof Error ? e.message : 'Falló el escaneo', 'error', 4500)
    } finally {
      setEscaneando(false)
    }
  }

  // ── guardar lectura ──────────────────────────────────────

  function abrirNuevaLectura() {
    setModalLectura(true)
    setValorNuevo('')
    setTipoNuevo(mesActual ? 'intermedia' : 'inicio')
    setFechaNueva(hoyISO())
    setOrigenNuevo('manual')
    setFotoEscan(null)
    setAdvertencia(null)
    setConfirmarMenor(false)
  }

  function guardarLectura() {
    const valor = Number.parseInt(valorNuevo.replace(/[^0-9]/g, ''), 10)
    if (!Number.isFinite(valor) || valor <= 0) {
      mostrar('Escribí la lectura del medidor (los dígitos grandes del contador)', 'info')
      return
    }
    const advert = advertenciaLectura(valor, lecturas)
    if (advert && !confirmarMenor) {
      vibrar('media')
      setAdvertencia(advert)
      setConfirmarMenor(true)
      return
    }
    vibrar()
    const [a, m, d] = fechaNueva.split('-').map(Number)
    const fecha =
      fechaNueva === hoyISO()
        ? Date.now()
        : new Date(a || 2000, (m || 1) - 1, d || 1, 12, 0, 0).getTime()
    const nueva: Lectura = {
      id: `${Date.now()}`,
      valor,
      tipo: tipoNuevo,
      fecha,
      origen: origenNuevo,
    }
    setLecturas((ls) => [nueva, ...ls])
    setModalLectura(false)
    setFotoEscan(null)
    setAdvertencia(null)
    setConfirmarMenor(false)
    mostrar(`Lectura guardada: ${valor.toLocaleString('es-PE')} kWh`, 'ok')
  }

  function borrarLectura(id: string) {
    vibrar('media')
    setLecturas((ls) => ls.filter((l) => l.id !== id))
    mostrar('Lectura eliminada', 'info')
  }

  // ═══════════════════════════════════════════════════════
  return (
    <div className="space-y-4">
      {/* Resumen del mes en curso */}
      <section className="grid grid-cols-2 gap-3">
        {mesActual ? (
          <>
            <KPI
              icono={<Zap className="h-4 w-4" />}
              etiqueta="Consumo del mes"
              valor={fmtKwh(mesActual.kwh)}
              detalle={
                mesActual.proyeccion
                  ? `proyección: ${fmtKwh(mesActual.proyeccion.kwhProyectado)} a fin de mes`
                  : 'sin proyección (1 sola lectura)'
              }
            />
            <KPI
              icono={<ReceiptText className="h-4 w-4" />}
              etiqueta="Recibo estimado"
              valor={soles(mesActual.recibo.total)}
              detalle={
                mesActual.proyeccion
                  ? `proyección: ${soles(mesActual.proyeccion.reciboProyectado.total)}`
                  : 'registrado hasta hoy'
              }
            />
          </>
        ) : (
          <>
            <KPI icono={<Zap className="h-4 w-4" />} etiqueta="Consumo del mes" valor="—" detalle="sin lecturas este mes" />
            <KPI icono={<ReceiptText className="h-4 w-4" />} etiqueta="Recibo estimado" valor="—" detalle="registrá tu primera lectura" />
          </>
        )}
      </section>

      {/* Acciones principales */}
      <section className="grid grid-cols-3 gap-2">
        <Boton icono={<Plus className="h-4 w-4" />} onClick={abrirNuevaLectura}>
          Nueva
        </Boton>
        <Boton variante="secundario" icono={<ScanLine className="h-4 w-4" />} onClick={escanearMedidor} cargando={escaneando}>
          Escanear IA
        </Boton>
        <Boton variante="secundario" icono={<Settings2 className="h-4 w-4" />} onClick={() => setModalTarifas(true)}>
          Tarifas
        </Boton>
      </section>

      {!hayTokenIA && (
        <div className="rounded-xl border border-acento/40 bg-acento/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          💡 Para usar el <b>escáner IA</b> del medidor, poné tu token de Claude en <b>Ajustes</b>. Podés escribir la lectura a mano igual.
        </div>
      )}

      {/* v1.0.5 — recordatorio diario de lectura (nativo) */}
      <RecordatorioLectura />

      {mesActual?.proyeccion && (
        <div className="rounded-2xl border border-acento/40 bg-acento/10 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-acento">Proyección a fin de mes</p>
          <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-200">
            Día {mesActual.proyeccion.diasTranscurridos} de {mesActual.proyeccion.diasTotales} ·
            consumo actual {fmtKwh(mesActual.proyeccion.kwhActual)} →
            <b> ~{fmtKwh(mesActual.proyeccion.kwhProyectado)}</b> ≈
            <b> {soles(mesActual.proyeccion.reciboProyectado.total)}</b>
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
            Las lecturas intermedias afinan la proyección: mientras más tomes, más preciso.
          </p>
        </div>
      )}

      {/* Historial por meses */}
      <section>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-400">Historial por mes</h3>
        {lecturas.length === 0 ? (
          <EmptyState
            icono={<Gauge className="h-7 w-7" />}
            titulo="Todavía no hay lecturas"
            descripcion="Registrá la lectura actual del medidor (los números grandes del contador de kWh) y PowerTrack llevará tu consumo y recibo mes a mes."
            accion={<Boton icono={<Plus className="h-4 w-4" />} onClick={abrirNuevaLectura}>Registrar primera lectura</Boton>}
          />
        ) : (
          <ul className="space-y-2.5">
            {meses.map((mes) => (
              <TarjetaMes
                key={mes.clave}
                mes={mes}
                expandido={mesAbierto === mes.clave}
                onToggle={() => setMesAbierto((a) => (a === mes.clave ? null : mes.clave))}
                onBorrar={borrarLectura}
              />
            ))}
          </ul>
        )}
      </section>

      {/* ── Modal: nueva lectura / escaneo IA ── */}
      <Modal abierto={modalLectura} onCerrar={() => setModalLectura(false)} titulo="Nueva lectura del medidor">
        <div className="space-y-3.5">
          {fotoEscan && (
            <div className="space-y-1.5">
              <img src={fotoEscan} alt="Foto del medidor" className="w-full rounded-xl" />
              <p className="text-center text-[11px] font-semibold text-acento">
                ✓ Leída por IA — confirmá o corregí el número abajo
              </p>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              Lectura del contador (kWh)
            </label>
            <input
              value={valorNuevo}
              onChange={(e) => {
                setValorNuevo(e.target.value)
                setAdvertencia(null)
                setConfirmarMenor(false)
              }}
              inputMode="numeric"
              placeholder="Ej: 45321"
              autoFocus
              className="h-14 w-full rounded-xl border border-neutral-300 bg-transparent px-4 text-2xl font-bold tabular-nums outline-none transition-colors placeholder:text-neutral-300 focus:border-acento dark:border-neutral-700 dark:placeholder:text-neutral-600"
            />
            {ultima && (
              <p className="mt-1 text-[11px] text-neutral-400">
                Última registrada: {ultima.valor.toLocaleString('es-PE')} kWh ({new Date(ultima.fecha).toLocaleDateString('es-PE')})
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-neutral-500 dark:text-neutral-400">Tipo de lectura</label>
            <div className="grid grid-cols-3 gap-1.5">
              {TIPOS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTipoNuevo(t.id)}
                  className={`h-11 rounded-xl text-xs font-semibold transition-all active:scale-95 ${
                    tipoNuevo === t.id
                      ? 'bg-acento text-black'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'
                  }`}
                  title={t.ayuda}
                >
                  {t.etiqueta}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-500 dark:text-neutral-400">Fecha</label>
            <input
              type="date"
              value={fechaNueva}
              max={hoyISO()}
              onChange={(e) => setFechaNueva(e.target.value)}
              className="h-11 w-full rounded-xl border border-neutral-300 bg-transparent px-3 text-sm outline-none focus:border-acento dark:border-neutral-700 dark:[color-scheme:dark]"
            />
          </div>

          {advertencia && (
            <div className="rounded-xl border border-amber-400/60 bg-amber-400/10 p-3 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
              <div className="flex items-start gap-2">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{advertencia}</p>
              </div>
            </div>
          )}

          {confirmarMenor ? (
            <div className="grid grid-cols-2 gap-2">
              <Boton
                variante="peligro"
                icono={<TriangleAlert className="h-4 w-4" />}
                onClick={guardarLectura}
              >
                Guardar igual
              </Boton>
              <Boton variante="secundario" onClick={abrirNuevaLectura}>
                Corregir
              </Boton>
            </div>
          ) : (
            <Boton className="w-full" icono={<Plus className="h-4 w-4" />} onClick={guardarLectura}>
              Guardar lectura
            </Boton>
          )}

          {!hayTokenIA && (
            <p className="text-center text-[11px] text-neutral-400">
              Tip: con tu token de Claude en Ajustes podés <b>escanear el medidor con la cámara</b>.
            </p>
          )}
        </div>
      </Modal>

      {/* ── Modal: tarifas BT5B ── */}
      <ModalTarifas
        abierto={modalTarifas}
        tarifa={tarifa}
        onCerrar={() => setModalTarifas(false)}
        onGuardar={(nueva) => {
          setTarifa(nueva)
          setModalTarifas(false)
          mostrar('Tarifas actualizadas', 'ok')
        }}
      />
    </div>
  )
}

// ═══════════════════════════════════════════════════════════
// 🗂️ TARJETA DE MES — resumen + desglose + lecturas
// ═══════════════════════════════════════════════════════════

function TarjetaMes({
  mes,
  expandido,
  onToggle,
  onBorrar,
}: {
  mes: ResumenMes
  expandido: boolean
  onToggle: () => void
  onBorrar: (id: string) => void
}) {
  return (
    <li className="overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <button onClick={onToggle} className="flex w-full items-center gap-3 p-4 text-left">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-acento/15 text-acento">
          <Zap className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-neutral-900 dark:text-white">
            {nombreMes(mes.mes, mes.anio)}
            {mes.abierta && <span className="ml-2 rounded-full bg-acento/15 px-2 py-0.5 text-[10px] font-bold uppercase text-acento">abierto</span>}
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {fmtKwh(mes.kwh)} · {soles(mes.recibo.total)}
            {mes.lecturas.length > 0 && ` · ${mes.lecturas.length} lectura${mes.lecturas.length > 1 ? 's' : ''}`}
          </p>
        </div>
        <ChevronDown className={`h-5 w-5 shrink-0 text-neutral-400 transition-transform ${expandido ? 'rotate-180' : ''}`} />
      </button>

      {expandido && (
        <div className="border-t border-neutral-100 px-4 py-3 dark:border-neutral-800">
          {/* Desglose del recibo */}
          <table className="w-full text-xs">
            <tbody className="text-neutral-600 dark:text-neutral-300">
              <tr><td className="py-1">Energía ({fmtKwh(mes.recibo.kwh)})</td><td className="py-1 text-right tabular-nums">{soles(mes.recibo.energia)}</td></tr>
              <tr><td className="py-1">Cargo fijo</td><td className="py-1 text-right tabular-nums">{soles(mes.recibo.cargoFijo)}</td></tr>
              <tr><td className="py-1">Alumbrado público</td><td className="py-1 text-right tabular-nums">{soles(mes.recibo.alumbrado)}</td></tr>
              <tr><td className="py-1">IGV</td><td className="py-1 text-right tabular-nums">{soles(mes.recibo.igvMonto)}</td></tr>
              <tr className="border-t border-neutral-200 dark:border-neutral-700">
                <td className="pt-1.5 font-bold text-neutral-900 dark:text-white">Total estimado</td>
                <td className="pt-1.5 text-right font-bold tabular-nums text-neutral-900 dark:text-white">{soles(mes.recibo.total)}</td>
              </tr>
            </tbody>
          </table>

          {/* Lecturas del mes */}
          <p className="mt-3 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400">Lecturas registradas</p>
          <ul className="space-y-1.5">
            {mes.lecturas.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-2 rounded-xl bg-neutral-50 px-3 py-2 text-xs dark:bg-neutral-800">
                <div className="min-w-0">
                  <span className="font-bold tabular-nums text-neutral-900 dark:text-white">
                    {l.valor.toLocaleString('es-PE')} kWh
                  </span>
                  <span className="ml-2 text-neutral-500 dark:text-neutral-400">
                    {new Date(l.fecha).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <span className="ml-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
                    {l.tipo}
                    {l.origen === 'ia' ? ' · IA' : ''}
                  </span>
                </div>
                <button
                  onClick={() => onBorrar(l.id)}
                  aria-label={`Eliminar lectura ${l.valor}`}
                  className="shrink-0 rounded-lg p-1.5 text-neutral-400 hover:bg-red-500/10 hover:text-red-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  )
}

// ═══════════════════════════════════════════════════════════
// ⚙️ MODAL TARIFAS — BT5B editable por bloques
// ═══════════════════════════════════════════════════════════

function ModalTarifas({
  abierto,
  tarifa,
  onCerrar,
  onGuardar,
}: {
  abierto: boolean
  tarifa: Tarifa
  onCerrar: () => void
  onGuardar: (t: Tarifa) => void
}) {
  const [borrador, setBorrador] = useState<Tarifa>(tarifa)

  useEffect(() => {
    if (abierto) setBorrador(tarifa)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto])

  function actualizar(parcial: Partial<Tarifa>) {
    setBorrador((b) => ({ ...b, ...parcial }))
  }

  function actualizarBloque(i: number, parcial: Partial<BloqueTarifa>) {
    setBorrador((b) => {
      const bloques = b.bloques.map((bl, j) => (j === i ? { ...bl, ...parcial } : bl))
      return { ...b, bloques }
    })
  }

  const inputClase =
    'h-10 w-full rounded-lg border border-neutral-300 bg-transparent px-2.5 text-sm tabular-nums outline-none focus:border-acento dark:border-neutral-700'

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Tarifas BT5B (Lima)">
      <div className="space-y-4">
        <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
          Valores por defecto según tu recibo de Pluz (BT5B, sin IGV): 31–140 kWh = S/ 0.6318 · más de 140 kWh = S/ 0.6457 · cargo fijo S/ 4.80 · alumbrado S/ 12.75 · IGV 18%.
          El precio del bloque 1 (1–30 kWh) quedó <b>estimado</b> — ajustalo con el valor exacto de tu recibo.
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">Cargo fijo S/</label>
            <input
              type="number" step="0.01" min="0"
              value={borrador.cargoFijo}
              onChange={(e) => actualizar({ cargoFijo: Number(e.target.value) || 0 })}
              className={inputClase}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">Alumbrado S/</label>
            <input
              type="number" step="0.01" min="0"
              value={borrador.alumbrado}
              onChange={(e) => actualizar({ alumbrado: Number(e.target.value) || 0 })}
              className={inputClase}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">IGV %</label>
            <input
              type="number" step="1" min="0" max="30"
              value={Math.round(borrador.igv * 100)}
              onChange={(e) => actualizar({ igv: (Number(e.target.value) || 0) / 100 })}
              className={inputClase}
            />
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400">Bloques de consumo (S/ por kWh, sin IGV)</p>
          <div className="space-y-1.5">
            {borrador.bloques.map((b, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-1.5">
                <input
                  type="number" min="1" placeholder="desde"
                  value={b.desde}
                  onChange={(e) => actualizarBloque(i, { desde: Math.max(1, Number(e.target.value) || 1) })}
                  className={inputClase} aria-label={`Bloque ${i + 1} desde`}
                />
                <input
                  type="number" min="1" placeholder="hasta (∞)"
                  value={b.hasta ?? ''}
                  onChange={(e) => {
                    const v = e.target.value
                    actualizarBloque(i, { hasta: v === '' ? null : Math.max(1, Number(v) || 1) })
                  }}
                  className={inputClase} aria-label={`Bloque ${i + 1} hasta (vacío = sin límite)`}
                />
                <input
                  type="number" step="0.0001" min="0" placeholder="S/ kWh"
                  value={b.precio}
                  onChange={(e) => actualizarBloque(i, { precio: Number(e.target.value) || 0 })}
                  className={inputClase} aria-label={`Bloque ${i + 1} precio`}
                />
                <button
                  onClick={() => actualizar({ bloques: borrador.bloques.filter((_, j) => j !== i) })}
                  aria-label={`Quitar bloque ${i + 1}`}
                  disabled={borrador.bloques.length <= 1}
                  className="h-10 w-10 rounded-lg text-neutral-400 hover:bg-red-500/10 hover:text-red-500 disabled:opacity-30"
                >
                  <Trash2 className="mx-auto h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <Boton
              variante="secundario" tamano="sm"
              icono={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                actualizar({
                  bloques: [
                    ...borrador.bloques,
                    { desde: (borrador.bloques.at(-1)?.hasta ?? 0) + 1, hasta: null, precio: 0.65 },
                  ],
                })
              }
            >
              Añadir bloque
            </Boton>
            <Boton
              variante="fantasma" tamano="sm"
              onClick={() => setBorrador(TARIFA_POR_DEFECTO)}
            >
              Restaurar valores
            </Boton>
          </div>
        </div>

        <Boton
          className="w-full"
          icono={<Settings2 className="h-4 w-4" />}
          onClick={() => {
            const limpio: Tarifa = {
              ...borrador,
              bloques: [...borrador.bloques]
                .sort((a, b) => a.desde - b.desde)
                .map((b) => ({ desde: Math.max(1, Math.round(b.desde)), hasta: b.hasta === null ? null : Math.round(b.hasta), precio: b.precio })),
            }
            onGuardar(limpio)
          }}
        >
          Guardar tarifas
        </Boton>
      </div>
    </Modal>
  )
}
