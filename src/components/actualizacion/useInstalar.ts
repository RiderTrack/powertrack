import { useCallback, useState } from 'react'
import { APK_URL, abrirInstalador, descargarApk } from '@/services/actualizador'
import { abrirURL, esNativo, vibrar } from '@/core/natives/plataforma'

// ═══════════════════════════════════════════════════════════
// 🔧 USE INSTALAR — la lógica de "descargar e instalar" que
// comparten el modal de actualización (al abrir la app) y la
// sección Actualizaciones de Ajustes.
//
// Fases: '' → bajando → instalando → (vuelve a '' tras disparar
// el instalador) | 'fallo' si todo falló.
// En web, o si algo falla en Android, degrada al navegador
// (el flujo de v1.0.2 — nunca deja al usuario sin camino).
// ═══════════════════════════════════════════════════════════

export type FaseInstalacion = '' | 'bajando' | 'instalando' | 'fallo'
export type ComoInstalo = 'nativo' | 'navegador' | 'fallo'

export function useInstalar() {
  const [fase, setFase] = useState<FaseInstalacion>('')
  const [bytes, setBytes] = useState(0)
  const [total, setTotal] = useState(0)

  const instalar = useCallback(async (): Promise<ComoInstalo> => {
    vibrar()
    // web / desarrollo → descarga por navegador
    if (!esNativo()) {
      const ok = await abrirURL(APK_URL)
      return ok ? 'navegador' : 'fallo'
    }
    setFase('bajando')
    setBytes(0)
    setTotal(0)
    try {
      const ruta = await descargarApk(APK_URL, (b, t) => {
        setBytes(b)
        setTotal(t)
      })
      setFase('instalando')
      await abrirInstalador(ruta)
      // el instalador de Android quedó en pantalla: si el usuario
      // vuelve sin instalar, el botón queda listo para reintentar
      setFase('')
      return 'nativo'
    } catch {
      // plan B: Custom Tab del navegador (flujo v1.0.2)
      const ok = await abrirURL(APK_URL)
      setFase(ok ? '' : 'fallo')
      return ok ? 'navegador' : 'fallo'
    }
  }, [])

  return { fase, bytes, total, instalar }
}
