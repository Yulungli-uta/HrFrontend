/** Hooks de React Query de Votaciones: lecturas con sondeo para las pantallas en vivo y mutaciones con invalidación. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { VotingAPI } from "./api";
import type { ControlEventsQuery, EventsQuery } from "./api";
import type {
  EventSave,
  EventStatus,
  ExportFormat,
  OptionSave,
  QuestionSave,
  ResultsScope,
} from "./types";

export const votingKeys = {
  all: ["voting"] as const,
  events: ["voting", "events"] as const,
  event: (eventId: number) => ["voting", "event", eventId] as const,
  control: (eventId: number) => ["voting", "control", eventId] as const,
  controlEvents: ["voting", "control-events"] as const,
  controlList: ["voting", "control-list"] as const,
  display: (eventId: number) => ["voting", "display", eventId] as const,
  displayEvents: ["voting", "display-events"] as const,
  participants: (eventId: number, scope: ResultsScope) => ["voting", "participants", eventId, scope] as const,
  results: (eventId: number, scope: ResultsScope) => ["voting", "results", eventId, scope] as const,
  resultEvents: ["voting", "result-events"] as const,
};

/** Intervalo de sondeo de Control y Proyector (el servidor calcula `secondsRemaining`). */
export const LIVE_POLL_MS = 2000;
/** Intervalo de actualización de Resultados mientras haya una ventana abierta. */
export const RESULTS_POLL_MS = 3000;

// ----------------------------------------------------------------- Eventos

export const useVotingEventsQuery = (query: EventsQuery, enabled = true) =>
  useQuery({
    queryKey: [...votingKeys.events, query],
    queryFn: () => VotingAPI.listEvents(query),
    placeholderData: (previous) => previous,
    enabled,
  });

export const useVotingEvent = (eventId: number | null) =>
  useQuery({
    queryKey: votingKeys.event(eventId ?? 0),
    queryFn: () => VotingAPI.getEvent(eventId as number),
    enabled: eventId !== null,
    staleTime: 0,
  });

export function useSaveEvent(eventId: number | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: EventSave) => (eventId === null ? VotingAPI.createEvent(data) : VotingAPI.updateEvent(eventId, data)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.all }),
  });
}

/** Carga o reemplaza el PDF de consentimiento del evento. */
export function useUploadConsentDocument(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => VotingAPI.uploadConsentDocument(eventId, file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.all }),
  });
}

/** Quita el PDF de consentimiento del evento. */
export function useDeleteConsentDocument(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => VotingAPI.deleteConsentDocument(eventId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.all }),
  });
}

/** Descarga el PDF de consentimiento para abrirlo en una pestaña nueva. */
export const useViewConsentDocument = () => useMutation({ mutationFn: (eventId: number) => VotingAPI.getConsentDocument(eventId) });

export function useDeleteEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (eventId: number) => VotingAPI.deleteEvent(eventId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.all }),
  });
}

export function useChangeEventStatus(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (status: EventStatus) => VotingAPI.changeStatus(eventId, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.all }),
  });
}

export function useRegeneratePublicCode(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => VotingAPI.regeneratePublicCode(eventId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.all }),
  });
}

export function useDeleteTestData(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => VotingAPI.deleteTestData(eventId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.all }),
  });
}

// --------------------------------------------------------------- Preguntas

export function useSaveQuestion(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ questionId, data }: { questionId: number | null; data: QuestionSave }) =>
      questionId === null ? VotingAPI.createQuestion(eventId, data) : VotingAPI.updateQuestion(questionId, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.event(eventId) }),
  });
}

export function useDeleteQuestion(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: number) => VotingAPI.deleteQuestion(questionId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.event(eventId) }),
  });
}

export function useReorderQuestions(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionIds: number[]) => VotingAPI.reorderQuestions(eventId, questionIds),
    onSettled: () => queryClient.invalidateQueries({ queryKey: votingKeys.event(eventId) }),
  });
}

// ---------------------------------------------------------------- Opciones

export function useSaveOption(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ questionId, optionId, data }: { questionId: number; optionId: number | null; data: OptionSave }) =>
      optionId === null ? VotingAPI.createOption(questionId, data) : VotingAPI.updateOption(optionId, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.event(eventId) }),
  });
}

export function useDeleteOption(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (optionId: number) => VotingAPI.deleteOption(optionId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: votingKeys.event(eventId) }),
  });
}

// ----------------------------------------------------------------- Control

export const useControlEvents = () => useQuery({ queryKey: votingKeys.controlEvents, queryFn: VotingAPI.controlEvents });

/** Intervalo de sondeo de la lista de control mientras algún evento visible tenga la votación abierta. */
export const CONTROL_LIST_POLL_MS = 5000;

export const useControlEventsSearch = (query: ControlEventsQuery, enabled = true) =>
  useQuery({
    queryKey: [...votingKeys.controlList, query],
    queryFn: () => VotingAPI.searchControlEvents(query),
    placeholderData: (previous) => previous,
    enabled,
    staleTime: 0,
    refetchInterval: (q) => (q.state.data?.items.some((e) => e.hasOpenWindow) ? CONTROL_LIST_POLL_MS : false),
  });

export const useControlState = (eventId: number | null) =>
  useQuery({
    queryKey: votingKeys.control(eventId ?? 0),
    queryFn: () => VotingAPI.getControl(eventId as number),
    enabled: eventId !== null,
    refetchInterval: LIVE_POLL_MS,
    staleTime: 0,
  });

export function useOpenWindow(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (isTest: boolean) => VotingAPI.openWindow(eventId, isTest),
    onSuccess: (state) => {
      queryClient.setQueryData(votingKeys.control(eventId), state);
      void queryClient.invalidateQueries({ queryKey: votingKeys.controlList });
    },
  });
}

export function useCloseWindow(eventId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => VotingAPI.closeWindow(eventId),
    onSuccess: (state) => {
      queryClient.setQueryData(votingKeys.control(eventId), state);
      void queryClient.invalidateQueries({ queryKey: votingKeys.controlList });
    },
  });
}

// --------------------------------------------------------------- Proyector

/** QR del evento (pantalla "Código QR" y vista previa del detalle): una sola lectura, sin sondeo. */
export const useEventQr = (eventId: number | null, enabled = true) =>
  useQuery({
    queryKey: ["voting", "event-qr", eventId ?? 0],
    queryFn: () => VotingAPI.getEventQr(eventId as number),
    enabled: enabled && eventId !== null,
    retry: false,
    staleTime: 0,
  });

export const useDisplayEvents = () => useQuery({ queryKey: votingKeys.displayEvents, queryFn: VotingAPI.displayEvents });

export const useDisplayState = (eventId: number | null) =>
  useQuery({
    queryKey: votingKeys.display(eventId ?? 0),
    queryFn: () => VotingAPI.getDisplay(eventId as number),
    enabled: eventId !== null,
    refetchInterval: LIVE_POLL_MS,
    staleTime: 0,
  });

// -------------------------------------------------------------- Resultados

export const useResultEvents = () => useQuery({ queryKey: votingKeys.resultEvents, queryFn: VotingAPI.resultEvents });

/** `live`: consulta cada 3 s aunque no haya ventana abierta (presentación en pantalla). */
export const useResults = (eventId: number | null, scope: ResultsScope, live = false) =>
  useQuery({
    queryKey: votingKeys.results(eventId ?? 0, scope),
    queryFn: () => VotingAPI.getResults(eventId as number, scope),
    enabled: eventId !== null,
    staleTime: 0,
    refetchInterval: (query) => {
      const open = query.state.data?.windows.some((w) => w.closedAt === null && w.secondsRemaining > 0);
      return open || live ? RESULTS_POLL_MS : false;
    },
  });

export const useParticipantsQuery = (
  eventId: number | null, scope: ResultsScope, search: string, page: number, pageSize: number, enabled = true
) =>
  useQuery({
    queryKey: [...votingKeys.participants(eventId ?? 0, scope), search, page, pageSize],
    queryFn: () => VotingAPI.getParticipants(eventId as number, scope, search, page, pageSize),
    enabled: enabled && eventId !== null,
    placeholderData: (previous) => previous,
    staleTime: 0,
  });

export const useExportParticipants = () =>
  useMutation({
    mutationFn: ({ eventId, scope }: { eventId: number; scope: ResultsScope }) => VotingAPI.exportParticipants(eventId, scope),
  });

export const useExportResults = () =>
  useMutation({
    mutationFn: async ({ eventId, scope, format }: { eventId: number; scope: ResultsScope; format: ExportFormat }) => ({
      blob: await VotingAPI.exportResults(eventId, scope, format),
      format,
    }),
  });
