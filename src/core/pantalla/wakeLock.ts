import { leer, guardar } from '@/core/storage/almacenamiento'
import { esNativo } from '@/core/natives/plataforma'
import { activarSiempreNativo, mantenerVentanaNativa } from '@/core/natives/vigilante'
import type { EstadoPantalla, ModoPantalla } from '@/types'
import { ESTADO_PANTALLA_POR_DEFECTO } from '@/types'

// ═══════════════════════════════════════════════════════════
// 🖥️ GESTOR DE PANTALLA — Wake Lock API con modos:
//   • siempre       → pantalla encendida mientras la app esté
//                      en primer plano (ideal: dejás PowerTrack
//                      abierto en el celular del Termux)
//   • cargando      → solo mientras esté conectada al cargador
//                      (Battery Status API; ideal 24/7 enchufado)
//   • bluetooth     → mientras haya Bluetooth disponible
//                      (experimental, se re-verifica cada 30 s)
//   • temporizador  → durante N minutos con cuenta regresiva
//   • apagado       → sin bloqueo
// Modo vela: capa negra casi total que atenua la pantalla sin
// soltar el bloqueo (menos burn-in en AMOLED).
// El wake lock se libera solo al pasar a segundo plano y se
// REARMA automáticamente al volver a primer plano.
// ═══════════════════════════════════════════════════════════

interface SentinelLike {
  release: () => Promise<void>
  addEventListener?: (tipo: string, cb: () => void) => void
}

interface BateriaLike {
  charging: boolean
  level: number
  addEventListener(tipo: string, cb: () => void): void
  removeEventListener(tipo: string, cb: () => void): void
}

export interface EstadoGestor {
  soporte: boolean
  modo: ModoPantalla
  activo: boolean
  motivo: string
  vela: boolean
  minutos: number
  minutosRestantes: number | null
  finTemporizador: number | null
  cargando: boolean | null
  nivelBateria: number | null
  bluetoothDisponible: boolean | null
}

const CLAVE = 'estado_pantalla'

class GestorPantalla {
  private oyentes = new Set<() => void>()
  private sentinel: SentinelLike | null = null
  private bateria: BateriaLike | null = null
  private timeoutFin: number | null = null
  private intervaloCuenta: number | null = null
  private intervaloBluetooth: number | null = null

  readonly estado: EstadoGestor = {
    soporte: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
    modo: 'apagado',
    activo: false,
    motivo: '',
    vela: false,
    minutos: 60,
    minutosRestantes: null,
    finTemporizador: null,
    cargando: null,
    nivelBateria: null,
    bluetoothDisponible: null,
  }

  constructor() {
    if (typeof document === 'undefined') return
    // v1.0.6: en el APK la pantalla la cuida el nativo (FLAG_KEEP_SCREEN_ON
    // + VigilanteService), aunque la WebView no traiga la Wake Lock API.
    if (esNativo()) this.estado.soporte = true
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        // Volvió a primer plano → el sistema liberó el lock al
        // ocultarse; lo rearmamos según el modo activo.
        void this.reaplicar()
      } else {
        this.estado.activo = false
        this.emitir()
      }
    })
  }

  // ── Observable ───────────────────────────────────────────

  suscribir(cb: () => void): () => void {
    this.oyentes.add(cb)
    return () => this.oyentes.delete(cb)
  }

  private emitir(): void {
    this.oyentes.forEach((cb) => cb())
  }

  // ── Bloqueo ──────────────────────────────────────────────

  private async pedir(motivo: string): Promise<void> {
    // v1.0.6 — APK: la WebView de Android NO soporta la Wake Lock API
    // (por eso el modo "Siempre" no hacía nada). El nativo pone
    // FLAG_KEEP_SCREEN_ON en la ventana de PowerTrack: cero permisos.
    if (esNativo()) {
      const ok = await mantenerVentanaNativa(true)
      if (ok) {
        this.estado.activo = true
        this.estado.motivo = motivo
        this.emitir()
        return
      }
    }
    if (!this.estado.soporte) return
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request(tipo: 'screen'): Promise<SentinelLike> }
      }
      this.sentinel = await nav.wakeLock!.request('screen')
      this.estado.activo = true
      this.estado.motivo = motivo
      this.sentinel.addEventListener?.('release', () => {
        // se liberó (manual o al ocultar la app) — sincronizar
        this.estado.activo = false
        this.emitir()
      })
    } catch (e) {
      this.estado.activo = false
      console.warn('[pantalla] wakeLock falló', e)
    }
    this.emitir()
  }

  private async liberar(): Promise<void> {
    try {
      await this.sentinel?.release()
    } catch {
      /* ya estaba liberado */
    }
    this.sentinel = null
    if (esNativo()) {
      try {
        await mantenerVentanaNativa(false)
      } catch {
        /* sin puente nativo */
      }
    }
    this.estado.activo = false
    this.estado.motivo = ''
    this.emitir()
  }

  // ── Modos ────────────────────────────────────────────────

  async fijarModo(modo: ModoPantalla): Promise<void> {
    this.limpiarTimers()
    // v1.0.7 — si dejamos el modo «siempre»: apagar el servicio de
    // wake lock sostenido (se detiene del todo si no hay apps elegidas).
    if (esNativo() && this.estado.modo === 'siempre' && modo !== 'siempre') {
      await activarSiempreNativo(false)
    }
    this.estado.modo = modo
    this.estado.minutosRestantes = null
    this.estado.finTemporizador = null
    this.persistir()

    switch (modo) {
      case 'apagado': {
        await this.liberar()
        break
      }
      case 'siempre': {
        // v1.0.7 — APK: servicio NATIVO con wake lock sostenido
        // (mismo mecanismo que Wakey: funciona incluso con la app
        // en segundo plano) + flag de ventana como respaldo.
        if (esNativo()) await activarSiempreNativo(true)
        await this.pedir('siempre — pantalla encendida (nativo)')
        break
      }
      case 'cargando': {
        await this.conectarBateria()
        if (this.estado.cargando === true) {
          await this.pedir('cargando (enchufado)')
        } else {
          await this.liberar() // a la espera de que enchufes
        }
        break
      }
      case 'bluetooth': {
        await this.verificarBluetooth()
        this.intervaloBluetooth = window.setInterval(() => void this.verificarBluetooth(), 30_000)
        break
      }
      case 'temporizador': {
        const minutos = Math.max(1, this.estado.minutos || 60)
        const fin = Date.now() + minutos * 60_000
        await this.pedir(`temporizador (${minutos} min)`)
        this.estado.finTemporizador = fin
        this.estado.minutosRestantes = minutos
        this.timeoutFin = window.setTimeout(() => {
          void this.liberar()
        }, minutos * 60_000)
        this.intervaloCuenta = window.setInterval(() => {
          this.estado.minutosRestantes = Math.max(0, Math.ceil((fin - Date.now()) / 60_000))
          this.emitir()
        }, 1000)
        this.emitir()
        break
      }
    }
  }

  /** Cambia la duración del temporizador (y lo reinicia si está corriendo). */
  async fijarMinutos(minutos: number): Promise<void> {
    const valor = Math.max(1, Math.min(720, Math.round(minutos || 60)))
    this.estado.minutos = valor
    this.persistir()
    if (this.estado.modo === 'temporizador') await this.fijarModo('temporizador')
    this.emitir()
  }

  // ── Vela ─────────────────────────────────────────────────

  fijarVela(activar: boolean): void {
    this.estado.vela = activar
    this.persistir()
    let capa = document.getElementById('powertrack-vela')
    if (activar) {
      if (!capa) {
        capa = document.createElement('div')
        capa.id = 'powertrack-vela'
        capa.style.cssText =
          'position:fixed;inset:0;background:rgba(0,0,0,.93);z-index:99999;pointer-events:none;transition:opacity .3s;opacity:0'
        document.body.appendChild(capa)
      }
      requestAnimationFrame(() => {
        capa!.style.opacity = '1'
      })
    } else if (capa) {
      capa.style.opacity = '0'
      const aBorrar = capa
      window.setTimeout(() => aBorrar.remove(), 350)
    }
    this.emitir()
  }

  // ── Batería / Bluetooth ──────────────────────────────────

  private onCarga = (): void => {
    if (!this.bateria) return
    this.estado.cargando = this.bateria.charging
    this.estado.nivelBateria = Math.round(this.bateria.level * 100)
    if (this.estado.modo === 'cargando') {
      if (this.bateria.charging) void this.pedir('cargando (enchufado)')
      else void this.liberar()
    }
    this.emitir()
  }

  private async conectarBateria(): Promise<void> {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BateriaLike> }
    try {
      if (!this.bateria && typeof nav.getBattery === 'function') {
        this.bateria = await nav.getBattery()
        this.bateria.addEventListener('chargingchange', this.onCarga)
        this.bateria.addEventListener('levelchange', this.onCarga)
      }
      if (this.bateria) {
        this.estado.cargando = this.bateria.charging
        this.estado.nivelBateria = Math.round(this.bateria.level * 100)
      } else {
        this.estado.cargando = null
      }
    } catch {
      this.estado.cargando = null
    }
    this.emitir()
  }

  private async verificarBluetooth(): Promise<void> {
    const nav = navigator as Navigator & { bluetooth?: { getAvailability?: () => Promise<boolean> } }
    try {
      const disponible = nav.bluetooth?.getAvailability ? await nav.bluetooth.getAvailability() : null
      this.estado.bluetoothDisponible = disponible
      if (disponible === true) {
        await this.pedir('bluetooth disponible')
      } else if (disponible === false) {
        await this.liberar()
      }
    } catch {
      this.estado.bluetoothDisponible = null
    }
    this.emitir()
  }

  // ── Limpieza / persistencia ──────────────────────────────

  private limpiarTimers(): void {
    if (this.timeoutFin !== null) {
      window.clearTimeout(this.timeoutFin)
      this.timeoutFin = null
    }
    if (this.intervaloCuenta !== null) {
      window.clearInterval(this.intervaloCuenta)
      this.intervaloCuenta = null
    }
    if (this.intervaloBluetooth !== null) {
      window.clearInterval(this.intervaloBluetooth)
      this.intervaloBluetooth = null
    }
    if (this.bateria) {
      this.bateria.removeEventListener('chargingchange', this.onCarga)
      this.bateria.removeEventListener('levelchange', this.onCarga)
    }
  }

  private persistir(): void {
    const estado: EstadoPantalla = {
      modo: this.estado.modo,
      minutos: this.estado.minutos,
      vela: this.estado.vela,
    }
    guardar(CLAVE, estado)
  }

  /** Al volver a primer plano: re-evalúa el modo y vuelve a pedir el lock. */
  private async reaplicar(): Promise<void> {
    if (this.estado.modo === 'apagado') return
    await this.fijarModo(this.estado.modo)
  }

  /** Restaura el modo guardado al abrir la app (llamar una vez al arrancar). */
  async restaurar(): Promise<void> {
    const guardado = leer<EstadoPantalla>(CLAVE, ESTADO_PANTALLA_POR_DEFECTO)
    this.estado.minutos = Math.max(1, guardado.minutos || 60)
    if (guardado.vela) this.fijarVela(true)
    if (guardado.modo && guardado.modo !== 'apagado') await this.fijarModo(guardado.modo)
  }
}

export const gestorPantalla = new GestorPantalla()
