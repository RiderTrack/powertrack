// ═══════════════════════════════════════════════════════════
// ⚡ IDENTIDAD DE LA APP — única fuente de verdad.
//
// prefijoClaves: TODAS las claves de localStorage llevan este
// prefijo (`powertrack_ajustes`, `powertrack_lecturas`…). Así el
// respaldo, la sync en la nube y la migración entre versiones
// quedan aisladas por app (patrón de la familia Track).
// ═══════════════════════════════════════════════════════════

export interface IdentidadApp {
  nombre: string
  id: string
  version: string
  prefijoClaves: string
  acento: string
  descripcion: string
}

export const APP: IdentidadApp = {
  nombre: 'PowerTrack',
  id: 'com.ridertrack.powertrack',
  version: '1.0.0',
  prefijoClaves: 'powertrack',
  acento: '#f59e0b',
  descripcion: 'Control de luz (medidor + tarifas Lima BT5B) y pantalla siempre encendida para el celular servidor.',
}
