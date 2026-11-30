// src/lib/api/services/adUsers.ts
/**
 * Copia en BD de los usuarios del Active Directory local (RepositoryUta, /api/ad-users).
 * La sincronización la ejecuta el backend; la UI solo la dispara y consulta su avance.
 */

import { apiFetch } from '../core/fetch';
import type { ApiResponse } from '../core/fetch';
import type { PagedResult } from '../core/pagination';

export type AdUserStatusFilter = 'all' | 'enabled' | 'disabled' | 'locked' | 'deleted';
export type AdAccountType = 'Funcionario' | 'Estudiante' | 'Otro';
export type AdSyncRunStatus = 'Running' | 'Succeeded' | 'Failed' | 'Aborted' | 'Interrupted';

export interface AdUserItem {
  objectGuid: string;
  samAccountName: string | null;
  userPrincipalName: string | null;
  mail: string | null;
  employeeIdNumber: string | null;
  displayName: string | null;
  title: string | null;
  department: string | null;
  organizationalUnit: string | null;
  accountType: AdAccountType;
  isEnabled: boolean;
  isLockedOut: boolean;
  isDeletedInAd: boolean;
  accountExpiresAt: string | null;
  lastLogonAt: string | null;
  statusChangedAt: string;
  lastSeenAt: string;
}

export interface AdSyncRun {
  id: number;
  mode: 'Full' | 'Incremental';
  triggeredBy: string | null;
  startedAt: string;
  finishedAt: string | null;
  status: AdSyncRunStatus;
  readCount: number;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  deletedCount: number;
  reactivatedCount: number;
  errorMessage: string | null;
}

export interface AdSyncStatus {
  /** Corrida en curso (o la más reciente si ninguna está en curso). */
  latest: AdSyncRun | null;
  /** Fecha de la última corrida terminada con éxito: indica qué tan fresca está la copia. */
  lastSuccessAt: string | null;
}

export interface AdUsersQuery {
  page: number;
  pageSize: number;
  search?: string;
  status?: AdUserStatusFilter;
  accountType?: AdAccountType | '';
}

const BASE = '/api/ad-users';

function toQuery(params: Record<string, unknown>): string {
  const qs = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
      .map(([k, v]) => [k, String(v)])
  ).toString();
  return qs ? `?${qs}` : '';
}

/** RepositoryUta envuelve la respuesta en { success, data, message }: se desenvuelve igual que /api/local-ad. */
async function fetchAdUsers<T>(url: string, init?: Parameters<typeof apiFetch>[1]): Promise<ApiResponse<T>> {
  const raw = await apiFetch<any>(url, init);
  if (raw.status === 'success' && raw.data && typeof raw.data === 'object' && 'success' in raw.data) {
    if (raw.data.success === false) {
      return { status: 'error', error: { code: 400, message: raw.data.message || 'Error al consultar los usuarios del AD' } };
    }
    return { status: 'success', data: raw.data.data as T };
  }
  return raw as ApiResponse<T>;
}

export const AdUsersAPI = {
  list: (query: AdUsersQuery): Promise<ApiResponse<PagedResult<AdUserItem>>> =>
    fetchAdUsers<PagedResult<AdUserItem>>(`${BASE}${toQuery({ ...query })}`),

  /** Lanza la sincronización en segundo plano; responde de inmediato con la corrida creada. */
  startSync: (): Promise<ApiResponse<AdSyncRun>> => fetchAdUsers<AdSyncRun>(`${BASE}/sync`, { method: 'POST' }),

  syncStatus: (): Promise<ApiResponse<AdSyncStatus>> => fetchAdUsers<AdSyncStatus>(`${BASE}/sync/status`),
};
