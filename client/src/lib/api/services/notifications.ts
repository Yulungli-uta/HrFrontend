// src/lib/api/services/notifications.ts
/**
 * Notificaciones del usuario autenticado. El backend resuelve el usuario desde el token:
 * ningún endpoint acepta un identificador del cliente.
 */

import { apiFetch } from '../core/fetch';
import type { ApiResponse } from '../core/fetch';
import type { PagedResult } from '../core/pagination';

export type NotificationCategory =
  | 'PERMISSION'
  | 'VACATION'
  | 'JUSTIFICATION'
  | 'OVERTIME_PLAN'
  | 'RECOVERY_PLAN'
  | 'CERTIFICATE'
  | 'RESIGNATION';

export type NotificationEventType =
  | 'FOR_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'STATUS_CHANGED'
  | 'PLANNED'
  | 'CANCELLED';

export interface UserNotificationDto {
  notificationId: number;
  category: NotificationCategory;
  eventType: NotificationEventType;
  title: string;
  message: string;
  linkUrl: string | null;
  entityType: string | null;
  entityId: number | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListParams {
  page: number;
  pageSize: number;
  category?: string;
  unreadOnly?: boolean;
}

const NOTIFICATIONS_BASE = '/api/v1/rh/notifications';

export const NotificationsAPI = {
  /** GET /notifications/mine — notificaciones del usuario, paginadas. */
  listMine: (params: NotificationListParams): Promise<ApiResponse<PagedResult<UserNotificationDto>>> => {
    const qs = new URLSearchParams({
      page: String(params.page),
      pageSize: String(params.pageSize),
      unreadOnly: String(Boolean(params.unreadOnly)),
    });
    if (params.category) qs.set('category', params.category);
    return apiFetch<PagedResult<UserNotificationDto>>(`${NOTIFICATIONS_BASE}/mine?${qs.toString()}`);
  },

  /** GET /notifications/mine/unread-count */
  unreadCount: (): Promise<ApiResponse<{ count: number }>> =>
    apiFetch<{ count: number }>(`${NOTIFICATIONS_BASE}/mine/unread-count`),

  /** PUT /notifications/{id}/read */
  markRead: (id: number): Promise<ApiResponse<void>> =>
    apiFetch<void>(`${NOTIFICATIONS_BASE}/${id}/read`, { method: 'PUT' }),

  /** PUT /notifications/mine/read-all */
  markAllRead: (): Promise<ApiResponse<{ updated: number }>> =>
    apiFetch<{ updated: number }>(`${NOTIFICATIONS_BASE}/mine/read-all`, { method: 'PUT' }),
};
