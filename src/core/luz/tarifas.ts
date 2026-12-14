import type { BloqueTarifa, Lectura, Tarifa } from '@/types'

// ═══════════════════════════════════════════════════════════
// 💸 MOTOR DE TARIFAS — BT5B residencial (Lima, Pluz Energía).
//
// Valores por defecto (nov 2026, sin IGV):
//   bloque 31–140 kWh → S/ 0.6318/kWh   ✅ según el usuario
//   bloque >140 kWh   → S/ 0.6457/kWh   ✅ validado (0.76 c/IGV)
//   cargo fijo S/ 4.80 · alumbrado S/ 12.75 · IGV 18%
// El bloque 1 (1–30 kWh) queda ESTIMADO en 0.6318 — ajustalo
// en "Tarifas" con el valor exacto de tu recibo.
// TODO es editable desde la app; se guarda en localStorage.
// ═══════════════════════════════════════════════════════════

export const TARIFA_POR_DEFECTO: Tarifa = {
  cargoFijo: 4.8,
  alumbrado: 12.75,
  igv: 0.18,
  bloques: [
    { desde: 1, hasta: 30, precio: 0.6318 }, // ⚠️ estimado — editable
    { desde: 31, hasta: 140, precio: 0.6318 },
    { desde: 141, hasta: null, precio: 0.6457 },
  ],
}

export const NOMBRE_MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre',
]

/** Formatea soles con 2 decimales: `S/ 123.45`. */
export function soles(n: number): string {
  return `S/ ${n.toFixed(2)}`
}

/** kWh con separador de miles local. */
export function kwh(n: number): string {
  return `${Math.round(n).toLocaleString('es-PE')} kWh`
}

// ── Recibo ────────────────────────────────────────────────

/** Costo de energía por bloques progresivos (sin IGV). */
export function energiaPorBloques(consumo: number, bloques: BloqueTarifa[]): number {
  let costo = 0
  const ordenados = [...bloques].sort((a, b) => a.desde - b.desde)
  for (const b of ordenados) {
    const consumido = Math.min(consumo, b.hasta ?? Number.POSITIVE_INFINITY) - b.desde + 1
    if (consumido > 0) costo += consumido * b.precio
  }
  return costo
}

export interface Recibo {
  kwh: number
  energia: number
  cargoFijo: number
  alumbrado: number
  subtotal: number
  igvMonto: number
  total: number
}

/** Recibo completo para un consumo: bloques + cargo fijo + alumbrado + IGV. */
export function calcularRecibo(consumo: number, tarifa: Tarifa): Recibo {
  const kwhMes = Math.max(0, Math.round(consumo))
  const energia = energiaPorBloques(kwhMes, tarifa.bloques)
  const subtotal = energia + tarifa.cargoFijo + tarifa.alumbrado
  const igvMonto = subtotal * tarifa.igv
  return {
    kwh: kwhMes,
    energia,
    cargoFijo: tarifa.cargoFijo,
    alumbrado: tarifa.alumbrado,
    subtotal,
    igvMonto,
    total: subtotal + igvMonto,
  }
}

// ── Meses ─────────────────────────────────────────────────

export interface Proyeccion {
  kwhProyectado: number
  reciboProyectado: Recibo
  kwhActual: number
  diasTranscurridos: number
  diasTotales: number
}

/** Proyecta el mes a partir de las lecturas existentes (consumo/día × días del mes). */
export function proyectarMes(lecturasDelMes: Lectura[], tarifa: Tarifa, ahora = Date.now()): Proyeccion | null {
  const ordenadas = [...lecturasDelMes].sort((a, b) => a.fecha - b.fecha)
  const primera = ordenadas[0]
  if (!primera) return null
  const ultima = ordenadas[ordenadas.length - 1]
  const kwhActual = Math.max(0, ultima.valor - primera.valor)
  const hoy = new Date(ahora)
  const diasTotales = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate()
  const diasTranscurridos = Math.max(
    1,
    Math.min(diasTotales, Math.floor((ahora - primera.fecha) / 86_400_000) + 1),
  )
  const kwhProyectado = Math.round((kwhActual / diasTranscurridos) * diasTotales)
  return {
    kwhProyectado,
    reciboProyectado: calcularRecibo(kwhProyectado, tarifa),
    kwhActual,
    diasTranscurridos,
    diasTotales,
  }
}

export interface ResumenMes {
  clave: string
  anio: number
  mes: number // 0–11
  kwh: number
  lecturas: Lectura[]
  recibo: Recibo
  abierta: boolean
  proyeccion: Proyeccion | null
}

function claveMes(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`
}

/** Agrupa lecturas por mes calendario (local), de más reciente a más viejo. */
export function resumenesPorMes(lecturas: Lectura[], tarifa: Tarifa, ahora = Date.now()): ResumenMes[] {
  const porMes = new Map<string, Lectura[]>()
  for (const l of lecturas) {
    const clave = claveMes(new Date(l.fecha))
    porMes.set(clave, [...(porMes.get(clave) ?? []), l])
  }
  const hoy = new Date(ahora)
  return [...porMes.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([clave, ls]) => {
      const ordenadas = [...ls].sort((a, b) => a.fecha - b.fecha)
      const consumo = Math.max(0, ordenadas[ordenadas.length - 1].valor - ordenadas[0].valor)
      const [anio, mes] = clave.split('-').map(Number)
      const abierta = anio === hoy.getFullYear() && mes - 1 === hoy.getMonth()
      return {
        clave,
        anio,
        mes: mes - 1,
        kwh: consumo,
        lecturas: ordenadas,
        recibo: calcularRecibo(consumo, tarifa),
        abierta,
        proyeccion: abierta ? proyectarMes(ordenadas, tarifa, ahora) : null,
      }
    })
}

// ── Validaciones ──────────────────────────────────────────

/** Advertencia si la nueva lectura es MENOR que la última registrada (medidor reiniciado o error). */
export function advertenciaLectura(valor: number, lecturas: Lectura[]): string | null {
  if (lecturas.length === 0) return null
  const ultima = [...lecturas].sort((a, b) => a.fecha - b.fecha).at(-1)!
  if (valor < ultima.valor) {
    return `La lectura ${valor.toLocaleString('es-PE')} es MENOR que la última registrada (${ultima.valor.toLocaleString('es-PE')}). Si el medidor no se reinició, revisala antes de guardar.`
  }
  return null
}

// ── IA ────────────────────────────────────────────────────

/** Extrae el número del medidor de la respuesta de la IA (toma la corrida de dígitos más larga, 2–9). */
export function extraerNumeroIA(texto: string): number | null {
  const limpio = texto.replace(/[,.\s]/g, '')
  const corridas = limpio.match(/\d{2,9}/g)
  if (!corridas || corridas.length === 0) return null
  const mejor = corridas.reduce((a, b) => (b.length > a.length ? b : a))
  const n = Number.parseInt(mejor, 10)
  return Number.isFinite(n) && n > 0 ? n : null
}
