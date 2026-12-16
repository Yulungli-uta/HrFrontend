/** Textos en español de los valores del contrato y el tono visual de cada estado. */
import type { StatusTone } from "@/components/ui/status-badge";
import { formatDateTime } from "@/lib/clock";
import type { EventStatus, QuestionType, ScoreMethod, ValueFormat, VoterMode } from "./types";

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  Draft: "Borrador",
  Ready: "Listo",
  Finished: "Finalizado",
  Archived: "Archivado",
};

export const EVENT_STATUS_TONE: Record<EventStatus, StatusTone> = {
  Draft: "neutral",
  Ready: "success",
  Finished: "info",
  Archived: "neutral",
};

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  SingleChoice: "Opción única",
  MultipleChoice: "Selección múltiple",
  YesNo: "Sí / No",
  Text: "Texto",
  Integer: "Número entero",
  Decimal: "Número decimal",
};

/** Texto largo del selector de tipo: deja clara la diferencia entre cada tipo. */
export const QUESTION_TYPE_OPTION_LABEL: Record<QuestionType, string> = {
  SingleChoice: "Opción única — el votante elige solo una",
  MultipleChoice: "Selección múltiple — el votante puede elegir varias",
  YesNo: "Sí / No — dos opciones fijas",
  Text: "Texto — respuesta escrita",
  Integer: "Número entero",
  Decimal: "Número decimal",
};

export const VALUE_FORMAT_LABEL: Record<ValueFormat, string> = {
  Email: "Correo electrónico",
  Cedula: "Cédula",
  Phone: "Teléfono",
};

export const SCORE_METHOD_LABEL: Record<ScoreMethod, string> = {
  Proportional: "Proporcional al total de votos",
  RelativeToMax: "Relativo a la opción más votada",
};

export const VOTER_MODE_LABEL: Record<VoterMode, string> = {
  Anonymous: "Anónimo",
  Roster: "Padrón",
  Institutional: "Institucional",
};

export const REJECT_REASON_LABEL: Record<string, string> = {
  MissingRequired: "Falta una respuesta obligatoria",
  SelectionCount: "Cantidad de selecciones incorrecta",
  InvalidOption: "Opción no válida",
  InvalidValue: "Valor no válido o repetido",
  InvalidRequest: "Petición no válida",
  DuplicateDevice: "Dispositivo que ya votó",
  DuplicateIp: "Dirección IP que ya votó",
  DuplicateMac: "MAC que ya votó",
  DuplicateVoter: "Votante repetido",
  NotInRoster: "No consta en el padrón",
  NotRegistered: "No registrado",
  WindowClosed: "Votación cerrada",
  RateLimited: "Demasiados intentos",
};

export const rejectReasonLabel = (reason: string): string => REJECT_REASON_LABEL[reason] ?? reason;

export const CLOSE_REASON_LABEL: Record<string, string> = {
  Timeout: "Tiempo cumplido",
  Manual: "Cierre manual",
};

/** Texto de apoyo de cada transición de estado (botón → siguiente estado). */
export interface StatusTransition {
  to: EventStatus;
  label: string;
  confirm: string;
}

export const STATUS_TRANSITIONS: Record<EventStatus, StatusTransition[]> = {
  Draft: [{ to: "Ready", label: "Pasar a Listo", confirm: "El evento quedará listo para abrir votaciones y dejará de poder editarse." }],
  Ready: [
    { to: "Draft", label: "Volver a borrador", confirm: "Solo es posible sin ventana abierta y sin envíos reales." },
    { to: "Finished", label: "Finalizar", confirm: "El evento se da por terminado. Solo es posible sin ventana abierta." },
  ],
  Finished: [{ to: "Archived", label: "Archivar", confirm: "El evento se archiva y deja de aparecer en Control y Proyector." }],
  Archived: [],
};

const SHORT_DATE_TIME: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
};

/** Fecha y hora de un evento (hora de Ecuador), "dd/MM/yyyy HH:mm". "—" si no hay valor. */
export const formatEventDateTime = (value: string | null | undefined): string =>
  formatDateTime(value, "es-EC", SHORT_DATE_TIME) || "—";

/** Rango del evento, "dd/MM/yyyy HH:mm – dd/MM/yyyy HH:mm". */
export const formatEventRange = (startsAt: string, endsAt: string): string =>
  `${formatEventDateTime(startsAt)} – ${formatEventDateTime(endsAt)}`;

/** Duración de cada votación, p. ej. "5 min 00 s" o "45 s". */
export function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes} min ${String(seconds).padStart(2, "0")} s` : `${seconds} s`;
}
