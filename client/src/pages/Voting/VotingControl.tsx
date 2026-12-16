// Votaciones > Control: lista filtrable de eventos para abrir su panel de control (escritorio con tabla y paginación, móvil con tarjetas y scroll infinito).
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock, FilterX, MapPin, Search, SlidersHorizontal } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/DataPagination";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { RecordCard } from "@/components/ui/RecordCard";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { ActionIconButton } from "@/components/ui/action-icon-button";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useMobileInfiniteList, withMobileList } from "@/hooks/pagination/useMobileInfiniteList";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { formatTime } from "@/lib/clock";
import { VotingAPI } from "@/features/voting/api";
import { CONTROL_LIST_POLL_MS, useControlEventsSearch, votingKeys } from "@/features/voting/hooks";
import { EVENT_STATUS_LABEL, formatDuration, formatEventDateTime } from "@/features/voting/labels";
import type { ControlEventListItem, EventStatus } from "@/features/voting/types";
import { VotingStatusBadge } from "@/components/voting/VotingStatusBadge";

const PAGE_SIZE_OPTIONS = [10, 20, 50];
const ALL = "all";
const DEFAULT_STATUS: EventStatus = "Ready";
const STATUSES: EventStatus[] = ["Ready", "Finished", "Archived"];
const HOUR_MINUTE: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };

const ACCENT: Record<EventStatus, "success" | "info" | "muted"> = {
  Draft: "muted",
  Ready: "success",
  Finished: "info",
  Archived: "muted",
};

/** Texto del estado de la votación de un evento: "Abierta · prueba · cierra 14:35" o "Cerrada". */
const windowLabel = (e: ControlEventListItem): string =>
  e.hasOpenWindow
    ? `Abierta · ${e.openWindowIsTest ? "prueba" : "real"}${e.closesAt ? ` · cierra ${formatTime(e.closesAt, "es-EC", HOUR_MINUTE)}` : ""}`
    : "Cerrada";

function WindowBadge({ event }: { event: ControlEventListItem }) {
  const tone = event.hasOpenWindow ? (event.openWindowIsTest ? "warning" : "success") : "neutral";
  return <StatusBadge tone={tone}>{windowLabel(event)}</StatusBadge>;
}

export default function VotingControlPage() {
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();

  const [searchText, setSearchText] = useState("");
  const [status, setStatus] = useState<EventStatus | "">(DEFAULT_STATUS);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const search = useDebouncedValue(searchText.trim(), 350);
  const rangeError = from !== "" && to !== "" && from > to ? "La fecha inicial no puede ser posterior a la final." : null;
  const effectiveFrom = rangeError ? "" : from;
  const effectiveTo = rangeError ? "" : to;

  const filterKey = [...votingKeys.controlList, "list", search, status, effectiveFrom, effectiveTo];
  const mobile = useMobileInfiniteList<ControlEventListItem>({
    queryKey: filterKey,
    fetchPage: (pg, size) => VotingAPI.searchControlEvents({ search, status, from: effectiveFrom, to: effectiveTo, page: pg, pageSize: size }),
    pageSize,
    getKey: (item) => item.eventId,
  });
  const desktopQuery = useControlEventsSearch(
    { search, status, from: effectiveFrom, to: effectiveTo, page, pageSize },
    !mobile.active,
  );
  const list = withMobileList(desktopQuery, mobile);

  const paged = list.data ?? null;
  const items = paged?.items ?? [];
  const anyOpen = items.some((e) => e.hasOpenWindow);
  const hasFilters = searchText !== "" || status !== DEFAULT_STATUS || from !== "" || to !== "";
  const errorMessage = list.isError ? parseApiError(list.error, "No se pudieron cargar los eventos.") : null;

  // En móvil la lista acumulada no tiene sondeo propio: se refresca mientras algún evento visible tenga la votación abierta
  useEffect(() => {
    if (!mobile.active || !anyOpen) return undefined;
    const timer = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: filterKey });
    }, CONTROL_LIST_POLL_MS);
    return () => window.clearInterval(timer);
  }, [mobile.active, anyOpen, queryClient, search, status, effectiveFrom, effectiveTo]);

  const clearFilters = () => {
    setSearchText("");
    setStatus(DEFAULT_STATUS);
    setFrom("");
    setTo("");
    setPage(1);
  };
  const openControl = (eventId: number) => navigate(`/voting/control/${eventId}`);

  const controlAction = (e: ControlEventListItem) => (
    <ActionIconButton icon={SlidersHorizontal} label={`Controlar ${e.name}`} tone="primary" onClick={() => openControl(e.eventId)} />
  );

  return (
    <div className="container mx-auto space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Control del evento"
        description="Busque el evento y abra su control para iniciar o cerrar la votación. El conteo de votos lo ve solo la comisión en Resultados."
        icon={<SlidersHorizontal className="h-6 w-6" aria-hidden="true" />}
      />

      <Card>
        <CardContent className="space-y-4 pt-6">
          <FilterBar>
            <div className="space-y-1.5 sm:min-w-[16rem] sm:flex-1">
              <Label htmlFor="voting-control-search">Buscar por nombre o lugar</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="voting-control-search"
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
            <div className="space-y-1.5 sm:w-44">
              <Label htmlFor="voting-control-status">Estado</Label>
              <Select
                value={status === "" ? ALL : status}
                onValueChange={(v) => {
                  setStatus(v === ALL ? "" : (v as EventStatus));
                  setPage(1);
                }}
              >
                <SelectTrigger id="voting-control-status">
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
            <div className="space-y-1.5 sm:w-44">
              <Label htmlFor="voting-control-from">Desde</Label>
              <Input
                id="voting-control-from"
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="space-y-1.5 sm:w-44">
              <Label htmlFor="voting-control-to">Hasta</Label>
              <Input
                id="voting-control-to"
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Button type="button" variant="outline" onClick={clearFilters} disabled={!hasFilters}>
              <FilterX aria-hidden="true" /> Limpiar
            </Button>
          </FilterBar>
          {rangeError && (
            <p role="alert" className="alert-warning text-sm">
              {rangeError}
            </p>
          )}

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
                  {hasFilters ? "Ningún evento coincide con los filtros." : "No hay eventos en estado Listo para controlar."}
                </p>
              }
              renderTable={(rows) => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Evento</TableHead>
                      <TableHead>Lugar</TableHead>
                      <TableHead>Inicio</TableHead>
                      <TableHead>Cierre</TableHead>
                      <TableHead>Duración</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Votación</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((e) => (
                      <TableRow key={e.eventId}>
                        <TableCell className="min-w-[14rem] max-w-md break-words font-medium">{e.name}</TableCell>
                        <TableCell className="break-words">{e.location ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{formatEventDateTime(e.startsAt)}</TableCell>
                        <TableCell className="whitespace-nowrap">{formatEventDateTime(e.endsAt)}</TableCell>
                        <TableCell className="whitespace-nowrap">{formatDuration(e.durationSeconds)}</TableCell>
                        <TableCell>
                          <VotingStatusBadge status={e.status} />
                        </TableCell>
                        <TableCell>
                          <WindowBadge event={e} />
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap justify-end gap-1">{controlAction(e)}</div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              renderCard={(e) => (
                <RecordCard
                  tone={e.hasOpenWindow ? "success" : ACCENT[e.status]}
                  title={e.name}
                  subtitle={e.location ?? undefined}
                  onClick={() => openControl(e.eventId)}
                  badges={
                    <>
                      <VotingStatusBadge status={e.status} />
                      <WindowBadge event={e} />
                    </>
                  }
                  meta={[
                    { icon: CalendarDays, label: "Inicio", value: formatEventDateTime(e.startsAt) },
                    { icon: CalendarDays, label: "Cierre", value: formatEventDateTime(e.endsAt) },
                    { icon: Clock, label: "Duración", value: formatDuration(e.durationSeconds) },
                    ...(e.location ? [{ icon: MapPin, label: "Lugar", value: e.location }] : []),
                  ]}
                  actions={controlAction(e)}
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
    </div>
  );
}
