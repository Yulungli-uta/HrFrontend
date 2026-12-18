/**
 * Archivo: src/lib/api/services/planning.ts
 *
 * DESCRIPCION ESTRUCTURAL
 * - Archivo conservado dentro del bloque funcional correspondiente.
 * - Se mantiene la implementacion original y solo se agrega esta cabecera descriptiva
 *   para facilitar ubicacion y revision del servicio.
 */

// src/lib/api/services/planning.ts

/**
 * APIs de planificación de tiempo
 * TimePlannings, TimePlanningEmployees, TimePlanningExecutions
 * ScheduleChangePlans
 */

import { apiFetch } from '../core/fetch';
import { handleApiError } from '../utils/error-handling';
import { createApiService as createCrudService } from '../core/pagination';
import type { ApiResponse } from '../core/fetch';
import { PagedRequest, PagedResult } from '../core/pagination';
import type { ScheduleChangePlanExecutionResult } from '@/types/attendanceControl';
import type {
  CreateScheduleChangePlanRequest,
  ScheduleChangePlanResponse,
} from '@/types/sheduleChangePlansType';

// =============================================================================
// DTOs de Planificación de Tiempo
// =============================================================================

export interface TimePlanningEmployeeCreateDTO {
  planID: number;
  employeeID: number;
  employeeStatusTypeID?: number;
  assignedHours?: number;
  assignedMinutes?: number;
  actualHours?: number;
  actualMinutes?: number;
}

export interface TimePlanningCreateDTO {
  planType: string;
  title: string;
  description?: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  overtimeType?: string;
  factor?: number;
  owedMinutes?: number;
  planStatusTypeID: number;
  requiresApproval: boolean;
  employees?: TimePlanningEmployeeCreateDTO[];
}

export interface TimePlanningConflictCheckRequest {
  planType: string;
  startDate: string;
  endDate: string;
  /** HH:mm */
  startTime: string;
  /** HH:mm */
  endTime: string;
  employeeIds: number[];
  excludePlanId?: number;
}

export interface TimePlanningConflict {
  employeeId: number;
  fullName: string;
  date: string | null;
  severity: 'error' | 'warning';
  message: string;
}

export interface TimePlanningConflictCheckResponse {
  conflicts: TimePlanningConflict[];
}

export interface TimePlanningCancelRequest {
  /** Motivo obligatorio (5 a 500 caracteres). */
  reason: string;
}

export interface MyTimePlanDto {
  planId: number;
  planEmployeeId: number;
  planType: 'Overtime' | 'Recovery';
  title: string;
  description?: string | null;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  overtimeType?: string | null;
  factor?: number | null;
  planStatus: string;
  employeeStatus: string;
  assignedMinutes: number;
  actualMinutes: number;
  createdByName?: string | null;
  cancelReason?: string | null;
  cancelledAt?: string | null;
}

export interface MyTimePlanSummaryDto {
  pendingRecoveryMinutes: number;
  plannedOvertimeMinutes: number;
  executedOvertimeMinutes: number;
  plannedRecoveryMinutes: number;
  executedRecoveryMinutes: number;
}

export interface MyTimePlanExecutionDto {
  executionId: number;
  workDate: string;
  startTime?: string | null;
  endTime?: string | null;
  totalMinutes: number;
  holidayMinutes: number;
  exceededMinutes?: number | null;
  comments?: string | null;
}

// =============================================================================
// API de Planificaciones de Tiempo
// =============================================================================

const TIME_PLANNINGS_BASE = '/api/v1/rh/planning/timePlannings';

export const TimePlanningsAPI = {
  ...createCrudService<any, TimePlanningCreateDTO>(TIME_PLANNINGS_BASE),

  /**
   * Obtiene planificaciones creadas por un jefe/responsable.
   * Se expone con ambos nombres para evitar regresiones en consumidores existentes.
   */
  getByCreateBy: (employeeId: number): Promise<ApiResponse<any>> =>
    apiFetch<any>(`/api/v1/rh/planning/timePlannings/boss/${employeeId}`),

  /** @alias getByCreateBy — nombre canónico con 'd' final */
  getByCreatedBy: (employeeId: number): Promise<ApiResponse<any>> =>
    apiFetch<any>(`/api/v1/rh/planning/timePlannings/boss/${employeeId}`),

  getByEmployee: (employeeId: number): Promise<ApiResponse<any>> =>
    apiFetch<any>(`/api/v1/rh/planning/timePlannings/employee/${employeeId}`),

  getByStatus: (statusTypeId: number): Promise<ApiResponse<any>> =>
    apiFetch<any>(`/api/v1/rh/planning/timePlannings/status/${statusTypeId}`),

  /** POST /planning/timePlannings/check-conflicts — conflictos de una planificación propuesta. */
  checkConflicts: (
    payload: TimePlanningConflictCheckRequest
  ): Promise<ApiResponse<TimePlanningConflictCheckResponse>> =>
    apiFetch<TimePlanningConflictCheckResponse>(`${TIME_PLANNINGS_BASE}/check-conflicts`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  /** POST /planning/timePlannings/{planId}/cancel — cancela el plan completo (solo en estado Planificado). */
  cancel: (planId: number, payload: TimePlanningCancelRequest): Promise<ApiResponse<any>> =>
    apiFetch<any>(`${TIME_PLANNINGS_BASE}/${planId}/cancel`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  /** GET /planning/timePlannings/mine — planes del empleado del token (horas extra y recuperación). */
  getMine: (
    params: { page: number; pageSize: number; planType?: string; status?: string; from?: string; to?: string }
  ): Promise<ApiResponse<PagedResult<MyTimePlanDto>>> => {
    const qs = new URLSearchParams({ page: String(params.page), pageSize: String(params.pageSize) });
    if (params.planType) qs.set('planType', params.planType);
    if (params.status) qs.set('status', params.status);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    return apiFetch<PagedResult<MyTimePlanDto>>(`${TIME_PLANNINGS_BASE}/mine?${qs.toString()}`);
  },

  /** GET /planning/timePlannings/mine/summary — totales del empleado del token. */
  getMineSummary: (range: { from?: string; to?: string } = {}): Promise<ApiResponse<MyTimePlanSummaryDto>> => {
    const qs = new URLSearchParams();
    if (range.from) qs.set('from', range.from);
    if (range.to) qs.set('to', range.to);
    const query = qs.toString();
    return apiFetch<MyTimePlanSummaryDto>(`${TIME_PLANNINGS_BASE}/mine/summary${query ? `?${query}` : ''}`);
  },

  /** GET /planning/timePlannings/mine/{planEmployeeId}/executions — ejecuciones propias (solo lectura). */
  getMineExecutions: (planEmployeeId: number): Promise<ApiResponse<MyTimePlanExecutionDto[]>> =>
    apiFetch<MyTimePlanExecutionDto[]>(`${TIME_PLANNINGS_BASE}/mine/${planEmployeeId}/executions`),
};

// =============================================================================
// API de Empleados en Planificación
// =============================================================================

export const TimePlanningEmployeesAPI = {
  /**
   * Lista todos los empleados de una planificación.
   * GET /planning/employees/by-plan/{planId}
   */
  getByPlan: (planId: number): Promise<ApiResponse<any>> =>
    apiFetch<any>(`/api/v1/rh/planning/employees/by-plan/${planId}`),

  /**
   * Obtiene un empleado de planificación por su ID.
   * GET /planning/employees/{id}
   * Nota: el backend no incluye planId en esta ruta.
   */
  getById: (id: number): Promise<ApiResponse<any>> =>
    apiFetch<any>(`/api/v1/rh/planning/employees/${id}`),

  /**
   * Elimina un empleado de la planificación.
   * DELETE /planning/employees/{id}
   * Nota: el backend no incluye planId en esta ruta.
   */
  remove: (id: number): Promise<ApiResponse<void>> =>
    apiFetch<void>(`/api/v1/rh/planning/employees/${id}`, {
      method: 'DELETE',
    }),

  /**
   * Agrega un empleado a una planificación existente.
   * POST /planning/employees
   * El planID viaja dentro del body (TimePlanningEmployeeCreateDTO.PlanID),
   * no como parámetro de ruta ni query string.
   */
  addEmployee: (
    data: TimePlanningEmployeeCreateDTO
  ): Promise<ApiResponse<any>> =>
    apiFetch<any>(`/api/v1/rh/planning/employees`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  /** POST /planning/employees/{planEmployeeId}/cancel — cancela un empleado del plan (409 si no se puede). */
  cancel: (planEmployeeId: number, payload: TimePlanningCancelRequest): Promise<ApiResponse<any>> =>
    apiFetch<any>(`/api/v1/rh/planning/employees/${planEmployeeId}/cancel`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

// =============================================================================
// API de Ejecuciones de Planificación
// =============================================================================

export const TimePlanningExecutionsAPI = {
  getByPlanEmployee: (planEmployeeId: number): Promise<ApiResponse<any>> =>
    apiFetch<any>(`/api/v1/rh/planning/${planEmployeeId}/executions`),

};

// =============================================================================
// API de Planes de Cambio de Horario
// =============================================================================

export const ScheduleChangePlansAPI = {
  listPaged: (
    params: PagedRequest
  ): Promise<ApiResponse<PagedResult<ScheduleChangePlanResponse>>> => {
    const qs = new URLSearchParams({
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    return apiFetch<PagedResult<ScheduleChangePlanResponse>>(
      `/schedule-change-plans?${qs.toString()}`
    );
  },

  /** Planes visibles para el usuario, ya filtrados por el servidor (Talento Humano/administrador: todos; jefatura: los propios). */
  listVisiblePaged: (
    params: PagedRequest
  ): Promise<ApiResponse<PagedResult<ScheduleChangePlanResponse>>> => {
    const qs = new URLSearchParams({
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    return apiFetch<PagedResult<ScheduleChangePlanResponse>>(
      `/schedule-change-plans/visible?${qs.toString()}`
    );
  },

  /** Simula (dryRun=true) o ejecuta los planes aprobados cuya fecha efectiva llegó. Permiso SCHEDULE_CHANGE_PLANS.MANAGE. */
  execute: (dryRun: boolean): Promise<ApiResponse<ScheduleChangePlanExecutionResult>> =>
    apiFetch<ScheduleChangePlanExecutionResult>(`/schedule-change-plans/execute?dryRun=${dryRun}`, { method: 'POST' }),

  getByBoss: (bossId: number): Promise<ApiResponse<ScheduleChangePlanResponse[]>> =>
    apiFetch<ScheduleChangePlanResponse[]>(`/schedule-change-plans/boss/${bossId}`),

  getById: (id: number): Promise<ApiResponse<ScheduleChangePlanResponse>> =>
    apiFetch<ScheduleChangePlanResponse>(`/schedule-change-plans/${id}`),

  create: async (payload: CreateScheduleChangePlanRequest): Promise<ScheduleChangePlanResponse> => {
    const response = await apiFetch<ScheduleChangePlanResponse>('/schedule-change-plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (response.status === 'error') {
      throw new Error(handleApiError(response.error, 'No se pudo crear la planificación.'));
    }
    return response.data;
  },

  approve: async (payload: {
    planID: number;
    approvedByID: number;
    isApproved: boolean;
    rejectionReason?: string | null;
  }): Promise<void> => {
    const response = await apiFetch<void>(
      `/schedule-change-plans/${payload.planID}/approve`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    );
    if (response.status === 'error') {
      throw new Error(handleApiError(response.error, 'No se pudo aprobar o rechazar el plan.'));
    }
  },

  cancel: async (payload: { planID: number; reason: string }): Promise<void> => {
    const response = await apiFetch<void>(
      `/schedule-change-plans/${payload.planID}/cancel`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    );
    if (response.status === 'error') {
      throw new Error(handleApiError(response.error, 'No se pudo cancelar el plan.'));
    }
  },
};
// =============================================================================
// Consulta de planificaciones para Recursos Humanos (solo lectura, paginada)
// =============================================================================

export interface TimePlanningOverviewFilter {
  page?: number;
  pageSize?: number;
  /** 'Overtime' | 'Recovery' | '' (todos). */
  planType?: string;
  startDate?: string;
  endDate?: string;
  planStatusTypeId?: number;
  employeeStatusTypeId?: number;
  departmentId?: number;
  search?: string;
}

export interface TimePlanningOverviewItem {
  planId: number;
  planType: string;
  title: string;
  description?: string | null;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  overtimeType?: string | null;
  factor?: number | null;
  planStatusTypeId: number;
  planStatusName: string;
  createdByName: string;
  createdAt?: string | null;
  totalEmployees: number;
  totalAssignedHours: number;
  totalActualHours: number;
}

export interface TimePlanningOverviewEmployee {
  planEmployeeId: number;
  planId: number;
  employeeId: number;
  employeeName: string;
  idCard: string;
  departmentName: string;
  assignedHours?: number | null;
  actualHours?: number | null;
  employeeStatusTypeId: number;
  employeeStatusName: string;
  isEligible: boolean;
  executionCount: number;
  executedOvertimeMinutes: number;
}

export interface TimePlanningOverviewExecution {
  executionId: number;
  workDate: string;
  startTime?: string | null;
  endTime?: string | null;
  totalMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  nightMinutes: number;
  holidayMinutes: number;
  exceededMinutes: number;
  verifiedByName?: string | null;
  verifiedAt?: string | null;
  comments?: string | null;
}

export interface TimePlanningPagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

const OVERVIEW_BASE = '/api/v1/rh/planning/overview';

export const TimePlanningOverviewAPI = {
  /** GET /planning/overview — planificaciones paginadas con totales de empleados y horas. */
  getPlans: (
    filter: TimePlanningOverviewFilter
  ): Promise<ApiResponse<TimePlanningPagedResult<TimePlanningOverviewItem>>> => {
    const qs = new URLSearchParams();
    Object.entries(filter).forEach(([key, value]) => {
      // planType vacío significa "todos" (el backend usa 'Overtime' si el parámetro no viaja).
      if (value === undefined || value === null) return;
      if (value === '' && key !== 'planType') return;
      qs.set(key, String(value));
    });
    return apiFetch<TimePlanningPagedResult<TimePlanningOverviewItem>>(`${OVERVIEW_BASE}?${qs.toString()}`);
  },

  /** GET /planning/overview/employees/{planEmployeeId}/executions — horas trabajadas de un empleado del plan. */
  getEmployeeExecutions: (planEmployeeId: number): Promise<ApiResponse<TimePlanningOverviewExecution[]>> =>
    apiFetch<TimePlanningOverviewExecution[]>(`${OVERVIEW_BASE}/employees/${planEmployeeId}/executions`),

  /** GET /planning/overview/{planId}/employees — empleados de un plan, paginados. */
  getPlanEmployees: (
    planId: number,
    params: { page?: number; pageSize?: number; employeeStatusTypeId?: number; search?: string }
  ): Promise<ApiResponse<TimePlanningPagedResult<TimePlanningOverviewEmployee>>> => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') return;
      qs.set(key, String(value));
    });
    return apiFetch<TimePlanningPagedResult<TimePlanningOverviewEmployee>>(
      `${OVERVIEW_BASE}/${planId}/employees?${qs.toString()}`
    );
  },
};
