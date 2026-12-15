import { registerPlugin } from '@capacitor/core'
import { esNativo } from './plataforma'

// ═══════════════════════════════════════════════════════════
// 🔔 v1.0.5 — RECORDATORIO DE LECTURA (plugin nativo propio
// "RecordatorioLectura", registrado en MainActivity por el CI).
// Alarma NATIVA (AlarmManager) que avisa todos los días a la
// hora elegida para que no se le pase al usuario anotar la
// lectura del medidor. Suena aunque PowerTrack esté cerrada
// (el aviso lo lanza Android, no la WebView) y se rearma solo
// tras reiniciar el teléfono (ArranqueReceiver).
// En web no existe → todas las llamadas degradan silenciosamente.
// ═══════════════════════════════════════════════════════════

export interface EstadoRecordatorio {
  activo: boolean
  hora: number
  minuto: number
  /** Cuándo suena el próximo aviso (ms epoch). 0 si no hay alarma. */
  proximoMs: number
  /** ¿Se pueden mostrar notificaciones? (Android 13+ las pide) */
  notificaciones: boolean
}

interface RecordatorioPlugin {
  programar(opciones: { hora: number; minuto: number }): Promise<void>
  cancelar(): Promise<void>
  estado(): Promise<EstadoRecordatorio>
  /** Dispara el aviso de prueba en ~4 s (para verificar que todo suena). */
  probar(): Promise<void>
}

const plugin = registerPlugin<RecordatorioPlugin>('RecordatorioLectura')

/** Programa (o re-programa) el aviso diario a la hora indicada. */
export async function programarRecordatorio(hora: number, minuto: number): Promise<boolean> {
  if (!esNativo()) return false
  try {
    await plugin.programar({ hora, minuto })
    return true
  } catch {
    return false
  }
}

/** Apaga el recordatorio y su rearme al reiniciar. */
export async function cancelarRecordatorio(): Promise<boolean> {
  if (!esNativo()) return true
  try {
    await plugin.cancelar()
    return true
  } catch {
    return false
  }
}

/** Estado nativo: configurado / hora / próximo aviso / permiso de avisos. */
export async function estadoRecordatorio(): Promise<EstadoRecordatorio | null> {
  if (!esNativo()) return null
  try {
    return await plugin.estado()
  } catch {
    return null
  }
}

/** Aviso de prueba: suena en ~4 segundos. */
export async function probarRecordatorio(): Promise<boolean> {
  if (!esNativo()) return false
  try {
    await plugin.probar()
    return true
  } catch {
    return false
  }
}
