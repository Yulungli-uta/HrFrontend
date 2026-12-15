import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FilterBar } from "@/components/ui/filter-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { RecordAvatar, RecordCard } from "@/components/ui/RecordCard";
import { DataPagination } from "@/components/ui/DataPagination";
import { RowAction } from "@/components/ui/row-action";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePaged } from "@/hooks/pagination/usePaged";
import { NOTIFICATIONS_QUERY_KEY, useMarkAllNotificationsRead } from "@/hooks/useNotifications";
import { useOpenNotification } from "@/components/notifications/useOpenNotification";
import {
  NOTIFICATION_CATEGORY_LABELS,
  NOTIFICATION_CATEGORY_OPTIONS,
  NOTIFICATION_EVENT_LABELS,
  NOTIFICATION_EVENT_TONES,
} from "@/components/notifications/notificationMeta";
import { NotificationsAPI, unwrapServerMessage, type UserNotificationDto } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";
import { useToast } from "@/hooks/use-toast";

const ALL = "all";
type ReadFilter = typeof ALL | "unread";

export default function NotificationsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<string>(ALL);
  const [readFilter, setReadFilter] = useState<ReadFilter>(ALL);

  const {
    items,
    page,
    pageSize,
    totalCount,
    totalPages,
    hasPreviousPage,
    hasNextPage,
    isLoading,
    isError,
    errorMessage,
    goToPage,
    setPageSize,
    infinite,
  } = usePaged<UserNotificationDto>({
    queryKey: [...NOTIFICATIONS_QUERY_KEY, "list", category, readFilter],
    queryFn: (params) =>
      NotificationsAPI.listMine({
        page: params.page,
        pageSize: params.pageSize,
        category: category === ALL ? undefined : category,
        unreadOnly: readFilter === "unread",
      }),
    initialPageSize: 20,
  });

  const openNotification = useOpenNotification();
  const markAll = useMarkAllNotificationsRead();

  const markOne = useMutation({
    mutationFn: async (id: number) => unwrapServerMessage(await NotificationsAPI.markRead(id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY }),
    onError: (err: Error) => toast({ title: "No se pudo marcar", description: err.message, variant: "destructive" }),
  });

  const handleMarkAll = () => {
    markAll.mutate(undefined, {
      onSuccess: (result) =>
        toast({ title: "Notificaciones actualizadas", description: `${result.updated} marcadas como leídas.` }),
      onError: (err) => toast({ title: "No se pudo marcar", description: err.message, variant: "destructive" }),
    });
  };

  const hasUnreadLoaded = items.some((n) => !n.isRead);

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="Notificaciones"
        description="Avisos sobre tus solicitudes, planificaciones y trámites."
        icon={<Bell className="h-6 w-6" aria-hidden="true" />}
        actions={
          <Button variant="outline" onClick={handleMarkAll} disabled={markAll.isPending || !hasUnreadLoaded}>
            <CheckCheck className="mr-2 h-4 w-4" aria-hidden="true" />
            Marcar todas como leídas
          </Button>
        }
      />

      <Card>
        <CardContent className="space-y-4 pt-6 max-md:px-3">
          <FilterBar>
            <div className="space-y-1.5 sm:min-w-[220px]">
              <Label htmlFor="notif-category">Categoría</Label>
              <Select
                value={category}
                onValueChange={(value) => {
                  setCategory(value);
                  goToPage(1);
                }}
              >
                <SelectTrigger id="notif-category">
                  <SelectValue placeholder="Categoría" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todas</SelectItem>
                  {NOTIFICATION_CATEGORY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:min-w-[200px]">
              <Label htmlFor="notif-read">Estado</Label>
              <Select
                value={readFilter}
                onValueChange={(value) => {
                  setReadFilter(value as ReadFilter);
                  goToPage(1);
                }}
              >
                <SelectTrigger id="notif-read">
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Leídas y no leídas</SelectItem>
                  <SelectItem value="unread">Solo no leídas</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </FilterBar>

          {isError && <p className="alert-error text-sm">{errorMessage ?? "No se pudieron cargar las notificaciones."}</p>}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Cargando notificaciones...</p>
          ) : (
            <ResponsiveDataView
              items={items}
              getKey={(n) => n.notificationId}
              empty={
                <div className="empty-state">
                  <Bell className="empty-state-icon" aria-hidden="true" />
                  <p className="empty-state-title">No hay notificaciones</p>
                  <p className="empty-state-desc">Cuando haya novedades aparecerán aquí.</p>
                </div>
              }
              renderTable={(rows) => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Notificación</TableHead>
                      <TableHead>Categoría</TableHead>
                      <TableHead>Evento</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((n) => (
                      <TableRow key={n.notificationId} className={n.isRead ? undefined : "bg-primary/5"}>
                        <TableCell className="max-w-[420px]">
                          <p className={n.isRead ? "text-sm" : "text-sm font-semibold"}>{n.title}</p>
                          <p className="break-words text-xs text-muted-foreground">{n.message}</p>
                        </TableCell>
                        <TableCell className="text-sm">{NOTIFICATION_CATEGORY_LABELS[n.category] ?? n.category}</TableCell>
                        <TableCell>
                          <StatusBadge tone={NOTIFICATION_EVENT_TONES[n.eventType] ?? "neutral"}>
                            {NOTIFICATION_EVENT_LABELS[n.eventType] ?? n.eventType}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{formatDateTime(n.createdAt)}</TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-2">
                            {!n.isRead && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => markOne.mutate(n.notificationId)}
                                disabled={markOne.isPending}
                              >
                                Marcar leída
                              </Button>
                            )}
                            {n.linkUrl && (
                              <RowAction action="view" label="Abrir" onClick={() => openNotification(n)} />
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              renderCard={(n) => (
                <RecordCard
                  tone={n.isRead ? "muted" : "primary"}
                  leading={<RecordAvatar seed={n.category} icon={Bell} />}
                  title={n.title}
                  subtitle={n.message}
                  badges={
                    <>
                      <StatusBadge tone={NOTIFICATION_EVENT_TONES[n.eventType] ?? "neutral"}>
                        {NOTIFICATION_EVENT_LABELS[n.eventType] ?? n.eventType}
                      </StatusBadge>
                      <StatusBadge tone="neutral">{NOTIFICATION_CATEGORY_LABELS[n.category] ?? n.category}</StatusBadge>
                      {!n.isRead && <StatusBadge tone="primary">Sin leer</StatusBadge>}
                    </>
                  }
                  meta={[{ label: "Fecha", value: formatDateTime(n.createdAt) }]}
                  onClick={n.linkUrl ? () => openNotification(n) : undefined}
                  actions={
                    !n.isRead ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => markOne.mutate(n.notificationId)}
                        disabled={markOne.isPending}
                      >
                        Marcar leída
                      </Button>
                    ) : undefined
                  }
                />
              )}
            />
          )}
        </CardContent>
      </Card>

      <DataPagination
        infinite={infinite}
        itemLabel="notificaciones"
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        pageSize={pageSize}
        hasPreviousPage={hasPreviousPage}
        hasNextPage={hasNextPage}
        onPageChange={goToPage}
        onPageSizeChange={setPageSize}
        disabled={isLoading}
      />
    </div>
  );
}
