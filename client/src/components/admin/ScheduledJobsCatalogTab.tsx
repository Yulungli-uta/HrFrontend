// src/components/admin/ScheduledJobsCatalogTab.tsx
// Listado de tareas programadas: estado, horario, próxima/última ejecución. El detalle (configuración, ejecuciones y cambios)
// se abre con la flecha de la fila; la ejecución manual pide confirmación.
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Loader2, Search } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DataPagination } from "@/components/ui/DataPagination";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RecordAvatar, RecordCard } from "@/components/ui/RecordCard";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { RowAction } from "@/components/ui/row-action";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MANUAL_FORM_JOBS } from "@/components/admin/ScheduledJobManualRunPanel";
import ScheduledJobEditDialog from "@/components/admin/ScheduledJobEditDialog";
import ScheduledJobManualRunDialog from "@/components/admin/ScheduledJobManualRunDialog";
import ScheduledJobRunsDialog from "@/components/admin/ScheduledJobRunsDialog";
import { JOBS_QUERY_KEY as QUERY_KEY, RUN_STATUS as STATUS } from "@/components/admin/scheduledJobsShared";
import { useClientInfiniteSlice } from "@/hooks/pagination/useClientInfiniteSlice";
import { useToast } from "@/hooks/use-toast";
import { ScheduledJobsAPI } from "@/lib/api";
import type { ScheduledJobInfo } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";
import { parseApiError } from "@/lib/error-handling";

const ALL = "ALL";
const DEFAULT_PAGE_SIZE = 10;

function formatDuration(ms?: number | null): string {
  if (ms == null) return "";
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

function accentFor(job: ScheduledJobInfo): "success" | "warning" | "danger" | "muted" {
  if (!job.isEnabled) return "muted";
  if (job.consecutiveFailures > 0 || job.lastRunStatus === "Failed") return "danger";
  return "success";
}

export default function ScheduledJobsCatalogTab() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<ScheduledJobInfo | null>(null);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [runsKey, setRunsKey] = useState<string | null>(null);
  const [manualKey, setManualKey] = useState<string | null>(null);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => ScheduledJobsAPI.list(),
  });
  const jobs = useMemo(() => (data?.status === "success" ? data.data : []), [data]);
  const byKey = (key: string | null) => jobs.find((j) => j.key === key) ?? null;

  // Filtros y paginación en memoria (el catálogo es pequeño y ya viene completo).
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(ALL);
  const [stateFilter, setStateFilter] = useState(ALL);
  const [modeFilter, setModeFilter] = useState(ALL);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const categories = useMemo(() => Array.from(new Set(jobs.map((j) => j.category))).sort(), [jobs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((j) => {
      if (q && !`${j.name} ${j.description} ${j.key}`.toLowerCase().includes(q)) return false;
      if (category !== ALL && j.category !== category) return false;
      if (stateFilter === "active" && !j.isEnabled) return false;
      if (stateFilter === "inactive" && j.isEnabled) return false;
      if (stateFilter === "failing" && !(j.consecutiveFailures > 0 || j.lastRunStatus === "Failed")) return false;
      if (modeFilter !== ALL && (j.mode ?? "NONE") !== modeFilter) return false;
      return true;
    });
  }, [jobs, search, category, stateFilter, modeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const { visibleItems, infinite } = useClientInfiniteSlice(filtered, { page: currentPage, setPage, pageSize });
  const hasFilters = search.trim() !== "" || category !== ALL || stateFilter !== ALL || modeFilter !== ALL;
  const clearFilters = () => {
    setSearch("");
    setCategory(ALL);
    setStateFilter(ALL);
    setModeFilter(ALL);
    setPage(1);
  };

  const runMutation = useMutation({
    mutationFn: (key: string) => ScheduledJobsAPI.runByKey(key),
    onSuccess: (res) => {
      if (res.status === "success") {
        toast({ title: "Trabajo iniciado", description: res.data.message });
        // La ejecución es en segundo plano: se vuelve a leer el catálogo para ver la corrida en el registro.
        window.setTimeout(() => queryClient.invalidateQueries({ queryKey: QUERY_KEY }), 4000);
      } else {
        toast({ title: "No se pudo ejecutar", description: parseApiError(res.error).message, variant: "destructive" });
      }
    },
    onError: (err) => toast({ title: "No se pudo ejecutar", description: parseApiError(err).message, variant: "destructive" }),
  });

  const actions = (job: ScheduledJobInfo) => (
    <>
      {MANUAL_FORM_JOBS.has(job.key) ? (
        // Pide datos (rango, período, persona): se ejecuta desde su propio formulario.
        <RowAction action="run" label="Ejecutar (abre el formulario)" onClick={() => setManualKey(job.key)} />
      ) : (
        <RowAction
          action="run"
          label={job.canRunManually ? "Ejecutar ahora" : job.manualNote ?? "No se puede ejecutar ahora"}
          disabled={!job.canRunManually || runMutation.isPending}
          onClick={() => setPending(job)}
        />
      )}
      <RowAction action="edit" label={`Editar ${job.name}`} onClick={() => setEditKey(job.key)} />
      <RowAction action="history" label={`Ver ejecuciones de ${job.name}`} onClick={() => setRunsKey(job.key)} />
    </>
  );

  const lastRun = (job: ScheduledJobInfo) => {
    if (!job.lastRunAt) return <span className="text-muted-foreground">Sin ejecuciones</span>;
    const st = job.lastRunStatus ? STATUS[job.lastRunStatus] ?? { label: job.lastRunStatus, tone: "neutral" as StatusTone } : null;
    return (
      <div className="space-y-1">
        <div>{formatDateTime(job.lastRunAt)}</div>
        <div className="flex flex-wrap items-center gap-1">
          {st && <StatusBadge tone={st.tone}>{st.label}</StatusBadge>}
          <span className="text-xs text-muted-foreground">{formatDuration(job.lastDurationMs)}</span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Tareas programadas del sistema. Use los iconos de cada fila: ejecutar, editar (horario, activa/inactiva, aviso por correo y cambios) y ver sus ejecuciones.
          Las que están en modo Simulación solo informan lo que harían y no guardan datos.
        </p>
        <RowAction action="refresh" onClick={() => refetch()} spinning={isFetching} />
      </div>

      <FilterBar>
        <div className="space-y-1 sm:min-w-[16rem] sm:flex-1">
          <Label htmlFor="jobs-search">Buscar</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input id="jobs-search" className="pl-8" placeholder="Nombre o descripción de la tarea" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
        </div>
        <div className="space-y-1 sm:min-w-[11rem]">
          <Label>Categoría</Label>
          <Select value={category} onValueChange={(v) => { setCategory(v); setPage(1); }}>
            <SelectTrigger aria-label="Filtrar por categoría"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todas</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1 sm:min-w-[11rem]">
          <Label>Estado</Label>
          <Select value={stateFilter} onValueChange={(v) => { setStateFilter(v); setPage(1); }}>
            <SelectTrigger aria-label="Filtrar por estado"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              <SelectItem value="active">Activas</SelectItem>
              <SelectItem value="inactive">Inactivas</SelectItem>
              <SelectItem value="failing">Con fallos</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1 sm:min-w-[10rem]">
          <Label>Modo</Label>
          <Select value={modeFilter} onValueChange={(v) => { setModeFilter(v); setPage(1); }}>
            <SelectTrigger aria-label="Filtrar por modo"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              <SelectItem value="ON">Real (guarda datos)</SelectItem>
              <SelectItem value="OFF">Simulación (no guarda)</SelectItem>
              <SelectItem value="NONE">Sin modo</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {hasFilters && (
          <Button variant="ghost" onClick={clearFilters}>
            Limpiar
          </Button>
        )}
      </FilterBar>

      {isLoading ? (
        <div className="flex items-center gap-2 py-6 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
        </div>
      ) : isError || data?.status === "error" ? (
        <div className="py-6 text-center text-destructive">No se pudo cargar el listado de tareas.</div>
      ) : (
        <ResponsiveDataView
          items={visibleItems}
          getKey={(j) => j.key}
          empty={<p className="py-8 text-center text-muted-foreground">{hasFilters ? "No hay tareas con esos filtros." : "No hay tareas programadas configuradas."}</p>}
          renderCard={(job) => (
            <RecordCard
              tone={accentFor(job)}
              dimmed={!job.isEnabled}
              leading={<RecordAvatar name={job.name} seed={job.key} icon={CalendarClock} />}
              title={job.name}
              subtitle={`${job.category} · ${job.schedule}`}
              onClick={() => setEditKey(job.key)}
              badges={
                <>
                  <StatusBadge tone={job.isEnabled ? "success" : "neutral"}>{job.isEnabled ? "Activa" : "Inactiva"}</StatusBadge>
                  {job.mode && <StatusBadge tone={job.mode === "ON" ? "success" : "neutral"}>{job.mode === "ON" ? "Modo real" : "Modo simulación"}</StatusBadge>}
                  {job.consecutiveFailures > 0 && <StatusBadge tone="danger">{job.consecutiveFailures} fallo(s) seguido(s)</StatusBadge>}
                </>
              }
              meta={[
                { label: "Próxima", value: job.nextRunAt ? formatDateTime(job.nextRunAt) : "—" },
                { label: "Última", value: job.lastRunAt ? formatDateTime(job.lastRunAt) : "Sin ejecuciones" },
              ]}
              actions={actions(job)}
            />
          )}
          renderTable={(rows) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tarea</TableHead>
                  <TableHead>Horario</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Modo</TableHead>
                  <TableHead title="Fecha de la siguiente ejecución automática, según el horario. Se cambia editando el horario.">Próxima ejecución</TableHead>
                  <TableHead>Última ejecución</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((job) => (
                  <TableRow key={job.key} className={job.isEnabled ? undefined : "opacity-60"}>
                    <TableCell className="max-w-[340px]">
                      <div className="font-medium">{job.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {job.category} · {job.description}
                      </div>
                    </TableCell>
                    <TableCell>{job.schedule}</TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge tone={job.isEnabled ? "success" : "neutral"}>{job.isEnabled ? "Activa" : "Inactiva"}</StatusBadge>
                        {job.consecutiveFailures > 0 && <StatusBadge tone="danger">{job.consecutiveFailures} fallo(s) seguido(s)</StatusBadge>}
                      </div>
                    </TableCell>
                    <TableCell>{job.mode ? <StatusBadge tone={job.mode === "ON" ? "success" : "neutral"}>{job.mode === "ON" ? "Real" : "Simulación"}</StatusBadge> : "—"}</TableCell>
                    <TableCell>{job.nextRunAt ? formatDateTime(job.nextRunAt) : "—"}</TableCell>
                    <TableCell>{lastRun(job)}</TableCell>
                    <TableCell className="whitespace-nowrap text-right">{actions(job)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        />
      )}

      {!isLoading && filtered.length > 0 && (
        <DataPagination
          infinite={infinite}
          itemLabel="tareas"
          page={currentPage}
          totalPages={totalPages}
          totalCount={filtered.length}
          pageSize={pageSize}
          hasPreviousPage={currentPage > 1}
          hasNextPage={currentPage < totalPages}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          pageSizeOptions={[5, 10, 20]}
        />
      )}

      <ScheduledJobEditDialog job={byKey(editKey)} onClose={() => setEditKey(null)} />
      <ScheduledJobRunsDialog job={byKey(runsKey)} onClose={() => setRunsKey(null)} />
      <ScheduledJobManualRunDialog job={byKey(manualKey)} onClose={() => setManualKey(null)} />

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Ejecutar «{pending?.name}» ahora?</AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.description} Se ejecuta en segundo plano sobre los datos reales y queda registrado.
              {pending?.mode === "OFF" ? " Está en modo Simulación: solo informa lo que haría y no guarda datos." : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pending) runMutation.mutate(pending.key);
                setPending(null);
              }}
            >
              Ejecutar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
