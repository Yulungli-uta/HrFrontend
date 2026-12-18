/**
 * Reglas de asistencia, cierre mensual, excepciones de horario y control de asistencia.
 * El backend decide permisos y reglas de negocio; aquí solo se arma cada llamada.
 */

import { apiFetch } from '../core/fetch';
import type { ApiResponse } from '../core/fetch';
import type { PagedResult } from '../core/pagination';
import type {
  AttendanceCatalogItem,
  AttendancePeriod,
  AttendancePeriodDetail,
  AttendanceRule,
  AttendanceRuleActionType,
  AttendanceRuleActionTypeSave,
  AttendanceRuleCreate,
  AttendanceRuleDetail,
  AttendanceRuleFilter,
  AttendanceRuleUpdate,
  EmployeeWithoutSchedule,
  ScheduleDayException,
  ScheduleDayExceptionCreate,
  ScheduleDayExceptionFilter,
  ScheduleDayExceptionUpdate,
} from '@/types/attendanceControl';

const RULES = '/api/v1/rh/attendance-rules';
const PERIODS = '/api/v1/rh/attendance-periods';
const EXCEPTIONS = '/api/v1/rh/schedule-day-exceptions';
const CONTROL = '/api/v1/rh/attendance-control';

function toQuery(params: Record<string, unknown>): string {
  const qs = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => [k, String(v)])
  ).toString();
  return qs ? `?${qs}` : '';
}

const json = (body: unknown): RequestInit => ({
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const AttendanceRulesAPI = {
  list: (filter: AttendanceRuleFilter): Promise<ApiResponse<PagedResult<AttendanceRule>>> =>
    apiFetch<PagedResult<AttendanceRule>>(`${RULES}${toQuery({ ...filter })}`),
  statuses: (): Promise<ApiResponse<AttendanceCatalogItem[]>> =>
    apiFetch<AttendanceCatalogItem[]>(`${RULES}/statuses`),
  caseTypes: (): Promise<ApiResponse<AttendanceCatalogItem[]>> =>
    apiFetch<AttendanceCatalogItem[]>(`${RULES}/case-types`),
  detail: (id: number): Promise<ApiResponse<AttendanceRuleDetail>> =>
    apiFetch<AttendanceRuleDetail>(`${RULES}/${id}`),
  create: (data: AttendanceRuleCreate): Promise<ApiResponse<AttendanceRule>> =>
    apiFetch<AttendanceRule>(RULES, { method: 'POST', ...json(data) }),
  update: (id: number, data: AttendanceRuleUpdate): Promise<ApiResponse<AttendanceRule>> =>
    apiFetch<AttendanceRule>(`${RULES}/${id}`, { method: 'PUT', ...json(data) }),
  issue: (id: number): Promise<ApiResponse<AttendanceRule>> =>
    apiFetch<AttendanceRule>(`${RULES}/${id}/issue`, { method: 'POST' }),
  expire: (id: number): Promise<ApiResponse<AttendanceRule>> =>
    apiFetch<AttendanceRule>(`${RULES}/${id}/expire`, { method: 'POST' }),
  terminate: (id: number, data: { terminatedDate: string; reason: string }): Promise<ApiResponse<AttendanceRule>> =>
    apiFetch<AttendanceRule>(`${RULES}/${id}/terminate`, { method: 'POST', ...json(data) }),
  annul: (id: number, reason: string): Promise<ApiResponse<AttendanceRule>> =>
    apiFetch<AttendanceRule>(`${RULES}/${id}/annul`, { method: 'POST', ...json({ reason }) }),

  actionTypes: (onlyActive = false): Promise<ApiResponse<AttendanceRuleActionType[]>> =>
    apiFetch<AttendanceRuleActionType[]>(`${RULES}/action-types${toQuery({ onlyActive: onlyActive || undefined })}`),
  createActionType: (data: AttendanceRuleActionTypeSave): Promise<ApiResponse<AttendanceRuleActionType>> =>
    apiFetch<AttendanceRuleActionType>(`${RULES}/action-types`, { method: 'POST', ...json(data) }),
  updateActionType: (id: number, data: AttendanceRuleActionTypeSave): Promise<ApiResponse<AttendanceRuleActionType>> =>
    apiFetch<AttendanceRuleActionType>(`${RULES}/action-types/${id}`, { method: 'PUT', ...json(data) }),
};

export const AttendancePeriodsAPI = {
  list: (params: { page: number; pageSize: number; year?: number; status?: string }): Promise<ApiResponse<PagedResult<AttendancePeriod>>> =>
    apiFetch<PagedResult<AttendancePeriod>>(`${PERIODS}${toQuery(params)}`),
  detail: (year: number, month: number): Promise<ApiResponse<AttendancePeriodDetail>> =>
    apiFetch<AttendancePeriodDetail>(`${PERIODS}/${year}/${month}`),
  close: (year: number, month: number): Promise<ApiResponse<AttendancePeriod>> =>
    apiFetch<AttendancePeriod>(`${PERIODS}/${year}/${month}/close`, { method: 'POST' }),
  reopen: (year: number, month: number, reason: string): Promise<ApiResponse<AttendancePeriod>> =>
    apiFetch<AttendancePeriod>(`${PERIODS}/${year}/${month}/reopen`, { method: 'POST', ...json({ reason }) }),
};

export const ScheduleDayExceptionsAPI = {
  list: (filter: ScheduleDayExceptionFilter): Promise<ApiResponse<PagedResult<ScheduleDayException>>> =>
    apiFetch<PagedResult<ScheduleDayException>>(`${EXCEPTIONS}${toQuery({ ...filter })}`),
  getById: (id: number): Promise<ApiResponse<ScheduleDayException>> =>
    apiFetch<ScheduleDayException>(`${EXCEPTIONS}/${id}`),
  create: (data: ScheduleDayExceptionCreate): Promise<ApiResponse<ScheduleDayException>> =>
    apiFetch<ScheduleDayException>(EXCEPTIONS, { method: 'POST', ...json(data) }),
  update: (id: number, data: ScheduleDayExceptionUpdate): Promise<ApiResponse<ScheduleDayException>> =>
    apiFetch<ScheduleDayException>(`${EXCEPTIONS}/${id}`, { method: 'PUT', ...json(data) }),
  annul: (id: number, reason: string): Promise<ApiResponse<ScheduleDayException>> =>
    apiFetch<ScheduleDayException>(`${EXCEPTIONS}/${id}/annul`, { method: 'POST', ...json({ reason }) }),
};

export const AttendanceControlAPI = {
  employeesWithoutSchedule: (params: { days: number; search?: string; page: number; pageSize: number }): Promise<ApiResponse<PagedResult<EmployeeWithoutSchedule>>> =>
    apiFetch<PagedResult<EmployeeWithoutSchedule>>(`${CONTROL}/employees-without-schedule${toQuery(params)}`),
};
