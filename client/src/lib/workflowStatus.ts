// src/lib/workflowStatus.ts
// Estados del trámite de contratos y acciones de personal: etiqueta legible, tono de StatusBadge
// y en qué estados el documento firmado ya existe (para mostrarlo primero en el detalle).
import type { StatusTone } from '@/components/shared/StatusBadge';

const TONES: Record<string, StatusTone> = {
  BORRADOR: 'muted',
  GENERADO: 'primary',
  PENDIENTE_FIRMAS: 'warning',
  FIRMADO_CARGADO: 'primary',
  VIGENTE: 'success',
  FINALIZADO: 'primary',
  RENUNCIA: 'warning',
  VENCIDO: 'muted',
  ANULADO: 'destructive',
};

/** "PENDIENTE_FIRMAS" → "Pendiente de firmas". */
export function workflowStatusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  if (status.toUpperCase() === 'PENDIENTE_FIRMAS') return 'Pendiente de firmas';
  const text = status.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function workflowStatusTone(status: string | null | undefined): StatusTone {
  return TONES[(status ?? '').toUpperCase()] ?? 'muted';
}

/** Estados en los que el trámite ya tiene documento firmado cargado (se usa mientras cargan sus versiones). */
export const SIGNED_STAGE_STATUSES = ['FIRMADO_CARGADO', 'VIGENTE', 'FINALIZADO', 'RENUNCIA', 'VENCIDO'];
