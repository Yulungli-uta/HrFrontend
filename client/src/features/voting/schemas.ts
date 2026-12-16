/**
 * Esquemas Zod de los formularios de Votaciones. Reflejan las reglas de configuración del plan (§3 y §4.1) para
 * marcar el campo exacto antes de enviar; la validación real la hace el backend y sus mensajes se muestran tal cual.
 * Los campos numéricos viajan como texto en el formulario y se convierten con los `to...Save`.
 */
import { z } from "zod";
import type { EventSave, OptionSave, QuestionSave, QuestionType, ScoreMethod, ValueFormat } from "./types";

export const CHOICE_TYPES: readonly QuestionType[] = ["SingleChoice", "MultipleChoice", "YesNo"];
export const isChoiceType = (type: QuestionType): boolean => CHOICE_TYPES.includes(type);

const DATE_TIME_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const INTEGER = /^-?\d+$/;
const DECIMAL = /^-?\d+([.,]\d+)?$/;

const isBlank = (value: string): boolean => value.trim() === "";
const toNumber = (value: string): number => Number(value.trim().replace(",", "."));
const toOptionalNumber = (value: string): number | null => (isBlank(value) ? null : toNumber(value));
const toOptionalText = (value: string): string | null => (isBlank(value) ? null : value.trim());

type Ctx = z.RefinementCtx;
const fail = (ctx: Ctx, path: string, message: string): void =>
  ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });

/** Valida que `value` (texto) sea entero dentro de [min, max]; devuelve el número o null si ya reportó el error. */
function checkInteger(ctx: Ctx, path: string, value: string, label: string, min: number, max: number): number | null {
  if (!INTEGER.test(value.trim())) {
    fail(ctx, path, `${label} debe ser un número entero.`);
    return null;
  }
  const n = toNumber(value);
  if (n < min || n > max) {
    fail(ctx, path, `${label} debe estar entre ${min} y ${max}.`);
    return null;
  }
  return n;
}

// ---------------------------------------------------------------- Evento

export const DURATION_MIN_SECONDS = 30;
export const DURATION_MAX_SECONDS = 86400;

/** Separa una duración en segundos en minutos y segundos para el formulario. */
export const splitDuration = (totalSeconds: number): { minutes: number; seconds: number } => ({
  minutes: Math.floor(totalSeconds / 60),
  seconds: totalSeconds % 60,
});

export const eventFormSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre es obligatorio.").max(200, "El nombre admite hasta 200 caracteres."),
    description: z.string().max(1000, "La descripción admite hasta 1000 caracteres."),
    location: z.string().max(200, "El lugar admite hasta 200 caracteres."),
    startsAt: z.string().refine((v) => DATE_TIME_LOCAL.test(v), "La fecha y hora de inicio es obligatoria."),
    endsAt: z.string().refine((v) => DATE_TIME_LOCAL.test(v), "La fecha y hora de cierre es obligatoria."),
    durationMinutes: z.string(),
    durationSeconds: z.string(),
    enforceIpLimit: z.boolean(),
    requiresConsent: z.boolean(),
    consentText: z.string().max(2000, "El texto de consentimiento admite hasta 2000 caracteres."),
    consentVersion: z.string().max(20, "La versión admite hasta 20 caracteres."),
    dataRetentionDays: z.string(),
  })
  .superRefine((v, ctx) => {
    if (DATE_TIME_LOCAL.test(v.startsAt) && DATE_TIME_LOCAL.test(v.endsAt) && v.endsAt <= v.startsAt) {
      fail(ctx, "endsAt", "El cierre debe ser posterior al inicio.");
    }
    const minutes = checkInteger(ctx, "durationMinutes", v.durationMinutes, "Los minutos", 0, DURATION_MAX_SECONDS / 60);
    const seconds = checkInteger(ctx, "durationSeconds", v.durationSeconds, "Los segundos", 0, 59);
    if (minutes !== null && seconds !== null) {
      const total = minutes * 60 + seconds;
      if (total < DURATION_MIN_SECONDS || total > DURATION_MAX_SECONDS) {
        fail(ctx, "durationMinutes", "La duración debe estar entre 30 segundos y 24 horas (1440 min).");
      }
    }
    if (!isBlank(v.dataRetentionDays)) {
      checkInteger(ctx, "dataRetentionDays", v.dataRetentionDays, "La retención", 1, 3650);
    }
    const hasText = !isBlank(v.consentText);
    const hasVersion = !isBlank(v.consentVersion);
    if (hasText && !hasVersion) fail(ctx, "consentVersion", "Indique la versión del consentimiento.");
    if (hasVersion && !hasText) fail(ctx, "consentText", "Indique el texto del consentimiento.");
  });

export type EventFormValues = z.infer<typeof eventFormSchema>;

export const emptyEventForm = (): EventFormValues => ({
  name: "",
  description: "",
  location: "",
  startsAt: "",
  endsAt: "",
  durationMinutes: "5",
  durationSeconds: "0",
  enforceIpLimit: true,
  requiresConsent: false,
  consentText: "",
  consentVersion: "",
  dataRetentionDays: "",
});

/** Convierte el formulario (ya validado) al cuerpo del contrato. El modo de votante es siempre Anónimo; la MAC no está disponible. */
export function toEventSave(v: EventFormValues): EventSave {
  return {
    name: v.name.trim(),
    description: toOptionalText(v.description),
    location: toOptionalText(v.location),
    startsAt: v.startsAt,
    endsAt: v.endsAt,
    voterMode: "Anonymous",
    durationSeconds: toNumber(v.durationMinutes) * 60 + toNumber(v.durationSeconds),
    enforceIpLimit: v.enforceIpLimit,
    enforceMacLimit: false,
    requiresConsent: v.requiresConsent,
    consentText: toOptionalText(v.consentText),
    consentVersion: toOptionalText(v.consentVersion),
    dataRetentionDays: toOptionalNumber(v.dataRetentionDays),
  };
}

// -------------------------------------------------------------- Pregunta

const QUESTION_TYPES = ["SingleChoice", "MultipleChoice", "YesNo", "Text", "Integer", "Decimal"] as const;

export const questionFormSchema = z
  .object({
    text: z.string().trim().min(1, "El enunciado es obligatorio.").max(500, "El enunciado admite hasta 500 caracteres."),
    helpText: z.string().max(500, "La ayuda admite hasta 500 caracteres."),
    questionType: z.enum(QUESTION_TYPES),
    isRequired: z.boolean(),
    isUnique: z.boolean(),
    isParticipantData: z.boolean(),
    valueFormat: z.enum(["", "Email", "Cedula", "Phone"]),
    minSelections: z.string(),
    maxSelections: z.string(),
    maxLength: z.string(),
    minValue: z.string(),
    maxValue: z.string(),
    decimalPlaces: z.string(),
    weightPercent: z.string(),
    scoreMethod: z.enum(["", "Proportional", "RelativeToMax"]),
  })
  .superRefine((v, ctx) => {
    const type = v.questionType;

    if (type === "MultipleChoice") {
      const min = checkInteger(ctx, "minSelections", v.minSelections, "El mínimo de selecciones", 1, 255);
      const max = checkInteger(ctx, "maxSelections", v.maxSelections, "El máximo de selecciones", 2, 255);
      if (min !== null && max !== null && min > max) fail(ctx, "minSelections", "El mínimo no puede superar al máximo.");
    }

    if (type === "Text") {
      checkInteger(ctx, "maxLength", v.maxLength, "La longitud máxima", 1, 2000);
    }

    if (type === "Integer" || type === "Decimal") {
      const isInteger = type === "Integer";
      const pattern = isInteger ? INTEGER : DECIMAL;
      const kind = isInteger ? "un número entero" : "un número";
      let min: number | null = null;
      let max: number | null = null;
      if (!isBlank(v.minValue)) {
        if (pattern.test(v.minValue.trim())) min = toNumber(v.minValue);
        else fail(ctx, "minValue", `El mínimo debe ser ${kind}.`);
      }
      if (!isBlank(v.maxValue)) {
        if (pattern.test(v.maxValue.trim())) max = toNumber(v.maxValue);
        else fail(ctx, "maxValue", `El máximo debe ser ${kind}.`);
      }
      if (min !== null && max !== null && min > max) fail(ctx, "minValue", "El mínimo no puede superar al máximo.");
    }

    if (type === "Decimal") {
      checkInteger(ctx, "decimalPlaces", v.decimalPlaces, "Los decimales", 1, 4);
    }

    if (isChoiceType(type)) {
      const hasWeight = !isBlank(v.weightPercent);
      const hasMethod = v.scoreMethod !== "";
      if (hasWeight && !hasMethod) fail(ctx, "scoreMethod", "Elija el método de puntaje: el peso y el método van juntos.");
      if (hasMethod && !hasWeight) fail(ctx, "weightPercent", "Indique el peso: el peso y el método van juntos.");
      if (hasWeight) {
        if (!DECIMAL.test(v.weightPercent.trim())) fail(ctx, "weightPercent", "El peso debe ser un número.");
        else {
          const w = toNumber(v.weightPercent);
          if (w < 0 || w > 100) fail(ctx, "weightPercent", "El peso debe estar entre 0 y 100.");
        }
      }
    }
  });

export type QuestionFormValues = z.infer<typeof questionFormSchema>;

export const emptyQuestionForm = (): QuestionFormValues => ({
  text: "",
  helpText: "",
  questionType: "SingleChoice",
  isRequired: true,
  isUnique: false,
  isParticipantData: false,
  valueFormat: "",
  minSelections: "1",
  maxSelections: "2",
  maxLength: "200",
  minValue: "",
  maxValue: "",
  decimalPlaces: "2",
  weightPercent: "",
  scoreMethod: "",
});

/** Convierte el formulario validado al cuerpo del contrato: los campos que no aplican al tipo viajan como null. */
export function toQuestionSave(v: QuestionFormValues): QuestionSave {
  const type = v.questionType;
  const multiple = type === "MultipleChoice";
  const numeric = type === "Integer" || type === "Decimal";
  const choice = isChoiceType(type);
  return {
    text: v.text.trim(),
    helpText: toOptionalText(v.helpText),
    questionType: type,
    isRequired: v.isRequired,
    isUnique: v.isUnique,
    isPersonalData: false,
    isParticipantData: v.isParticipantData && (type === "Text" || type === "Integer" || type === "Decimal"),
    valueFormat: type === "Text" && v.valueFormat !== "" ? v.valueFormat : null,
    minSelections: multiple ? toNumber(v.minSelections) : 1,
    maxSelections: multiple ? toNumber(v.maxSelections) : 1,
    maxLength: type === "Text" ? toNumber(v.maxLength) : null,
    minValue: numeric ? toOptionalNumber(v.minValue) : null,
    maxValue: numeric ? toOptionalNumber(v.maxValue) : null,
    decimalPlaces: type === "Decimal" ? toNumber(v.decimalPlaces) : null,
    weightPercent: choice && !isBlank(v.weightPercent) ? toNumber(v.weightPercent) : null,
    scoreMethod: choice && v.scoreMethod !== "" ? v.scoreMethod : null,
  };
}

// --------------------------------------------------------------- Opción

export const optionFormSchema = z
  .object({
    number: z.string(),
    name: z.string().trim().min(1, "El nombre es obligatorio.").max(200, "El nombre admite hasta 200 caracteres."),
    subtitle: z.string().max(200, "El subtítulo admite hasta 200 caracteres."),
    performanceSeconds: z.string(),
    displayOrder: z.string(),
    isActive: z.boolean(),
  })
  .superRefine((v, ctx) => {
    checkInteger(ctx, "number", v.number, "El número", 1, 9999);
    checkInteger(ctx, "displayOrder", v.displayOrder, "El orden", 0, 9999);
    if (!isBlank(v.performanceSeconds)) {
      checkInteger(ctx, "performanceSeconds", v.performanceSeconds, "El tiempo de presentación", 10, 7200);
    }
  });

export type OptionFormValues = z.infer<typeof optionFormSchema>;

export const emptyOptionForm = (nextNumber: number, nextOrder: number): OptionFormValues => ({
  number: String(nextNumber),
  name: "",
  subtitle: "",
  performanceSeconds: "",
  displayOrder: String(nextOrder),
  isActive: true,
});

export function toOptionSave(v: OptionFormValues): OptionSave {
  return {
    number: toNumber(v.number),
    name: v.name.trim(),
    subtitle: toOptionalText(v.subtitle),
    performanceSeconds: toOptionalNumber(v.performanceSeconds),
    displayOrder: toNumber(v.displayOrder),
    isActive: v.isActive,
  };
}
