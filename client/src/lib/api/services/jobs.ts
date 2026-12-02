import { apiFetch } from '../core/fetch';
import type { ApiResponse } from '../core/fetch';

export interface ContractExpirationResult {
  success: boolean;
  message: string;
  processed: number;
}

export interface StudentEnrollmentSyncResult {
  success: boolean;
  message: string;
  provisioned: number;
  disabled: number;
}

export interface DinardapSenescytBulkSyncResult {
  personasProcesadas: number;
  personasConError: number;
  titulosCreadosTotal: number;
  titulosOmitidosTotal: number;
}

export interface DinardapSenescytSyncOneResult {
  personId: number;
  titulosCreados: number;
  titulosOmitidos: number;
  requierenRevision: number;
}

export interface DinardapSenescytSyncResponse {
  success: boolean;
  message: string;
  bulkResult?: DinardapSenescytBulkSyncResult;
  resultado?: DinardapSenescytSyncOneResult;
}

export interface LegacySyncRunRequest {
  /** Fecha inicial (yyyy-MM-dd); vacía = la ventana configurada. */
  fromDate?: string;
  /** Fecha final (yyyy-MM-dd); vacía = hasta lo último que tenga el legado. */
  toDate?: string;
  /** true = solo simula aunque el modo esté en ON. */
  simulateOnly?: boolean;
}

export interface LegacySyncRunResponse {
  mode: 'ON' | 'OFF';
  fromDate: string;
  toDate?: string | null;
  text: string;
}

export interface ScheduledJobInfo {
  key: string;
  name: string;
  description: string;
  category: string;
  cronExpression?: string | null;
  schedule: string;
  timeZoneId: string;
  minIntervalSeconds: number;
  isEnabled: boolean;
  isCritical: boolean;
  registered: boolean;
  canRunManually: boolean;
  manualNote?: string | null;
  mode?: string | null;
  nextRunAt?: string | null;
  lastRunAt?: string | null;
  lastRunStatus?: string | null;
  lastDurationMs?: number | null;
  lastError?: string | null;
  lastRunSource?: string | null;
  lastSuccessAt?: string | null;
  consecutiveFailures: number;
  activatedAt?: string | null;
  activatedBy?: number | null;
  deactivatedAt?: string | null;
  deactivatedBy?: number | null;
  deactivationReason?: string | null;
  observations?: string | null;
  notifyOnFailure: boolean;
  notifyAfterFailures: number;
  notificationEmails?: string | null;
  lastNotifiedAt?: string | null;
  concurrencyStamp: string;
}

export interface ScheduledJobUpdate {
  cronExpression?: string | null;
  isEnabled: boolean;
  /** ON escribe / OFF solo informa. Se omite en tareas sin modo. */
  mode?: "ON" | "OFF" | null;
  observations?: string | null;
  notifyOnFailure: boolean;
  notifyAfterFailures: number;
  notificationEmails?: string | null;
  reason?: string | null;
  confirmCritical: boolean;
  concurrencyStamp: string;
}

export interface ScheduledJobDefinition {
  key: string;
  name: string;
  category: string;
  description: string;
  defaultCron?: string | null;
  isCritical: boolean;
  modeParameter?: string | null;
  manualBlockedReason?: string | null;
  minIntervalSeconds: number;
}

export interface ScheduledJobCreate {
  key: string;
  name?: string | null;
  cronExpression?: string | null;
  isEnabled: boolean;
  observations?: string | null;
}

export interface ScheduledJobRunResult {
  key: string;
  accepted: boolean;
  message: string;
}

export interface ScheduledJobExecution {
  id: number;
  startedAt: string;
  finishedAt?: string | null;
  status: string;
  source: string;
  triggeredBy?: number | null;
  durationMs?: number | null;
  resultSummary?: string | null;
  errorMessage?: string | null;
}

export interface ScheduledJobHistoryItem {
  id: number;
  changedAt: string;
  changedBy?: number | null;
  fieldName: string;
  oldValue?: string | null;
  newValue?: string | null;
  reason?: string | null;
}

export interface JobsPagedResult<T> {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
}

export interface CronPreview {
  valid: boolean;
  error?: string | null;
  nextRuns: string[];
}

export const ScheduledJobsAPI = {
  /** Catálogo de tareas programadas con horario, modo, próxima y última ejecución. */
  list: (): Promise<ApiResponse<ScheduledJobInfo[]>> =>
    apiFetch<ScheduledJobInfo[]>('/api/v1/rh/scheduled-jobs'),

  /** Tareas que existen en el código y aún no están configuradas (disponibles para dar de alta). */
  getAvailable: (): Promise<ApiResponse<ScheduledJobDefinition[]>> =>
    apiFetch<ScheduledJobDefinition[]>('/api/v1/rh/scheduled-jobs/available'),

  /** Da de alta una tarea disponible en el código, con su horario y estado. */
  create: (dto: ScheduledJobCreate): Promise<ApiResponse<ScheduledJobInfo>> =>
    apiFetch<ScheduledJobInfo>('/api/v1/rh/scheduled-jobs', { method: 'POST', body: JSON.stringify(dto) }),

  /** Modifica en caliente horario, estado y aviso por correo de una tarea (queda historial). */
  update: (jobKey: string, dto: ScheduledJobUpdate): Promise<ApiResponse<ScheduledJobInfo>> =>
    apiFetch<ScheduledJobInfo>(`/api/v1/rh/scheduled-jobs/${encodeURIComponent(jobKey)}`, { method: 'PUT', body: JSON.stringify(dto) }),

  getExecutions: (
    jobKey: string,
    params: { status?: string; from?: string; to?: string; page: number; pageSize: number },
  ): Promise<ApiResponse<JobsPagedResult<ScheduledJobExecution>>> => {
    const qs = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) });
    if (params.status) qs.set('status', params.status);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    return apiFetch<JobsPagedResult<ScheduledJobExecution>>(`/api/v1/rh/scheduled-jobs/${encodeURIComponent(jobKey)}/executions?${qs.toString()}`);
  },

  getHistory: (jobKey: string, page: number, pageSize: number): Promise<ApiResponse<JobsPagedResult<ScheduledJobHistoryItem>>> =>
    apiFetch<JobsPagedResult<ScheduledJobHistoryItem>>(
      `/api/v1/rh/scheduled-jobs/${encodeURIComponent(jobKey)}/history?page=${page}&pageSize=${pageSize}`,
    ),

  previewCron: (expression: string): Promise<ApiResponse<CronPreview>> =>
    apiFetch<CronPreview>(`/api/v1/rh/scheduled-jobs/cron-preview?expression=${encodeURIComponent(expression)}`),

  /** Ejecuta de inmediato un trabajo del catálogo por su clave. */
  runByKey: (jobKey: string): Promise<ApiResponse<ScheduledJobRunResult>> =>
    apiFetch<ScheduledJobRunResult>(`/api/v1/rh/scheduled-jobs/${encodeURIComponent(jobKey)}/run`, { method: 'POST' }),

  runContractExpiration: (): Promise<ApiResponse<ContractExpirationResult>> =>
    apiFetch<ContractExpirationResult>(
      '/api/v1/rh/scheduled-jobs/contract-expiration/run',
      { method: 'POST' },
    ),

  runStudentEnrollmentSync: (
    periodCode: string,
    previousPeriod?: string,
  ): Promise<ApiResponse<StudentEnrollmentSyncResult>> => {
    const params = new URLSearchParams({ periodCode });
    if (previousPeriod) params.append('previousPeriod', previousPeriod);
    return apiFetch<StudentEnrollmentSyncResult>(
      `/api/v1/rh/scheduled-jobs/student-enrollment/run?${params.toString()}`,
      { method: 'POST' },
    );
  },

  /**
   * Sincronización SENESCYT/DINARDAP manual. Sin personId, recorre todos los empleados
   * activos; con personId, sincroniza solo esa persona.
   */
  runDinardapSenescytSync: (personId?: number): Promise<ApiResponse<DinardapSenescytSyncResponse>> => {
    const qs = personId != null ? `?personId=${personId}` : '';
    return apiFetch<DinardapSenescytSyncResponse>(
      `/api/v1/rh/scheduled-jobs/dinardap-senescyt-sync/run${qs}`,
      { method: 'POST' },
    );
  },

  /** Sincroniza las picadas del biométrico legado (rango elegido; con el modo en OFF o simulateOnly solo simula). */
  runLegacyPunchSync: (body: LegacySyncRunRequest): Promise<ApiResponse<LegacySyncRunResponse>> =>
    apiFetch<LegacySyncRunResponse>('/api/v1/rh/scheduled-jobs/legacy-sync/punches/run', { method: 'POST', body: JSON.stringify(body) }),

  /** Sincroniza los permisos y vacaciones del legado (rango elegido; con el modo en OFF o simulateOnly solo simula). */
  runLegacyLeaveSync: (body: LegacySyncRunRequest): Promise<ApiResponse<LegacySyncRunResponse>> =>
    apiFetch<LegacySyncRunResponse>('/api/v1/rh/scheduled-jobs/legacy-sync/leaves/run', { method: 'POST', body: JSON.stringify(body) }),

  /** Sincroniza los permisos del médico ocupacional (rango elegido; con el modo en OFF o simulateOnly solo simula). */
  runOccupationalMedicalSync: (body: LegacySyncRunRequest): Promise<ApiResponse<LegacySyncRunResponse>> =>
    apiFetch<LegacySyncRunResponse>('/api/v1/rh/scheduled-jobs/occupational-medical-sync/run', { method: 'POST', body: JSON.stringify(body) }),
};
