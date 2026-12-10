// src/lib/money.ts
/** Monto con 2 decimales en formato Ecuador (1.212,00); null si no hay valor. */
export const formatMoney = (v?: number | null): string | null =>
  v == null ? null : v.toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
