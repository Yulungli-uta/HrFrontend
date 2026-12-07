// Validación común de rangos "Desde / Hasta" de los formularios (módulo de guardias).
// Las fechas son "YYYY-MM-DD" (o "YYYY-MM-DDTHH:mm" para fecha y hora) y se comparan como
// texto, que mantiene el orden cronológico sin convertir a Date (evita desfases de zona).

/**
 * Devuelve el mensaje de error si "Hasta" es anterior a "Desde" (o igual, cuando `strict`),
 * o null si el rango es válido o falta alguna de las dos fechas.
 */
export function dateRangeError(
  from: string | null | undefined,
  to: string | null | undefined,
  options: { strict?: boolean; fromLabel?: string; toLabel?: string } = {},
): string | null {
  if (!from || !to) return null;
  const { strict = false, fromLabel = 'Desde', toLabel = 'Hasta' } = options;
  if (strict ? to <= from : to < from) {
    return strict
      ? `"${toLabel}" debe ser posterior a "${fromLabel}".`
      : `"${toLabel}" no puede ser anterior a "${fromLabel}".`;
  }
  return null;
}
