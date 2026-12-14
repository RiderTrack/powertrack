import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Share } from '@capacitor/share'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Browser } from '@capacitor/browser'

// ═══════════════════════════════════════════════════════════
// 📱 CAPA NATIVA — Capacitor con guardas web: todo lo de acá
// se puede llamar desde cualquier vista sin pensar en la
// plataforma (en web degrada silenciosamente).
// ═══════════════════════════════════════════════════════════

export const esNativo = (): boolean => Capacitor.isNativePlatform()

/** 'web' | 'android' | 'ios' */
export const plataformaActual = (): string => Capacitor.getPlatform()

export async function vibrar(intensidad: 'ligera' | 'media' | 'fuerte' = 'ligera'): Promise<void> {
  try {
    const estilo =
      intensidad === 'fuerte' ? ImpactStyle.Heavy : intensidad === 'media' ? ImpactStyle.Medium : intensidad === 'ligera' ? ImpactStyle.Light : ImpactStyle.Medium
    await Haptics.impact({ style: estilo })
  } catch {
    /* web sin soporte */
  }
}

export async function compartir(datos: { titulo?: string; texto?: string; url?: string }): Promise<boolean> {
  try {
    await Share.share({
      title: datos.titulo,
      text: datos.texto,
      url: datos.url,
      dialogTitle: datos.titulo,
    })
    return true
  } catch {
    return false // cancelado o sin soporte
  }
}

/** Abre la cámara/galería y devuelve la foto como dataUrl (null si canceló). */
export async function tomarFoto(calidad = 80): Promise<string | null> {
  try {
    const foto = await Camera.getPhoto({
      quality: calidad,
      resultType: CameraResultType.DataUrl,
      source: CameraSource.Prompt,
      width: 1600,
    })
    return foto.dataUrl ?? null
  } catch {
    return null
  }
}

/** v1.0.2 — ⚡ ACTUALIZADOR: abre una URL externa (APK, página):
 * Custom Tab en Android (ahí baja el APK y salta la notificación
 * de descarga), pestaña nueva en web. Patrón de MusicTrack. */
export async function abrirURL(url: string): Promise<boolean> {
  try {
    if (esNativo()) {
      await Browser.open({ url, presentationStyle: 'fullscreen' })
    } else {
      window.open(url, '_blank', 'noopener')
    }
    return true
  } catch {
    try {
      window.open(url, '_blank', 'noopener')
      return true
    } catch {
      return false
    }
  }
}
