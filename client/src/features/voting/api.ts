/**
 * Servicio HTTP de Votaciones (`/api/v1/voting`). Cada función devuelve el dato o lanza un Error con el
 * mensaje exacto del servidor (apto para useQuery/useMutation). Los permisos los aplica el backend.
 */
import { apiFetch } from "@/lib/api/core/fetch";
import { unwrapServerMessage } from "@/lib/api/utils/error-handling";
import type {
  ConsentDocument,
  ControlEventListItem,
  ControlState,
  DisplayState,
  EventDetail,
  EventListItem,
  EventQr,
  EventSave,
  EventStatus,
  EventSummary,
  ExportFormat,
  OptionSave,
  QuestionSave,
  Results,
  ParticipantsPage,
  ResultsScope,
  TestDataDeleted,
  VotingOption,
  VotingQuestion,
} from "./types";

const BASE = "/api/v1/voting";

const jsonBody = (value: unknown): RequestInit => ({ body: JSON.stringify(value) });

async function get<T>(path: string): Promise<T> {
  return unwrapServerMessage(await apiFetch<T>(`${BASE}${path}`));
}

async function send<T>(method: "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, ...(body === undefined ? {} : jsonBody(body)) };
  return unwrapServerMessage(await apiFetch<T>(`${BASE}${path}`, init));
}

/** Página de eventos con la forma del contrato del módulo (`total`), convertida a la forma común de las listas. */
export interface EventsPagedResult {
  items: EventListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export interface EventsQuery {
  search?: string;
  status?: EventStatus | "";
  page: number;
  pageSize: number;
}

export interface ControlEventsQuery {
  search?: string;
  status?: EventStatus | "";
  /** Día inicial `yyyy-MM-dd`. */
  from?: string;
  /** Día final `yyyy-MM-dd`. */
  to?: string;
  page: number;
  pageSize: number;
}

export interface ControlEventsPagedResult {
  items: ControlEventListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export const VotingAPI = {
  // ---- Eventos (VOTING.MANAGE) ----
  listEvents: async (query: EventsQuery): Promise<EventsPagedResult> => {
    const qs = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize) });
    if (query.search?.trim()) qs.set("search", query.search.trim());
    if (query.status) qs.set("status", query.status);
    const raw = await get<{ items: EventListItem[]; total: number; page: number; pageSize: number }>(`/events?${qs.toString()}`);
    const totalPages = Math.max(1, Math.ceil(raw.total / Math.max(1, raw.pageSize)));
    return {
      items: raw.items,
      page: raw.page,
      pageSize: raw.pageSize,
      totalCount: raw.total,
      totalPages,
      hasPreviousPage: raw.page > 1,
      hasNextPage: raw.page < totalPages,
    };
  },
  getEvent: (eventId: number) => get<EventDetail>(`/events/${eventId}`),
  createEvent: (data: EventSave) => send<EventDetail>("POST", "/events", data),
  updateEvent: (eventId: number, data: EventSave) => send<EventDetail>("PUT", `/events/${eventId}`, data),
  deleteEvent: (eventId: number) => send<void>("DELETE", `/events/${eventId}`),
  changeStatus: (eventId: number, status: EventStatus) => send<EventDetail>("POST", `/events/${eventId}/status`, { status }),
  getEventQr: (eventId: number) => get<EventQr>(`/events/${eventId}/qr`),
  regeneratePublicCode: (eventId: number) => send<EventDetail>("POST", `/events/${eventId}/public-code`),
  /** Carga o reemplaza el PDF de consentimiento (multipart, campo `file`; máximo 5 MB). */
  uploadConsentDocument: async (eventId: number, file: File): Promise<ConsentDocument> => {
    const body = new FormData();
    body.append("file", file);
    return unwrapServerMessage(await apiFetch<ConsentDocument>(`${BASE}/events/${eventId}/consent-document`, { method: "POST", body }));
  },
  /** PDF de consentimiento con la sesión del usuario (blob) para verlo en una pestaña nueva. */
  getConsentDocument: async (eventId: number): Promise<Blob> => {
    const response = await apiFetch<Blob>(`${BASE}/events/${eventId}/consent-document`, {
      method: "GET",
      headers: { Accept: "application/pdf" },
    });
    return unwrapServerMessage(response, "No se pudo abrir el documento de consentimiento.");
  },
  deleteConsentDocument: (eventId: number) => send<void>("DELETE", `/events/${eventId}/consent-document`),
  deleteTestData: (eventId: number) => send<TestDataDeleted>("DELETE", `/events/${eventId}/test-data`),

  createQuestion: (eventId: number, data: QuestionSave) => send<VotingQuestion>("POST", `/events/${eventId}/questions`, data),
  updateQuestion: (questionId: number, data: QuestionSave) => send<VotingQuestion>("PUT", `/questions/${questionId}`, data),
  deleteQuestion: (questionId: number) => send<void>("DELETE", `/questions/${questionId}`),
  reorderQuestions: (eventId: number, questionIds: number[]) => send<void>("PUT", `/events/${eventId}/questions/order`, { questionIds }),

  createOption: (questionId: number, data: OptionSave) => send<VotingOption>("POST", `/questions/${questionId}/options`, data),
  updateOption: (optionId: number, data: OptionSave) => send<VotingOption>("PUT", `/options/${optionId}`, data),
  deleteOption: (optionId: number) => send<void>("DELETE", `/options/${optionId}`),

  // ---- Control (VOTING.CONTROL) ----
  controlEvents: () => get<EventSummary[]>("/control/events"),
  searchControlEvents: async (query: ControlEventsQuery): Promise<ControlEventsPagedResult> => {
    const qs = new URLSearchParams({ page: String(query.page), pageSize: String(query.pageSize) });
    if (query.search?.trim()) qs.set("search", query.search.trim());
    if (query.status) qs.set("status", query.status);
    if (query.from) qs.set("from", query.from);
    if (query.to) qs.set("to", query.to);
    const raw = await get<{ items: ControlEventListItem[]; total: number; page: number; pageSize: number }>(`/control/events/search?${qs.toString()}`);
    const totalPages = Math.max(1, Math.ceil(raw.total / Math.max(1, raw.pageSize)));
    return {
      items: raw.items,
      page: raw.page,
      pageSize: raw.pageSize,
      totalCount: raw.total,
      totalPages,
      hasPreviousPage: raw.page > 1,
      hasNextPage: raw.page < totalPages,
    };
  },
  getControl: (eventId: number) => get<ControlState>(`/events/${eventId}/control`),
  openWindow: (eventId: number, isTest: boolean) => send<ControlState>("POST", `/events/${eventId}/windows/open`, { isTest }),
  closeWindow: (eventId: number) => send<ControlState>("POST", `/events/${eventId}/windows/close`),

  // ---- Proyector (VOTING.DISPLAY) ----
  displayEvents: () => get<EventSummary[]>("/display/events"),
  getDisplay: (eventId: number) => get<DisplayState>(`/events/${eventId}/display`),

  // ---- Resultados (VOTING.RESULTS) ----
  resultEvents: () => get<EventSummary[]>("/results/events"),
  getResults: (eventId: number, scope: ResultsScope) => get<Results>(`/events/${eventId}/results?scope=${scope}`),

  /** Una página de participantes (solo datos del participante). `pageSize` máx. 100. */
  getParticipants: (eventId: number, scope: ResultsScope, search: string, page: number, pageSize: number) => {
    const qs = new URLSearchParams({ scope, page: String(page), pageSize: String(pageSize) });
    if (search.trim()) qs.set("search", search.trim());
    return get<ParticipantsPage>(`/events/${eventId}/participants?${qs.toString()}`);
  },

  /** Descarga la lista de participantes en Excel (blob). */
  exportParticipants: async (eventId: number, scope: ResultsScope): Promise<Blob> => {
    const response = await apiFetch<Blob>(`${BASE}/events/${eventId}/participants/export?scope=${scope}`, {
      method: "GET",
      headers: { Accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
    });
    return unwrapServerMessage(response, "No se pudo generar el Excel.");
  },

  /** Descarga el acta con la sesión del usuario (blob). */
  exportResults: async (eventId: number, scope: ResultsScope, format: ExportFormat): Promise<Blob> => {
    const accept = format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    const response = await apiFetch<Blob>(`${BASE}/events/${eventId}/results/export?scope=${scope}&format=${format}`, {
      method: "GET",
      headers: { Accept: accept },
    });
    return unwrapServerMessage(response, "No se pudo generar el acta.");
  },
};
