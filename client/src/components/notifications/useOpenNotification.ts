import { useCallback } from "react";
import { useLocation } from "wouter";
import type { UserNotificationDto } from "@/lib/api";
import { useMarkNotificationRead } from "@/hooks/useNotifications";

/** Marca la notificación como leída y navega a su enlace interno (solo rutas que empiezan con "/"). */
export function useOpenNotification(onDone?: () => void) {
  const [, navigate] = useLocation();
  const markRead = useMarkNotificationRead();

  return useCallback(
    (notification: UserNotificationDto) => {
      if (!notification.isRead) markRead.mutate(notification.notificationId);
      const link = notification.linkUrl?.trim();
      if (link && link.startsWith("/") && !link.startsWith("//")) navigate(link);
      onDone?.();
    },
    [markRead, navigate, onDone]
  );
}
