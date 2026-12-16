// Votaciones > Eventos: lista paginada de eventos (escritorio con paginación, móvil con tarjetas y scroll infinito).
import { useState } from "react";
import { useLocation } from "wouter";
import { CalendarDays, FilterX, ListChecks, Plus, QrCode, Search, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/DataPagination";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { RecordCard } from "@/components/ui/RecordCard";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { ActionIconButton } from "@/components/ui/action-icon-button";
import { RowAction } from "@/components/ui/row-action";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useMobileInfiniteList, withMobileList } from "@/hooks/pagination/useMobileInfiniteList";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { VotingAPI } from "@/features/voting/api";
import { useDeleteEvent, useVotingEventsQuery, votingKeys } from "@/features/voting/hooks";
import { EVENT_STATUS_LABEL, formatEventDateTime } from "@/features/voting/labels";
import type { EventListItem, EventStatus } from "@/features/voting/types";
import { ConfirmActionDialog } from "@/components/voting/ConfirmActionDialog";
import { EventFormDialog } from "@/components/voting/EventFormDialog";
import { VotingStatusBadge } from "@/components/voting/VotingStatusBadge";

const PAGE_SIZE_OPTIONS = [10, 20, 50];
const ALL = "all";
const STATUSES = Object.keys(EVENT_STATUS_LABEL) as EventStatus[];

const ACCENT: Record<EventStatus, "success" | "info" | "muted"> = {
  Draft: "muted",
  Ready: "success",
  Finished: "info",
  Archived: "muted",
};

export default function VotingEventsPage() {
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const [searchText, setSearchText] = useState("");
  const [status, setStatus] = useState<EventStatus | "">("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [toDelete, setToDelete] = useState<EventListItem | null>(null);

  const search = useDebouncedValue(searchText.trim(), 350);
  const remove = useDeleteEvent();

  const filterKey = [...votingKeys.events, "list", search, status];
  const mobile = useMobileInfiniteList<EventListItem>({
    queryKey: filterKey,
    fetchPage: (pg, size) => VotingAPI.listEvents({ search, status, page: pg, pageSize: size }),
    pageSize,
    getKey: (item) => item.eventId,
  });
  const desktopQuery = useVotingEventsQuery({ search, status, page, pageSize }, !mobile.active);
  const list = withMobileList(desktopQuery, mobile);

  const paged = list.data ?? null;
  const items = paged?.items ?? [];
  const hasFilters = searchText !== "" || status !== "";
  const errorMessage = list.isError ? parseApiError(list.error, "No se pudieron cargar los eventos.") : null;

  const clearFilters = () => {
    setSearchText("");
    setStatus("");
    setPage(1);
  };
  const openDetail = (eventId: number) => navigate(`/voting/events/${eventId}`);
  const openEdit = (eventId: number) => {
    setEditingId(eventId);
    setFormOpen(true);
  };
  const openNew = () => {
    setEditingId(null);
    setFormOpen(true);
  };

  const confirmDelete = () => {
    if (!toDelete) return;
    remove.mutate(toDelete.eventId, {
      onSuccess: () => {
        toast({ title: "Evento eliminado" });
        setToDelete(null);
      },
      onError: (error) => {
        toast({ title: "No se pudo eliminar", description: parseApiError(error, "Intente de nuevo más tarde."), variant: "destructive" });
        setToDelete(null);
      },
    });
  };

  const rowActions = (e: EventListItem) => (
    <>
      <ActionIconButton icon={ListChecks} label="Preguntas y opciones" tone="primary" onClick={() => openDetail(e.eventId)} />
      <RowAction action="view" label="Abrir evento" onClick={() => openDetail(e.eventId)} />
      <ActionIconButton icon={QrCode} label="Generar QR" tone="primary" onClick={() => navigate(`/voting/events/${e.eventId}/qr`)} />
      <RowAction action="edit" label="Editar evento" onClick={() => openEdit(e.eventId)} />
      <RowAction
        action="delete"
        label={e.hasRealSubmissions ? "No se puede eliminar: tiene envíos reales" : "Eliminar evento"}
        disabled={e.hasRealSubmissions}
        onClick={() => setToDelete(e)}
      />
    </>
  );

  return (
    <div className="container mx-auto space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Eventos de votación"
        description="Configure eventos, preguntas y opciones. La votación se abre desde Control."
        icon={<Vote className="h-6 w-6" aria-hidden="true" />}
        actions={
          <Button onClick={openNew}>
            <Plus aria-hidden="true" /> Nuevo evento
          </Button>
        }
      />

      <Card>
        <CardContent className="space-y-4 pt-6">
          <FilterBar>
            <div className="space-y-1.5 sm:min-w-[16rem] sm:flex-1">
              <Label htmlFor="voting-filter-search">Buscar por nombre</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="voting-filter-search"
                  className="pl-9"
                  placeholder="Buscar…"
                  value={searchText}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
            <div className="space-y-1.5 sm:w-52">
              <Label htmlFor="voting-filter-status">Estado</Label>
              <Select
                value={status === "" ? ALL : status}
                onValueChange={(v) => {
                  setStatus(v === ALL ? "" : (v as EventStatus));
                  setPage(1);
                }}
              >
                <SelectTrigger id="voting-filter-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos</SelectItem>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {EVENT_STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="button" variant="outline" onClick={clearFilters} disabled={!hasFilters}>
              <FilterX aria-hidden="true" /> Limpiar
            </Button>
          </FilterBar>

          {list.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : errorMessage ? (
            <p role="alert" className="alert-error text-sm">
              {errorMessage}
            </p>
          ) : (
            <ResponsiveDataView
              items={items}
              getKey={(e) => e.eventId}
              empty={
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {hasFilters ? "Ningún evento coincide con los filtros." : "Aún no hay eventos. Cree el primero con «Nuevo evento»."}
                </p>
              }
              renderTable={(rows) => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Evento</TableHead>
                      <TableHead>Inicio</TableHead>
                      <TableHead>Cierre</TableHead>
                      <TableHead>Lugar</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Preguntas</TableHead>
                      <TableHead>Datos</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((e) => (
                      <TableRow key={e.eventId}>
                        <TableCell className="min-w-[14rem] max-w-md break-words font-medium">{e.name}</TableCell>
                        <TableCell className="whitespace-nowrap">{formatEventDateTime(e.startsAt)}</TableCell>
                        <TableCell className="whitespace-nowrap">{formatEventDateTime(e.endsAt)}</TableCell>
                        <TableCell className="break-words">{e.location ?? "—"}</TableCell>
                        <TableCell>
                          <VotingStatusBadge status={e.status} />
                        </TableCell>
                        <TableCell>
                          <Button variant="link" className="h-auto p-0" onClick={() => openDetail(e.eventId)}>
                            {e.questionCount === 0 ? "Agregar preguntas" : `${e.questionCount} · Ver preguntas`}
                          </Button>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {e.hasRealSubmissions && <StatusBadge tone="danger">Envíos reales</StatusBadge>}
                            {e.hasTestData && <StatusBadge tone="warning">Pruebas</StatusBadge>}
                            {!e.hasRealSubmissions && !e.hasTestData && "—"}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap justify-end gap-1">{rowActions(e)}</div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              renderCard={(e) => (
                <RecordCard
                  tone={ACCENT[e.status]}
                  title={e.name}
                  subtitle={e.location ?? undefined}
                  onClick={() => openDetail(e.eventId)}
                  badges={
                    <>
                      <VotingStatusBadge status={e.status} />
                      {e.hasRealSubmissions && <StatusBadge tone="danger">Envíos reales</StatusBadge>}
                      {e.hasTestData && <StatusBadge tone="warning">Pruebas</StatusBadge>}
                    </>
                  }
                  meta={[
                    { icon: CalendarDays, label: "Inicio", value: formatEventDateTime(e.startsAt) },
                    { icon: CalendarDays, label: "Cierre", value: formatEventDateTime(e.endsAt) },
                    { icon: ListChecks, label: "Preguntas", value: String(e.questionCount) },
                  ]}
                  actions={rowActions(e)}
                />
              )}
            />
          )}

          {paged && paged.totalCount > 0 && (
            <DataPagination
              infinite={mobile.infinite}
              itemLabel="eventos"
              page={paged.page}
              totalPages={paged.totalPages}
              totalCount={paged.totalCount}
              pageSize={paged.pageSize}
              hasPreviousPage={paged.hasPreviousPage}
              hasNextPage={paged.hasNextPage}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
            />
          )}
        </CardContent>
      </Card>

      <EventFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        eventId={editingId}
        onSaved={(saved) => {
          if (editingId === null) openDetail(saved.eventId);
        }}
      />

      <ConfirmActionDialog
        open={toDelete !== null}
        title="¿Eliminar el evento?"
        description={`Se eliminará «${toDelete?.name ?? ""}» con sus preguntas y opciones. Solo es posible si no hay envíos reales.`}
        confirmLabel="Eliminar"
        busy={remove.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
