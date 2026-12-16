// Votaciones > Participantes: datos del participante de un evento (sin votos ni hora de envío), con búsqueda y exportación a Excel.
import { useState } from "react";
import { Link, useSearchParams } from "wouter";
import { ArrowLeft, FileSpreadsheet, FilterX, Loader2, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/DataPagination";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { RecordCard } from "@/components/ui/RecordCard";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useMobileInfiniteList, withMobileList } from "@/hooks/pagination/useMobileInfiniteList";
import { downloadBlob } from "@/lib/api";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { VotingAPI } from "@/features/voting/api";
import { useExportParticipants, useParticipantsQuery, useResultEvents, votingKeys } from "@/features/voting/hooks";
import type { ParticipantColumn, ParticipantRow, ResultsScope } from "@/features/voting/types";

const PAGE_SIZE_OPTIONS = [20, 50, 100];

/** Fila para móvil: lleva las columnas para poder pintarse sola al acumular páginas. */
interface MobileParticipant extends ParticipantRow {
  columns: ParticipantColumn[];
}

export default function VotingParticipantsPage({ id }: { id?: string }) {
  const eventId = Number(id);
  const validId = Number.isInteger(eventId) && eventId > 0;
  const { toast } = useToast();
  const [params] = useSearchParams();

  const [searchText, setSearchText] = useState("");
  const [scope, setScope] = useState<ResultsScope>(params.get("scope") === "test" ? "test" : "real");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const search = useDebouncedValue(searchText.trim(), 350);
  const events = useResultEvents();
  const eventName = events.data?.find((e) => e.eventId === eventId)?.name;
  const exporter = useExportParticipants();

  const mobile = useMobileInfiniteList<MobileParticipant>({
    queryKey: [...votingKeys.participants(eventId, scope), search],
    fetchPage: async (pg, size) => {
      const result = await VotingAPI.getParticipants(eventId, scope, search, pg, size);
      return {
        items: result.items.map((item) => ({ ...item, columns: result.columns })),
        page: result.page,
        pageSize: result.pageSize,
        totalCount: result.total,
      };
    },
    pageSize,
    enabled: validId,
    getKey: () => undefined,
  });
  const desktopQuery = useParticipantsQuery(validId ? eventId : null, scope, search, page, pageSize, !mobile.active);

  const desktopData = desktopQuery.data ?? null;
  const columns = desktopData?.columns ?? [];
  const desktopPaged = desktopData
    ? {
        items: desktopData.items,
        page: desktopData.page,
        pageSize: desktopData.pageSize,
        totalCount: desktopData.total,
        totalPages: Math.max(1, Math.ceil(desktopData.total / Math.max(1, desktopData.pageSize))),
        hasPreviousPage: desktopData.page > 1,
        hasNextPage: desktopData.page * desktopData.pageSize < desktopData.total,
      }
    : null;
  const list = withMobileList({ ...desktopQuery, data: desktopPaged }, mobile);
  const paged = list.data ?? null;
  const items = (paged?.items ?? []) as (ParticipantRow | MobileParticipant)[];
  const hasFilters = searchText !== "";
  const errorMessage = list.isError ? parseApiError(list.error, "No se pudieron cargar los participantes.") : null;

  const download = () => {
    exporter.mutate(
      { eventId, scope },
      {
        onSuccess: (blob) => downloadBlob(blob, `participantes-votacion-${eventId}-${scope === "real" ? "real" : "prueba"}.xlsx`),
        onError: (error) =>
          toast({ title: "No se pudo descargar el Excel", description: parseApiError(error, "Intente de nuevo más tarde."), variant: "destructive" }),
      }
    );
  };

  const valueOf = (row: ParticipantRow, questionId: number) => row.values[String(questionId)] ?? "—";

  if (!validId) {
    return (
      <div className="container mx-auto p-4 sm:p-6">
        <p role="alert" className="alert-error text-sm">El evento indicado no es válido.</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Participantes"
        description={eventName ? `${eventName}. Solo datos del participante: nunca se muestra qué votó.` : "Solo datos del participante: nunca se muestra qué votó."}
        icon={<Users className="h-6 w-6" aria-hidden="true" />}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/voting/results">
                <ArrowLeft aria-hidden="true" /> Volver
              </Link>
            </Button>
            <Button variant="outline" onClick={download} disabled={exporter.isPending}>
              {exporter.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileSpreadsheet aria-hidden="true" />}
              Exportar Excel
            </Button>
          </>
        }
      />

      <Card>
        <CardContent className="space-y-4 pt-6">
          <FilterBar>
            <div className="space-y-1.5 sm:min-w-[16rem] sm:flex-1">
              <Label htmlFor="voting-participants-search">Buscar</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="voting-participants-search"
                  className="pl-9"
                  placeholder="Cédula, nombre, correo…"
                  value={searchText}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
            <div className="space-y-1.5 sm:w-52">
              <Label htmlFor="voting-participants-scope">Alcance</Label>
              <Select
                value={scope}
                onValueChange={(v) => {
                  setScope(v as ResultsScope);
                  setPage(1);
                }}
              >
                <SelectTrigger id="voting-participants-scope">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="real">Votación real</SelectItem>
                  <SelectItem value="test">Votación de prueba</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSearchText("");
                setPage(1);
              }}
              disabled={!hasFilters}
            >
              <FilterX aria-hidden="true" /> Limpiar
            </Button>
          </FilterBar>

          {scope === "test" && <p role="status" className="alert-warning text-sm">Está viendo participantes de PRUEBA.</p>}

          {list.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : errorMessage ? (
            <p role="alert" className="alert-error text-sm">{errorMessage}</p>
          ) : (
            <ResponsiveDataView
              items={items}
              getKey={(_, index) => index}
              empty={
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {hasFilters ? "Ningún participante coincide con la búsqueda." : "Aún no hay participantes registrados en este alcance."}
                </p>
              }
              renderTable={(rows) => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      {columns.map((c) => (
                        <TableHead key={c.questionId}>{c.text}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row, index) => (
                      <TableRow key={index}>
                        {columns.map((c) => (
                          <TableCell key={c.questionId} className="break-words">{valueOf(row, c.questionId)}</TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              renderCard={(row) => {
                const cols = "columns" in row ? row.columns : columns;
                const [first, ...rest] = cols;
                return (
                  <RecordCard
                    tone="primary"
                    title={first ? valueOf(row, first.questionId) : "—"}
                    meta={rest.map((c) => ({ label: c.text, value: valueOf(row, c.questionId) }))}
                  />
                );
              }}
            />
          )}

          {paged && paged.totalCount > 0 && (
            <DataPagination
              infinite={mobile.infinite}
              itemLabel="participantes"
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
