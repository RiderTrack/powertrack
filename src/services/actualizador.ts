// ═══════════════════════════════════════════════════════════
// ⬇️ ACTUALIZADOR — detecta nuevas versiones desde GitHub
// Releases (repo público, SIN token) y expone el link directo
// del APK, que siempre apunta al último release:
//
//   https://github.com/RiderTrack/powertrack/releases/latest/download/PowerTrack.apk
//
// Cada build del CI crea un release con tag "build-N" (N =
// número de ejecución). La app compara ese N con su propio
// APP_BUILD (inyectado también por el CI).
// ═══════════════════════════════════════════════════════════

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
