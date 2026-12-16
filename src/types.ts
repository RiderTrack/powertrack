// ═══════════════════════════════════════════════════════════
// ⚡ PowerTrack — tipos compartidos de toda la app
// ═══════════════════════════════════════════════════════════

export type Tema = 'oscuro' | 'claro' | 'auto'

export type PestannaId = 'inicio' | 'luz' | 'pantalla' | 'ajustes'

export interface Ajustes {
  tokenIA: string
  modeloIA: string
  onboardingVisto: boolean
}

export const AJUSTES_POR_DEFECTO: Ajustes = {
  tokenIA: '',
  modeloIA: 'claude-sonnet-4-5-20250929',
  onboardingVisto: false,
}

export interface Sesion {
  uid: string
  nombre: string
  foto?: string
  esLocal: boolean
}

// ── 🔦 LUZ: lecturas del medidor ──────────────────────────

/** 'inicio' = arranque del mes · 'intermedia' = proyección · 'fin' = cierre del mes. */
export type TipoLectura = 'inicio' | 'intermedia' | 'fin'

export interface Lectura {
  id: string
  /** Valor del contador acumulado del medidor en kWh. */
  valor: number
  tipo: TipoLectura
  /** Fecha/hora de la lectura (ms epoch). */
  fecha: number
  /** Cómo se obtuvo: escrita a mano o leída por la IA desde una foto. */
  origen: 'manual' | 'ia'
}

// ── 💸 LUZ: tarifa BT5B (Lima) ────────────────────────────

/** Bloque de consumo: [desde..hasta] kWh a `precio` S/ por kWh (hasta null = sin límite). */
export interface BloqueTarifa {
  desde: number
  hasta: number | null
  precio: number
}

export interface Tarifa {
  /** Cargo fijo por período (S/). */
  cargoFijo: number
  /** Alumbrado público (S/). */
  alumbrado: number
  /** IGV como fracción (0.18 = 18%). */
  igv: number
  bloques: BloqueTarifa[]
}

// ── 🖥️ PANTALLA: wake lock ───────────────────────────────

/** Opciones de pantalla independientes (v1.0.9, como las apps pro). */
export type OpcionPantalla = 'siempre' | 'carga' | 'bluetooth' | 'temporizador'

export interface EstadoPantalla {
  /** Pantalla encendida TODO el tiempo (nativo en el APK). */
  siempre: boolean
  /** Encendida solo mientras esté enchufada al cargador. */
  carga: boolean
  /** Encendida mientras haya Bluetooth disponible (web, experimental). */
  bluetooth: boolean
  /** Encendida durante N minutos con cuenta regresiva. */
  temporizador: boolean
  /** Duración del temporizador (minutos). */
  minutos: number
  /** Modo vela: capa oscura que atenúa sin soltar el wake lock. */
  vela: boolean
}

export const ESTADO_PANTALLA_POR_DEFECTO: EstadoPantalla = {
  siempre: false,
  carga: false,
  bluetooth: false,
  temporizador: false,
  minutos: 60,
  vela: false,
}
