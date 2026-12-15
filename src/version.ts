// ═══════════════════════════════════════════════════════════
// 🔢 VERSIÓN — única fuente de verdad para la app.
//
// El CI la REESCRIBE justo antes de compilar (vite build) con
// los valores reales: versión del package.json + número de
// build de GitHub Actions (run_number). Los defaults de abajo
// solo aplican en `npm run dev` / builds locales.
//
// El actualizador compara APP_BUILD contra el último release
// ("build-N") de GitHub para avisar "hay actualización".
// ═══════════════════════════════════════════════════════════

export const APP_VERSION = '1.0.7'
export const APP_BUILD = 0
