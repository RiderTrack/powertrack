import { registerPlugin } from '@capacitor/core'
import { esNativo } from './plataforma'

// ═══════════════════════════════════════════════════════════
// 📱 v1.0.4 — VIGILANTE DE PANTALLA (plugin nativo propio
// "PantallaVigilante", registrado en MainActivity por el CI).
// Servicio en primer plano que mantiene la pantalla encendida
// mientras las apps elegidas (ej. Termux) están en primer plano.
// Es NATIVO: funciona en el APK aunque la WebView no soporte la
// Wake Lock API, y sigue activo para OTRAS apps.
// En web no existe → todas las llamadas degradan silenciosamente.
// ═══════════════════════════════════════════════════════════

export interface AppInstalada {
  nombre: string
  paquete: string
}

export interface EstadoVigilante {
  corriendo: boolean
  vigilando: boolean
  cuidando: string
  /** v1.0.7 — el servicio sostiene el wake lock en modo «siempre» (como Wakey). */
  siempre: boolean
  /** v1.0.9 — opción «mientras carga» activa en el servicio. */
  carga?: boolean
  /** v1.0.9 — ¿está enchufado al cargador ahora? */
  cargando?: boolean
  /** v1.0.9 — última app vista en primer plano (diagnóstico en vivo). */
  ultima?: string
  /** v1.0.9 — ¿tiene el permiso de uso (para vigilar otras apps)? */
  permisoUso?: boolean
  /** v1.0.8 — burbujita «ON» flotando ahora mismo (sostiene la pantalla desde afuera). */
  burbuja?: boolean
  /** v1.0.8 — ¿concedió el permiso «mostrar sobre otras apps»? */
  permisoEncima?: boolean
}

interface PantallaVigilantePlugin {
  permisoUso(): Promise<{ concedido: boolean }>
  abrirAjustesUso(): Promise<void>
  iniciar(opciones: { paquetes: string[]; siempre?: boolean }): Promise<void>
  detener(): Promise<void>
  estado(): Promise<EstadoVigilante>
  listarApps(): Promise<{ apps: AppInstalada[] }>
  /** v1.0.6 — FLAG_KEEP_SCREEN_ON en la ventana de PowerTrack (sin permisos). */
  mantenerVentana(opciones: { mantener: boolean }): Promise<void>
  /** v1.0.7 — modo SIEMPRE: wake lock sostenido por el servicio (mecanismo de Wakey). */
  siempre(opciones: { activar: boolean }): Promise<void>
  /** v1.0.9 — opción MIENTRAS CARGA: pantalla encendida mientras esté enchufada. */
  carga(opciones: { activar: boolean }): Promise<void>
  /** v1.0.8 — ¿tiene el permiso «mostrar sobre otras apps» (para la burbujita)? */
  permisoEncima(): Promise<{ concedido: boolean }>
  /** v1.0.8 — abre el ajuste «Mostrar sobre otras apps» (una sola vez). */
  abrirAjustesEncima(): Promise<void>
}

const plugin = registerPlugin<PantallaVigilantePlugin>('PantallaVigilante')

/** ¿Ya otorgó el permiso especial de "acceso de uso de apps"? */
export async function permisoUso(): Promise<boolean> {
  if (!esNativo()) return false
  try {
    const { concedido } = await plugin.permisoUso()
    return concedido
  } catch {
    return false
  }
}

/** Abre el ajuste de Android "Acceso de uso" (manual, una sola vez). */
export async function abrirAjustesUso(): Promise<boolean> {
  if (!esNativo()) return false
  try {
    await plugin.abrirAjustesUso()
    return true
  } catch {
    return false
  }
}

/** Arranca (o re-configura en caliente) el vigilante con las apps elegidas. */
export async function iniciarVigilante(paquetes: string[]): Promise<boolean> {
  if (!esNativo() || paquetes.length === 0) return false
  try {
    await plugin.iniciar({ paquetes })
    return true
  } catch {
    return false
  }
}

/** Detiene el vigilante (y apaga el rearme al reiniciar el teléfono). */
export async function detenerVigilante(): Promise<boolean> {
  if (!esNativo()) return true
  try {
    await plugin.detener()
    return true
  } catch {
    return false
  }
}

/** Estado vivo: corriendo / vigilando (pantalla siendo mantenida) / qué app cuida. */
export async function estadoVigilante(): Promise<EstadoVigilante | null> {
  if (!esNativo()) return null
  try {
    return await plugin.estado()
  } catch {
    return null
  }
}

/** Apps instaladas con ícono de lanzador (para el selector). */
export async function listarAppsInstaladas(): Promise<AppInstalada[]> {
  if (!esNativo()) return []
  try {
    const { apps } = await plugin.listarApps()
    return [...apps].sort((a, b) => a.nombre.localeCompare(b.nombre))
  } catch {
    return []
  }
}

/**
 * v1.0.7 — MODO SIEMPRE (mismo mecanismo que Wakey): el servicio
 * nativo sostiene un wake lock de pantalla encendida SIN importar
 * qué app esté abierta — funciona hasta con PowerTrack en segundo
 * plano o en la pantalla de inicio. Con activar=false se apaga
 * (y el servicio se detiene del todo si no hay apps elegidas).
 */
export async function activarSiempreNativo(activar: boolean): Promise<boolean> {
  if (!esNativo()) return false
  try {
    await plugin.siempre({ activar })
    return true
  } catch {
    return false
  }
}

/**
 * v1.0.6 — Mantiene encendida la pantalla mientras la VENTANA de
 * PowerTrack esté visible (FLAG_KEEP_SCREEN_ON nativo). Es el
 * reemplazo de la Wake Lock API, que la WebView de Android no
 * soporta: no pide ningún permiso y no gasta batería cuando la
 * app pasa a segundo plano (el flag solo actúa con la ventana visible).
 */
export async function mantenerVentanaNativa(mantener: boolean): Promise<boolean> {
  if (!esNativo()) return false
  try {
    await plugin.mantenerVentana({ mantener })
    return true
  } catch {
    return false
  }
}

/**
 * v1.0.9 — OPCIÓN «MIENTRAS CARGA» (como las apps pro): el servicio
 * nativo mantiene la pantalla encendida SOLO mientras esté enchufada
 * al cargador, con cualquier app abierta — se apaga sola al
 * desenchufar y se rearma al volver a enchufar. Combinable con
 * «Siempre» y «Apps en primer plano».
 */
export async function activarCargaNativa(activar: boolean): Promise<boolean> {
  if (!esNativo()) return false
  try {
    await plugin.carga({ activar })
    return true
  } catch {
    return false
  }
}

/**
 * v1.0.8 — ¿Ya concedió el permiso «Mostrar sobre otras apps»?
 * Sin él, la burbujita no puede flotar sobre Termux y demás apps.
 */
export async function permisoEncima(): Promise<boolean> {
  if (!esNativo()) return false
  try {
    const { concedido } = await plugin.permisoEncima()
    return concedido
  } catch {
    return false
  }
}

/**
 * v1.0.8 — Abre el ajuste de Android «Mostrar sobre otras apps»,
 * directo al renglón de PowerTrack (una sola vez).
 */
export async function abrirAjustesEncima(): Promise<boolean> {
  if (!esNativo()) return false
  try {
    await plugin.abrirAjustesEncima()
    return true
  } catch {
    return false
  }
}
