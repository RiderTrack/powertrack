// ═══════════════════════════════════════════════════════════
// 📊 BARRA DE DESCARGA — progreso de la actualización en bytes
// reales (no porcentaje inventado). Compartida por el modal y
// la sección Actualizaciones de Ajustes.
// ═══════════════════════════════════════════════════════════

function mb(bytes: number): string {
  return `${(bytes / 1048576).toFixed(1)} MB`
}

export function BarraDescarga({ bytes, total }: { bytes: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((bytes / total) * 100)) : 0
  return (
    <div className="space-y-2 rounded-xl bg-neutral-50 p-4 dark:bg-neutral-800/60">
      <div className="flex items-center justify-between text-xs font-semibold text-neutral-600 dark:text-neutral-300">
        <span>Descargando actualización…</span>
        <span>{total > 0 ? `${mb(bytes)} / ${mb(total)} · ${pct}%` : mb(bytes)}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700">
        <div className="h-full rounded-full bg-acento transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
