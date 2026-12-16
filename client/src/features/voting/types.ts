/**
 * Tipos del contrato API de Votaciones (`api/v1/voting`, JSON camelCase).
 * Fuente: UtaVotaciones/docs/IMPLEMENTATION_PLAN.md §4.
 */

export type EventStatus = "Draft" | "Ready" | "Finished" | "Archived";
export type VoterMode = "Anonymous" | "Roster" | "Institutional";
export type QuestionType = "SingleChoice" | "MultipleChoice" | "YesNo" | "Text" | "Integer" | "Decimal";
export type ValueFormat = "Email" | "Cedula" | "Phone";
export type ScoreMethod = "Proportional" | "RelativeToMax";
export type ResultsScope = "real" | "test";
export type ExportFormat = "pdf" | "xlsx";

export interface EventListItem {
  eventId: number;
  name: string;
  /** Inicio del evento, hora de Ecuador sin zona (yyyy-MM-ddTHH:mm:ss). */
  startsAt: string;
  /** Cierre del evento, hora de Ecuador sin zona (yyyy-MM-ddTHH:mm:ss). */
  endsAt: string;
  location: string | null;
  status: EventStatus;
  voterMode: VoterMode;
  publicCode: string;
  questionCount: number;
  hasRealSubmissions: boolean;
  hasTestData: boolean;
}

export interface EventSave {
  name: string;
  description?: string | null;
  location?: string | null;
  /** yyyy-MM-ddTHH:mm */
  startsAt: string;
  /** yyyy-MM-ddTHH:mm, posterior a `startsAt`. */
  endsAt: string;
  voterMode: "Anonymous";
  durationSeconds: number;
  enforceIpLimit: boolean;
  enforceMacLimit: boolean;
  consentText?: string | null;
  consentVersion?: string | null;
  /** El votante debe aceptar el consentimiento (texto y/o PDF) antes de ver el formulario. */
  requiresConsent: boolean;
  dataRetentionDays?: number | null;
}

/** Metadatos del PDF de consentimiento del evento (sin el contenido). */
export interface ConsentDocument {
  fileName: string;
  sizeBytes: number;
  /** Hora de Ecuador sin zona. */
  uploadedAt: string;
}

export interface VotingOption {
  optionId: number;
  number: number;
  name: string;
  subtitle: string | null;
  performanceSeconds: number | null;
  displayOrder: number;
  isActive: boolean;
  hasAnswers: boolean;
}

export interface OptionSave {
  number: number;
  name: string;
  subtitle?: string | null;
  performanceSeconds?: number | null;
  displayOrder: number;
  isActive: boolean;
}

export interface VotingQuestion {
  questionId: number;
  displayOrder: number;
  text: string;
  helpText: string | null;
  questionType: QuestionType;
  isRequired: boolean;
  isUnique: boolean;
  /** Sin uso desde v1.3 (el consentimiento es por evento): el servidor siempre devuelve false. */
  isPersonalData: boolean;
  /** La respuesta es un dato del participante (solo Texto, Entero y Decimal). */
  isParticipantData: boolean;
  valueFormat: ValueFormat | null;
  minSelections: number;
  maxSelections: number;
  maxLength: number | null;
  minValue: number | null;
  maxValue: number | null;
  decimalPlaces: number | null;
  weightPercent: number | null;
  scoreMethod: ScoreMethod | null;
  hasAnswers: boolean;
  options: VotingOption[];
}

export type QuestionSave = Omit<VotingQuestion, "questionId" | "displayOrder" | "hasAnswers" | "options">;

export interface EventDetail extends EventListItem {
  description: string | null;
  durationSeconds: number;
  isSecretBallot: boolean;
  enforceDeviceLimit: boolean;
  enforceIpLimit: boolean;
  enforceMacLimit: boolean;
  consentText: string | null;
  consentVersion: string | null;
  requiresConsent: boolean;
  consentDocument: ConsentDocument | null;
  dataRetentionDays: number | null;
  publicUrl: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string | null;
  updatedBy: string | null;
  questions: VotingQuestion[];
  /** Hay envíos reales: la configuración queda restringida. */
  isLocked: boolean;
}

export interface EventsPage {
  items: EventListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TestDataDeleted {
  deletedSubmissions: number;
  deletedWindows: number;
  deletedRejected: number;
}

export interface EventSummary {
  eventId: number;
  name: string;
  status?: EventStatus;
}

/** Fila de la lista de control: evento y estado de su ventana (sin conteos de votos). */
export interface ControlEventListItem {
  eventId: number;
  name: string;
  location: string | null;
  status: EventStatus;
  startsAt: string;
  endsAt: string;
  durationSeconds: number;
  hasOpenWindow: boolean;
  openWindowIsTest: boolean | null;
  closesAt: string | null;
}

export interface VotingWindow {
  windowId: number;
  isTest: boolean;
  openedAt: string;
  closesAt: string;
  closedAt: string | null;
  closeReason: "Timeout" | "Manual" | null;
  openedBy: string;
  closedBy: string | null;
  /** 0 si la ventana está cerrada. */
  secondsRemaining: number;
}

export interface ControlState {
  eventId: number;
  name: string;
  status: EventStatus;
  publicCode: string;
  durationSeconds: number;
  serverNow: string;
  startsAt: string;
  endsAt: string;
  /** false si no se puede abrir la votación; el motivo viene en `openBlockedReason`. */
  canOpen: boolean;
  openBlockedReason: string | null;
  currentWindow: VotingWindow | null;
  windows: VotingWindow[];
}

export interface DisplayState {
  eventId: number;
  name: string;
  location: string | null;
  startsAt: string;
  endsAt: string;
  durationSeconds: number;
  publicUrl: string | null;
  qrSvg: string | null;
  currentWindow: VotingWindow | null;
  serverNow: string;
}

export interface ResultOption {
  optionId: number;
  number: number;
  name: string;
  subtitle: string | null;
  votes: number;
  percent: number;
  score: number | null;
}

export interface ResultQuestion {
  questionId: number;
  text: string;
  questionType: QuestionType;
  answeredCount: number;
  options?: ResultOption[] | null;
  numeric?: { count: number; min: number; max: number; avg: number } | null;
  textCount?: number | null;
  weightPercent: number | null;
  scoreMethod: ScoreMethod | null;
}

export interface Results {
  eventId: number;
  name: string;
  scope: ResultsScope;
  generatedAt: string;
  totalSubmissions: number;
  rejectedByReason: { reason: string; count: number }[];
  windows: VotingWindow[];
  questions: ResultQuestion[];
  /** El evento tiene preguntas de dato del participante: se puede abrir la lista de Participantes. */
  hasParticipantData: boolean;
}

export interface ParticipantColumn {
  questionId: number;
  text: string;
}

/** Una fila por envío: solo datos del participante, por id de pregunta (nunca votos ni hora). */
export interface ParticipantRow {
  values: Record<string, string>;
}

export interface ParticipantsPage {
  columns: ParticipantColumn[];
  items: ParticipantRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface EventQr {
  eventId: number;
  name: string;
  startsAt: string;
  endsAt: string;
  publicCode: string;
  publicUrl: string | null;
  qrSvg: string | null;
}
