import type { StatusTone } from "@/components/ui/status-badge";

// Estados de PLAN_STATUS y EMPLOYEE_PLAN_STATUS por nombre: el TypeID es IDENTITY y varía entre ambientes.
const TONE_BY_NAME: Record<string, StatusTone> = {
  Planificado: "info",
  Borrador: "neutral",
  Pendiente: "warning",
  Aprobado: "success",
  Rechazado: "danger",
  "En Progreso": "primary",
  "En Proceso": "primary",
  Completado: "success",
  Ejecutado: "success",
  Asignado: "info",
  Cancelado: "danger",
  Ausente: "warning",
};

/** Tono de StatusBadge para el nombre de estado de un plan o de un empleado dentro del plan. */
export function planStatusTone(name?: string | null): StatusTone {
  return (name && TONE_BY_NAME[name]) || "neutral";
}
