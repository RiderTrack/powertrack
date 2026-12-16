import { useMemo, useState } from 'react'
import { CalendarClock, Gauge, MonitorSmartphone, Plus, ReceiptText, ScanLine, Zap } from 'lucide-react'
import { KPI } from '@/components/ui/KPI'
import { Boton } from '@/components/ui/Boton'
import { useToast } from '@/components/ui/Toast'
import { gestorPantalla } from '@/core/pantalla/wakeLock'
import { vibrar } from '@/core/natives/plataforma'
import { descargarRespaldo } from '@/core/storage/almacenamiento'
import { leer } from '@/core/storage/almacenamiento'
import { TARIFA_POR_DEFECTO, kwh as fmtKwh, resumenesPorMes, soles, NOMBRE_MESES } from '@/core/luz/tarifas'
import { type Lectura, type PestannaId, type Tarifa } from '@/types'

// ═══════════════════════════════════════════════════════════
// 📊 DASHBOARD — resumen general de PowerTrack:
// consumo del mes + proyección + estado de la pantalla.
// ═══════════════════════════════════════════════════════════

export function DashboardView({ irA }: { irA: (p: PestannaId) => void }) {
  const { mostrar } = useToast()
  const [, setTick] = useState(0)
  const e = gestorPantalla.estado

  const lecturas = useMemo(() => leer<Lectura[]>('lecturas', []), [])
  const tarifa = useMemo(() => leer<Tarifa>('tarifa', TARIFA_POR_DEFECTO), [])
  const meses = useMemo(() => resumenesPorMes(lecturas, tarifa), [lecturas, tarifa])
  const mesActual = meses.find((m) => m.abierta) ?? null
  const mesPrevio = meses.find((m) => !m.abierta) ?? null
  const maxKwh = Math.max(1, ...meses.map((m) => m.kwh))

  const hora = new Date().getHours()
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'

  return (
    <div className="space-y-5">
      {/* Saludo */}
      <section>
        <h2 className="text-xl font-bold text-neutral-900 dark:text-white">{saludo} 👋</h2>
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          {new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </section>

      {/* KPIs principales */}
      <section className="grid grid-cols-2 gap-3" aria-label="Resumen">
        {mesActual ? (
          <>
            <KPI
              icono={<Zap className="h-4 w-4" />}
              etiqueta="Luz este mes"
              valor={fmtKwh(mesActual.kwh)}
              detalle={
                mesActual.proyeccion
                  ? `proyección: ~${fmtKwh(mesActual.proyeccion.kwhProyectado)}`
                  : mesPrevio
                    ? `mes anterior: ${fmtKwh(mesPrevio.kwh)}`
                    : 'a la fecha'
              }
            />
            <KPI
              icono={<ReceiptText className="h-4 w-4" />}
              etiqueta="Recibo estimado"
              valor={soles(mesActual.recibo.total)}
              detalle={
                mesActual.proyeccion
                  ? `a fin de mes: ${soles(mesActual.proyeccion.reciboProyectado.total)}`
                  : 'según lecturas'
              }
            />
          </>
        ) : (
          <>
            <KPI
              icono={<Gauge className="h-4 w-4" />}
              etiqueta="Luz este mes"
              valor="Sin lecturas"
              detalle="abrí la pestaña Luz para empezar"
            />
            <KPI
              icono={<ReceiptText className="h-4 w-4" />}
              etiqueta="Recibo estimado"
              valor="—"
              detalle={mesPrevio ? `mes anterior: ${soles(mesPrevio.recibo.total)}` : 'registrá lecturas'}
            />
          </>
        )}
        <KPI
          icono={<MonitorSmartphone className="h-4 w-4" />}
          etiqueta="Pantalla"
          valor={e.activo ? 'Sostenida' : gestorPantalla.algunaOpcion() ? 'En espera' : 'Libre'}
          detalle={`${
            [e.siempre && 'siempre', e.carga && 'carga', e.temporizador && 'temporizador', e.bluetooth && 'bluetooth']
              .filter(Boolean)
              .join(' + ') || 'sin opciones'
          }${e.vela ? ' · vela' : ''}`}
        />
        <KPI
          icono={<CalendarClock className="h-4 w-4" />}
          etiqueta="Historial"
          valor={`${meses.length} ${meses.length === 1 ? 'mes' : 'meses'}`}
          detalle={`${lecturas.length} lectura${lecturas.length === 1 ? '' : 's'} registrada${lecturas.length === 1 ? '' : 's'}`}
        />
      </section>

      {/* Acciones rápidas */}
      <section>
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-400">Acciones rápidas</h3>
        <div className="grid grid-cols-2 gap-3">
          <Boton icono={<ScanLine className="h-4 w-4" />} onClick={() => irA('luz')}>
            Escanear medidor
          </Boton>
          <Boton variante="secundario" icono={<Plus className="h-4 w-4" />} onClick={() => irA('luz')}>
            Nueva lectura
          </Boton>
          <Boton
            variante="secundario"
            icono={<MonitorSmartphone className="h-4 w-4" />}
            onClick={() => {
              if (!e.siempre && !e.carga && !e.temporizador && !e.bluetooth) {
                void gestorPantalla.fijarOpcion('carga', true)
                mostrar('Manteniendo pantalla mientras cargue', 'ok')
              }
              irA('pantalla')
            }}
          >
            Mantener pantalla
          </Boton>
          <Boton
            variante="secundario"
            onClick={() => {
              vibrar()
              descargarRespaldo()
              mostrar('Respaldo descargado', 'ok')
            }}
          >
            Respaldo
          </Boton>
        </div>
      </section>

      {/* Comparativa por mes */}
      {meses.length > 0 && (
        <section>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-400">Consumo por mes</h3>
          <ul className="space-y-2">
            {meses.slice(0, 6).map((m) => (
              <li key={m.clave} className="flex items-center gap-3">
                <span className="w-24 shrink-0 text-xs font-semibold capitalize text-neutral-500 dark:text-neutral-400">
                  {NOMBRE_MESES[m.mes]} {String(m.anio).slice(2)}
                </span>
                <div className="h-6 flex-1 overflow-hidden rounded-lg bg-neutral-100 dark:bg-neutral-800">
                  <div
                    className="flex h-full items-center justify-end rounded-lg bg-acento px-2 text-[10px] font-bold text-black"
                    style={{ width: `${Math.max(8, Math.round((m.kwh / maxKwh) * 100))}%` }}
                  >
                    {Math.round(m.kwh)}
                  </div>
                </div>
                <span className="w-20 shrink-0 text-right text-xs font-bold tabular-nums text-neutral-700 dark:text-neutral-200">
                  {soles(m.recibo.total)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Onboarding */}
      {lecturas.length === 0 && (
        <section className="rounded-2xl border border-acento/40 bg-acento/10 p-4">
          <p className="text-sm font-bold text-acento">Empezá en 3 pasos</p>
          <ol className="mt-2 space-y-1.5 text-sm text-neutral-700 dark:text-neutral-200">
            <li>1. <b>Pestaña Luz</b> → "Registrar primera lectura" con la lectura actual del medidor.</li>
            <li>2. Fijá tus <b>tarifas BT5B</b> (botón Tarifas) con los valores de tu recibo.</li>
            <li>3. Tomá lecturas durante el mes → PowerTrack te da el <b>recibo proyectado</b>.</li>
          </ol>
        </section>
      )}
    </div>
  )
}
