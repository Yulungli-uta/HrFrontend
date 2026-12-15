import { useState } from "react";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  useMarkAllNotificationsRead,
  useRecentNotifications,
  useUnreadNotificationCount,
} from "@/hooks/useNotifications";
import { formatDateTime } from "@/lib/clock";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import {
  NOTIFICATION_CATEGORY_LABELS,
  NOTIFICATION_EVENT_LABELS,
  NOTIFICATION_EVENT_TONES,
} from "./notificationMeta";
import { useOpenNotification } from "./useOpenNotification";

/** Campana del encabezado: contador de no leídas y las últimas 10 notificaciones. */
export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [, navigate] = useLocation();
  const { toast } = useToast();

  const { data: unreadCount = 0 } = useUnreadNotificationCount();
  const { data: recent, isLoading, isError, error } = useRecentNotifications(open, 10);
  const markAll = useMarkAllNotificationsRead();
  const openNotification = useOpenNotification(() => setOpen(false));

  const items = recent?.items ?? [];
  const badgeText = unreadCount > 99 ? "99+" : String(unreadCount);

  const handleMarkAll = () => {
    markAll.mutate(undefined, {
      onError: (err) =>
        toast({ title: "No se pudo marcar", description: err.message, variant: "destructive" }),
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative h-9 w-9 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label={unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : "Notificaciones"}
          data-testid="notifications-bell"
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-xs font-semibold leading-none text-destructive-foreground">
              {badgeText}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={8} className="w-[min(380px,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <p className="text-sm font-semibold text-foreground">Notificaciones</p>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleMarkAll}
            disabled={unreadCount === 0 || markAll.isPending}
          >
            <CheckCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Marcar todas como leídas
          </Button>
        </div>

        <div className="max-h-[60dvh] min-h-0 overflow-y-auto scrollbar-subtle">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Cargando...
            </div>
          ) : isError ? (
            <p className="alert-error m-3 text-sm">{error instanceof Error ? error.message : "No se pudieron cargar las notificaciones."}</p>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No tienes notificaciones.</p>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((n) => (
                <li key={n.notificationId}>
                  <button
                    type="button"
                    onClick={() => openNotification(n)}
                    className={cn(
                      "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent",
                      !n.isRead && "bg-primary/5"
                    )}
                  >
                    <span
                      className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.isRead ? "bg-transparent" : "bg-primary")}
                      aria-label={n.isRead ? undefined : "Sin leer"}
                    />
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge tone={NOTIFICATION_EVENT_TONES[n.eventType] ?? "neutral"}>
                          {NOTIFICATION_EVENT_LABELS[n.eventType] ?? n.eventType}
                        </StatusBadge>
                        <span className="text-xs text-muted-foreground">
                          {NOTIFICATION_CATEGORY_LABELS[n.category] ?? n.category}
                        </span>
                      </span>
                      <span className="block break-words text-sm font-medium text-foreground">{n.title}</span>
                      <span className="line-clamp-2 block break-words text-xs text-muted-foreground">{n.message}</span>
                      <span className="block text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-border p-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => {
              setOpen(false);
              navigate("/notifications");
            }}
          >
            Ver todas
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
