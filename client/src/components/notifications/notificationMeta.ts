import type { NotificationCategory, NotificationEventType } from "@/lib/api";
import type { StatusTone } from "@/components/ui/status-badge";

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  PERMISSION: "Permisos",
  VACATION: "Vacaciones",
  JUSTIFICATION: "Justificaciones",
  OVERTIME_PLAN: "Horas extra",
  RECOVERY_PLAN: "Recuperación",
  CERTIFICATE: "Certificados",
  RESIGNATION: "Renuncia/Jubilación",
};

export const NOTIFICATION_EVENT_LABELS: Record<NotificationEventType, string> = {
  FOR_APPROVAL: "Por aprobar",
  APPROVED: "Aprobado",
  REJECTED: "Rechazado",
  STATUS_CHANGED: "Cambio de estado",
  PLANNED: "Planificado",
  CANCELLED: "Cancelado",
};

export const NOTIFICATION_EVENT_TONES: Record<NotificationEventType, StatusTone> = {
  FOR_APPROVAL: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  STATUS_CHANGED: "info",
  PLANNED: "primary",
  CANCELLED: "danger",
};

export const NOTIFICATION_CATEGORY_OPTIONS = (Object.keys(NOTIFICATION_CATEGORY_LABELS) as NotificationCategory[]).map(
  (value) => ({ value, label: NOTIFICATION_CATEGORY_LABELS[value] })
);
