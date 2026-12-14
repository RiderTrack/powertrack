// ═══════════════════════════════════════════════════════════
// ⬇️ ACTUALIZADOR — detecta nuevas versiones desde GitHub
// Releases (repo público, SIN token) y desde v1.0.3 baja el APK
// DENTRO de la app (descarga con barra de progreso) y abre
// directo el instalador de Android — sin pasar por el navegador.
//
//   https://github.com/RiderTrack/powertrack/releases/latest/download/PowerTrack.apk
//
// Cada build del CI crea un release con tag "build-N" (N =
// número de ejecución). La app compara ese N con su propio
// APP_BUILD (inyectado también por el CI).
// ═══════════════════════════════════════════════════════════

import { Directory, Filesystem, type ProgressStatus } from '@capacitor/filesystem'
import { FileOpener } from '@capawesome-team/capacitor-file-opener'

const REPO = 'RiderTrack/powertrack'
const URL_RELEASE = `https://api.github.com/repos/${REPO}/releases/latest`

/** Link directo al APK del último release — siempre vigente. */
export const APK_URL = `https://github.com/${REPO}/releases/latest/download/PowerTrack.apk`

export interface InfoRelease {
  build: number
  titulo: string
  notas: string
  fecha: string
}

export type Resultado =
  | { estado: 'actualizada' }
  | { estado: 'disponible'; actual: InfoRelease }
  | { estado: 'sin-conexion' }

/**
 * Pregunta a GitHub cuál es el último build publicado y lo
 * compara con el build instalado. Nunca lanza: si no hay red,
 * rate-limit o respuesta rara → "sin-conexion" silencioso.
 */
export async function buscarActualizacion(buildInstalado: number): Promise<Resultado> {
  try {
    const ctrl = new AbortController()
    const cancelar = window.setTimeout(() => ctrl.abort(), 8000)
    const res = await fetch(URL_RELEASE, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
      signal: ctrl.signal,
    })
    window.clearTimeout(cancelar)
    if (!res.ok) return { estado: 'sin-conexion' }
    const rel: { tag_name?: string; name?: string; body?: string; published_at?: string } = await res.json()
    const m = /^build-(\d+)$/i.exec(String(rel.tag_name ?? ''))
    if (!m) return { estado: 'sin-conexion' }
    const build = Number(m[1])
    if (!Number.isFinite(build) || build <= buildInstalado) return { estado: 'actualizada' }
    return {
      estado: 'disponible',
      actual: {
        build,
        titulo: String(rel.name ?? rel.tag_name ?? 'PowerTrack'),
        notas: String(rel.body ?? '').split('\n')[0]?.slice(0, 140) ?? '',
        fecha: String(rel.published_at ?? ''),
      },
    }
  } catch {
    return { estado: 'sin-conexion' }
  }
}

// ═══════════════════════════════════════════════════════════
// 📦 v1.0.3 — DESCARGA + INSTALACIÓN 100% IN-APP
//
// descargarApk: baja el APK a la caché PRIVADA de la app
// (no pide permisos de almacenamiento) reportando bytes/total
// para la barra de progreso. abrirInstalador: abre el APK con
// el gestor de paquetes de Android → aparece el botón Instalar.
// ═══════════════════════════════════════════════════════════

const NOMBRE_APK = 'PowerTrack-update.apk'
const MIME_APK = 'application/vnd.android.package-archive'

/** Descarga el APK y devuelve la ruta absoluta donde quedó. */
export async function descargarApk(url: string, alProgresar?: (bytes: number, total: number) => void): Promise<string> {
  // borra un APK viejo de una actualización anterior (si quedó)
  try {
    await Filesystem.deleteFile({ path: NOMBRE_APK, directory: Directory.Cache })
  } catch {
    /* no existía — normal */
  }
  const oyente = alProgresar
    ? await Filesystem.addListener('progress', (s: ProgressStatus) => {
        if (s.url === url) alProgresar(s.bytes, s.contentLength)
      })
    : null
  try {
    const r = await Filesystem.downloadFile({ url, path: NOMBRE_APK, directory: Directory.Cache })
    return r.path ?? ''
  } finally {
    void oyente?.remove()
  }
}

/**
 * Abre el APK descargado → Android muestra el instalador del
 * sistema. Puede pedir UNA VEZ "Permitir instalar apps
 * desconocidas" para PowerTrack — es el flujo estándar de
 * Android; después instala ENCIMA sin borrar nada.
 */
export async function abrirInstalador(ruta: string): Promise<void> {
  await FileOpener.openFile({ path: ruta, mimeType: MIME_APK })
}
