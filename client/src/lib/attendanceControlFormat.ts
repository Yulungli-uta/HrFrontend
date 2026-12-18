// lib/attendanceControlFormat.ts
// Helpers de presentación y conversión para reglas de asistencia, cierre mensual y excepciones de horario.

import { formatDate, formatDateTime, toDateOnlyString } from "@/lib/clock";
import { parseApiError } from "@/lib/error-handling";
import type { StatusTone } from "@/components/ui/status-badge";
import type { AttendanceRule, AttendanceRuleOrigin } from "@/types/attendanceControl";

/** Días de la semana en el orden del backend (lunes a domingo). */
export const WEEKDAY_OPTIONS = [
  { short: "L", label: "Lunes" },
  { short: "M", label: "Martes" },
  { short: "X", label: "Miércoles" },
  { short: "J", label: "Jueves" },
  { short: "V", label: "Viernes" },
  { short: "S", label: "Sábado" },
  { short: "D", label: "Domingo" },
] as const;

/** Lunes a viernes. */
export const DEFAULT_WEEKDAYS = "1111100";

export const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
] as const;

/** Fecha dd/MM/yyyy a partir de un valor del servidor; "—" si viene vacío. */
export function dmy(value: string | null | undefined): string {
  if (!value) return "—";
  return formatDate(value, "es-EC", { day: "2-digit", month: "2-digit", year: "numeric" }) || "—";
}

/** Fecha y hora dd/MM/yyyy HH:mm (hora de Ecuador); "—" si viene vacío. */
export function dmyHm(value: string | null | undefined): string {
  if (!value) return "—";
  return formatDateTime(value, "es-EC", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) || "—";
}

/** "08:00:00" -> "08:00". */
export function hhmm(value: string | null | undefined): string {
  return value ? value.slice(0, 5) : "";
}

/** "08:00" -> "08:00:00" (formato TimeSpan del backend); vacío -> null. */
export function toTimeSpan(value: string): string | null {
  if (!value) return null;
  return value.length === 5 ? `${value}:00` : value;
}

/** Valor de fecha del servidor como "yyyy-MM-dd" para campos de fecha. */
export const toDateInput = toDateOnlyString;

/** "1111100" -> "L M X J V". */
export function weekdaysLabel(weekdays: string | null | undefined): string {
  const mask = (weekdays ?? "").padEnd(7, "0");
  if (mask === "1111111") return "Todos los días";
  const days = WEEKDAY_OPTIONS.filter((_, i) => mask[i] === "1").map((d) => d.short);
  return days.length > 0 ? days.join(" ") : "Ninguno";
}

/** "1111100" -> "de lunes a viernes"; "1010100" -> "lunes, miércoles y viernes". */
export function weekdaysText(weekdays: string | null | undefined): string {
  const mask = (weekdays ?? "").padEnd(7, "0");
  if (mask === "1111111") return "todos los días";
  const idx = WEEKDAY_OPTIONS.map((_, i) => i).filter((i) => mask[i] === "1");
  if (idx.length === 0) return "ningún día";
  const names = idx.map((i) => WEEKDAY_OPTIONS[i].label.toLowerCase());
  if (names.length === 1) return `los ${names[0]}`;
  const consecutive = idx.every((v, k) => k === 0 || v === idx[k - 1] + 1);
  if (consecutive && names.length >= 3) return `de ${names[0]} a ${names[names.length - 1]}`;
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}

/** Frase con lo que cubre una regla: "De 15:00 a 17:00, de lunes a viernes, del 14/04/2026 al 13/07/2027." */
export function ruleSummaryText(rule: {
  coverageType?: string | null;
  timeFrom?: string | null;
  timeTo?: string | null;
  weekdays?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}): string {
  const what = rule.coverageType === "TIME_RANGE"
    ? `De ${hhmm(rule.timeFrom)} a ${hhmm(rule.timeTo)}`
    : "La jornada completa";
  const days = weekdaysText(rule.weekdays);
  const period = rule.endDate
    ? `del ${dmy(rule.startDate)} al ${dmy(rule.endDate)}`
    : `desde el ${dmy(rule.startDate)}, sin fecha fin`;
  return `${what}, ${days}, ${period}.`;
}

/** Qué significa cada estado de la regla para la asistencia. */
export function ruleStatusMeaning(status: string | null | undefined): string {
  switch ((status ?? "").toUpperCase()) {
    case "BORRADOR": return "Registrada, todavía no justifica nada en la asistencia.";
    case "EXPEDIDA": return "Vigente: esas horas no cuentan como atraso, salida temprana ni falta.";
    case "VENCIDA": return "Llegó a su fecha fin; sigue justificando los días que estuvo vigente.";
    case "CADUCADA": return "Terminó antes de su fecha fin; justifica solo hasta la fecha de término.";
    case "ANULADA": return "Sin efecto: no justifica ningún día.";
    default: return "";
  }
}

/** Cobertura de una regla: día completo o franja con sus días. */
export function coverageLabel(rule: Pick<AttendanceRule, "coverageType" | "timeFrom" | "timeTo" | "weekdays">): string {
  const days = weekdaysLabel(rule.weekdays);
  if (rule.coverageType === "TIME_RANGE") return `${hhmm(rule.timeFrom)}–${hhmm(rule.timeTo)} · ${days}`;
  return `Día completo · ${days}`;
}

/** Vigencia de una regla: desde–hasta o "Permanente". */
export function validityLabel(rule: Pick<AttendanceRule, "startDate" | "endDate">): string {
  return rule.endDate ? `${dmy(rule.startDate)} – ${dmy(rule.endDate)}` : `Desde ${dmy(rule.startDate)} · Permanente`;
}

const ORIGIN_LABELS: Record<AttendanceRuleOrigin, string> = {
  ACTION: "Acción",
  MANUAL: "Manual",
  MIGRATION: "Migración",
};

export function originLabel(rule: Pick<AttendanceRule, "origin" | "actionNumber">): string {
  const base = ORIGIN_LABELS[rule.origin] ?? rule.origin;
  return rule.origin === "ACTION" && rule.actionNumber ? `${base} ${rule.actionNumber}` : base;
}

export function ruleStatusTone(status: string | null | undefined): StatusTone {
  switch ((status ?? "").toUpperCase()) {
    case "BORRADOR": return "neutral";
    case "EXPEDIDA": return "success";
    case "VENCIDA": return "warning";
    case "CADUCADA": return "info";
    case "ANULADA": return "danger";
    default: return "neutral";
  }
}

export function ruleStatusLabel(status: string | null | undefined): string {
  const value = (status ?? "").trim();
  if (!value) return "—";
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

/** Mensaje legible de cualquier error de una consulta o mutación (conserva el texto del servidor). */
export function errorText(error: unknown): string {
  if (error instanceof Error && error.message.trim() !== "") return error.message;
  return parseApiError(error).message;
}
