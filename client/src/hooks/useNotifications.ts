import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NotificationsAPI, unwrapServerMessage } from "@/lib/api";

export const NOTIFICATIONS_QUERY_KEY = ["notifications"] as const;
const POLL_MS = 60_000;

/** Contador de no leídas: se refresca cada minuto y al volver a la ventana. */
export function useUnreadNotificationCount() {
  return useQuery({
    queryKey: [...NOTIFICATIONS_QUERY_KEY, "unread-count"],
    queryFn: async () => unwrapServerMessage(await NotificationsAPI.unreadCount()).count,
    refetchInterval: POLL_MS,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}

/** Últimas notificaciones para el popover de la campana (solo cuando está abierto). */
export function useRecentNotifications(enabled: boolean, pageSize = 10) {
  return useQuery({
    queryKey: [...NOTIFICATIONS_QUERY_KEY, "recent", pageSize],
    queryFn: async () => unwrapServerMessage(await NotificationsAPI.listMine({ page: 1, pageSize })),
    enabled,
    staleTime: 0,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => unwrapServerMessage(await NotificationsAPI.markRead(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY }),
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrapServerMessage(await NotificationsAPI.markAllRead()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY }),
  });
}
