import { leer, guardar } from '@/core/storage/almacenamiento'
import { esNativo } from '@/core/natives/plataforma'
import { activarCargaNativa, activarSiempreNativo, mantenerVentanaNativa } from '@/core/natives/vigilante'
import type { EstadoPantalla, OpcionPantalla } from '@/types'
import { ESTADO_PANTALLA_POR_DEFECTO } from '@/types'

// ═══════════════════════════════════════════════════════════
// 🖥️ GESTOR DE PANTALLA — v1.0.9: OPCIONES INDEPENDIENTES
// (como las apps pro), que se combinan entre sí:
//   • siempre      → pantalla encendida TODO el tiempo (nativo)
//   • carga        → solo mientras esté enchufada al cargador
//                    (nativo en APK / Battery API en web)
//   • apps         → mientras Termux u otras apps elegidas estén
//                    en primer plano (lo maneja AppsPrimerPlano,
//                    con su propio interruptor)
//   • bluetooth    → mientras haya Bluetooth (web, experimental)
//   • temporizador → durante N minutos con cuenta regresiva
// En el APK las opciones nativas corren en un SERVICIO que ORA
// las condiciones: basta que UNA se cumpla para sostener la
// pantalla (con la burbujita 🟢 si otra app está al frente).
// Modo vela: capa negra casi total que atenua la pantalla sin
// soltar el bloqueo (menos burn-in en AMOLED).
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
  siempre: boolean
  carga: boolean
  bluetooth: boolean
  temporizador: boolean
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
    siempre: false,
    carga: false,
    bluetooth: false,
    temporizador: false,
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
        // ocultarse; lo rearmamos según las opciones activas.
        if (this.algunaOpcion()) void this.reaplicar()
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

  algunaOpcion(): boolean {
    const e = this.estado
    return e.siempre || e.carga || e.bluetooth || e.temporizador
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

  // ── Opciones independientes (v1.0.9) ────────────────────

  async fijarOpcion(opcion: OpcionPantalla, activar: boolean): Promise<void> {
    switch (opcion) {
      case 'siempre': {
        this.estado.siempre = activar
        if (esNativo()) await activarSiempreNativo(activar)
        break
      }
      case 'carga': {
        this.estado.carga = activar
        if (esNativo()) await activarCargaNativa(activar)
        if (activar) await this.conectarBateria()
        break
      }
      case 'bluetooth': {
        this.estado.bluetooth = activar
        break
      }
      case 'temporizador': {
        this.estado.temporizador = activar
        break
      }
    }
    await this.reaplicar()
  }

  /** Motivo activo según las opciones prendidas (para el lock web/ventana). */
  private motivoActual(): string {
    const e = this.estado
    if (e.siempre) return 'siempre — pantalla encendida (nativo)'
    if (e.temporizador) return `temporizador (${e.minutos} min)`
    if (e.bluetooth && e.bluetoothDisponible === true) return 'bluetooth disponible'
    if (e.carga && e.cargando === true) return 'cargando (enchufado)'
    return ''
  }

  /** Re-aplica TODAS las opciones prendidas (timers + lock de ventana/web). */
  private async reaplicar(): Promise<void> {
    this.limpiarTimers()
    const e = this.estado
    // temporizador: cuenta regresiva
    if (e.temporizador) {
      const minutos = Math.max(1, e.minutos || 60)
      const fin = Date.now() + minutos * 60_000
      e.finTemporizador = fin
      e.minutosRestantes = minutos
      this.timeoutFin = window.setTimeout(() => {
        e.temporizador = false
        e.finTemporizador = null
        e.minutosRestantes = null
        void this.reaplicar()
        this.emitir()
      }, minutos * 60_000)
      this.intervaloCuenta = window.setInterval(() => {
        e.minutosRestantes = Math.max(0, Math.ceil((fin - Date.now()) / 60_000))
        this.emitir()
      }, 1000)
    }
    // bluetooth: re-verificación periódica (web)
    if (e.bluetooth) {
      await this.verificarBluetooth()
      this.intervaloBluetooth = window.setInterval(() => void this.verificarBluetooth(), 30_000)
    }
    // batería: nivel para la KPI + carga en web
    if (e.carga) await this.conectarBateria()
    // lock de ventana/web: mientras alguna opción lo pida
    const motivo = this.motivoActual()
    if (motivo) {
      await this.pedir(motivo)
    } else {
      await this.liberar()
    }
    this.persistir()
    this.emitir()
  }

  /** Cambia la duración del temporizador (y lo reinicia si está activo). */
  async fijarMinutos(minutos: number): Promise<void> {
    const valor = Math.max(1, Math.min(720, Math.round(minutos || 60)))
    this.estado.minutos = valor
    this.persistir()
    if (this.estado.temporizador) await this.reaplicar()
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
    const estaba = this.estado.cargando
    this.estado.cargando = this.bateria.charging
    this.estado.nivelBateria = Math.round(this.bateria.level * 100)
    if (this.estado.carga && estaba !== this.estado.cargando) void this.reaplicar()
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
      siempre: this.estado.siempre,
      carga: this.estado.carga,
      bluetooth: this.estado.bluetooth,
      temporizador: this.estado.temporizador,
      minutos: this.estado.minutos,
      vela: this.estado.vela,
    }
    guardar(CLAVE, estado)
  }

  /** Restaura las opciones guardadas al abrir la app (llamar una vez al arrancar). */
  async restaurar(): Promise<void> {
    const guardado = this.migrar(leer<unknown>(CLAVE, null))
    this.estado.minutos = Math.max(1, guardado.minutos || 60)
    if (guardado.vela) this.fijarVela(true)
    // batería: para la KPI y la opción carga en web
    await this.conectarBateria()
    if (guardado.siempre) {
      this.estado.siempre = true
      if (esNativo()) await activarSiempreNativo(true)
    }
    if (guardado.carga) {
      this.estado.carga = true
      if (esNativo()) await activarCargaNativa(true)
    }
    this.estado.bluetooth = guardado.bluetooth
    this.estado.temporizador = guardado.temporizador
    if (this.algunaOpcion()) await this.reaplicar()
  }

  /** Acepta el formato viejo (< v1.0.9: modo único) y el nuevo (opciones). */
  private migrar(crudo: unknown): EstadoPantalla {
    const base: EstadoPantalla = { ...ESTADO_PANTALLA_POR_DEFECTO }
    if (!crudo || typeof crudo !== 'object') return base
    const c = crudo as Record<string, unknown>
    // formato viejo: { modo: 'siempre' | 'cargando' | ... }
    if (typeof c.modo === 'string' && c.modo !== 'apagado') {
      base.siempre = c.modo === 'siempre'
      base.carga = c.modo === 'cargando'
      base.bluetooth = c.modo === 'bluetooth'
      base.temporizador = c.modo === 'temporizador'
    }
    // formato nuevo: opciones booleanas
    if (typeof c.siempre === 'boolean') base.siempre = c.siempre
    if (typeof c.carga === 'boolean') base.carga = c.carga
    if (typeof c.bluetooth === 'boolean') base.bluetooth = c.bluetooth
    if (typeof c.temporizador === 'boolean') base.temporizador = c.temporizador
    if (typeof c.minutos === 'number') base.minutos = c.minutos
    if (typeof c.vela === 'boolean') base.vela = c.vela
    return base
  }
}

export const gestorPantalla = new GestorPantalla()
