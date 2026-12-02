// src/components/admin/scheduledJobsShared.ts
// Constantes y utilidades compartidas por los diálogos de tareas programadas.
import type { StatusTone } from "@/components/ui/status-badge";

export const JOBS_QUERY_KEY = ["/api/v1/rh/scheduled-jobs"];
export const PAGE_SIZE = 10;

export const RUN_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  Success: { label: "Correcta", tone: "success" },
  Failed: { label: "Con error", tone: "danger" },
  Started: { label: "En curso", tone: "info" },
};

export const FIELD_LABELS: Record<string, string> = {
  CronExpression: "Horario (cron)",
  IsEnabled: "Activa",
  Observations: "Observaciones",
  NotifyOnFailure: "Aviso por correo",
  NotifyAfterFailures: "Fallos seguidos para avisar",
  NotificationEmails: "Correos de aviso",
  Alta: "Alta de la tarea",
};

export const fmtMs = (ms?: number | null) => (ms == null ? "—" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
export const fmtValue = (field: string, v?: string | null) =>
  v == null || v === "" ? "—" : field === "IsEnabled" || field === "NotifyOnFailure" ? (v === "1" ? "Sí" : "No") : v;
