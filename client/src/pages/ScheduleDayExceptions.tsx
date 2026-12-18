// pages/ScheduleDayExceptions.tsx
// Excepciones de horario por día: un empleado trabaja un horario distinto solo en una fecha puntual.
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CalendarClock, Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionIconButton } from "@/components/ui/action-icon-button";
import { DataPagination } from "@/components/ui/DataPagination";
import { EmployeeCombobox } from "@/components/ui/EmployeeCombobox";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RecordAvatar, RecordCard } from "@/components/ui/RecordCard";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { RowAction } from "@/components/ui/row-action";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ReasonDialog } from "@/components/attendance/ReasonDialog";
import { ScheduleDayExceptionFormDialog } from "@/components/attendance/ScheduleDayExceptionFormDialog";
import { normalizeSchedule } from "@/components/scheduleChangePlans/scheduleChangePlansHelpers";
import { ACTION_PERMISSIONS } from "@/features/actionPermissions";
import { useActionPermission } from "@/hooks/useActionPermission";
import { usePaged } from "@/hooks/pagination/usePaged";
import { useToast } from "@/hooks/use-toast";
import { HorariosAPI, unwrapServerMessage } from "@/lib/api";
import { ScheduleDayExceptionsAPI } from "@/lib/api/services/attendanceControl";
import { dmy, errorText } from "@/lib/attendanceControlFormat";
import { dateRangeError } from "@/lib/dateRangeValidation";
import type { ScheduleDayException } from "@/types/attendanceControl";

const ALL = "all";
const QUERY_KEY = "schedule-day-exceptions";

export default function ScheduleDayExceptionsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { can } = useActionPermission();
  const canCreate = can(ACTION_PERMISSIONS.SCHEDULE_DAY_EXCEPTIONS_CREATE);
  const canUpdate = can(ACTION_PERMISSIONS.SCHEDULE_DAY_EXCEPTIONS_UPDATE);

  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("active");

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ScheduleDayException | null>(null);
  const [annulTarget, setAnnulTarget] = useState<ScheduleDayException | null>(null);
  const [annulError, setAnnulError] = useState<string | null>(null);

  const { data: schedulesResponse } = useQuery({
    queryKey: ["schedules"],
    queryFn: () => HorariosAPI.list(),
    staleTime: 5 * 60_000,
  });
  const scheduleNames = useMemo(() => {
    const map = new Map<number, string>();
    if (schedulesResponse?.status === "success" && Array.isArray(schedulesResponse.data)) {
      schedulesResponse.data.map(normalizeSchedule).forEach((s) => map.set(s.scheduleId, s.name));
    }
    return map;
  }, [schedulesResponse]);

  const rangeError = dateRangeError(from, to, { fromLabel: "Desde", toLabel: "Hasta" });

  const filters = useMemo(
    () => ({
      employeeId: employeeId ?? undefined,
      from: rangeError ? undefined : from || undefined,
      to: rangeError ? undefined : to || undefined,
      isActive: activeFilter === ALL ? undefined : activeFilter === "active",
    }),
    [employeeId, from, to, activeFilter, rangeError]
  );

  const {
    items,
    isLoading,
    isError,
    errorMessage,
    page,
    pageSize,
    totalCount,
    totalPages,
    hasPreviousPage,
    hasNextPage,
    goToPage,
    setPageSize,
    infinite,
  } = usePaged<ScheduleDayException>({
    queryKey: [QUERY_KEY, "list", filters],
    queryFn: (params) => ScheduleDayExceptionsAPI.list({ ...filters, page: params.page, pageSize: params.pageSize }),
    initialPageSize: 20,
  });

  const changeFilter = (apply: () => void) => {
    apply();
    goToPage(1);
  };

  const annulMutation = useMutation({
    mutationFn: async (input: { id: number; reason: string }) =>
      unwrapServerMessage(await ScheduleDayExceptionsAPI.annul(input.id, input.reason)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: "Excepción anulada" });
      setAnnulTarget(null);
    },
    onError: (error: unknown) => setAnnulError(errorText(error)),
  });

  const scheduleText = (e: ScheduleDayException) => {
    if (e.employeeSpecialScheduleId) return `Horario especial #${e.employeeSpecialScheduleId}`;
    if (e.scheduleId) return scheduleNames.get(e.scheduleId) ?? `Horario #${e.scheduleId}`;
    return "—";
  };

  const openCreate = () => {
    setEditTarget(null);
    setFormOpen(true);
  };
  const openEdit = (e: ScheduleDayException) => {
    setEditTarget(e);
    setFormOpen(true);
  };
  const openAnnul = (e: ScheduleDayException) => {
    setAnnulError(null);
    setAnnulTarget(e);
  };

  const renderActions = (e: ScheduleDayException, touch: boolean) =>
    canUpdate && e.isActive ? (
      <>
        <RowAction action="edit" touch={touch} onClick={() => openEdit(e)} />
        <ActionIconButton icon={Ban} label="Anular" tone="destructive" touch={touch} onClick={() => openAnnul(e)} />
      </>
    ) : null;

  return (
    <div className="container mx-auto space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Excepciones de horario"
        description="Horario distinto para un empleado en un día puntual, sin cambiar su horario habitual."
        icon={<CalendarClock className="h-6 w-6 text-primary" aria-hidden="true" />}
        actions={
          canCreate ? (
            <Button type="button" onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Nueva excepción
            </Button>
          ) : undefined
        }
      />

      <div className="alert-info space-y-2 rounded-md border p-4 text-sm">
        <p className="font-medium">¿Cuándo usar una excepción de horario?</p>
        <p>
          Cuando una persona debe trabajar <strong>en otro horario un día concreto</strong>. Ese día la asistencia se
          calcula contra el horario de la excepción, no contra el habitual; el resto de días no cambia.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Un sábado trabaja de 08:00 a 13:00 por un evento, aunque normalmente no trabaja ese día.</li>
          <li>Un día cubre el turno de la tarde (14:00 a 22:00) en lugar de su jornada de 08:00 a 17:00.</li>
        </ul>
        <p className="font-medium">No la use para:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Excusar un atraso, una picada olvidada o una falta: eso es una <strong>justificación</strong> (de picada,
            de horas o de día). El horario sigue siendo el mismo y solo se perdona lo que faltó.
          </li>
          <li>
            Permisos que se repiten por meses, como lactancia o cuidado del recién nacido: eso es una{" "}
            <strong>regla de asistencia</strong>.
          </li>
          <li>Cambios de horario de varias semanas o permanentes: use la asignación de horario.</li>
        </ul>
      </div>

      <Card className="max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader>
          <CardTitle>Excepciones registradas</CardTitle>
          <CardDescription>{totalCount} en total</CardDescription>
          <FilterBar className="pt-2">
            <div className="space-y-1 sm:min-w-[260px]">
              <Label>Empleado</Label>
              <EmployeeCombobox
                value={employeeId}
                onSelect={(id) => changeFilter(() => setEmployeeId(id))}
                placeholder="Todos los empleados"
              />
            </div>
            <div className="space-y-1 sm:w-40">
              <Label htmlFor="exc-from">Desde</Label>
              <Input id="exc-from" type="date" value={from} onChange={(e) => changeFilter(() => setFrom(e.target.value))} />
            </div>
            <div className="space-y-1 sm:w-40">
              <Label htmlFor="exc-to">Hasta</Label>
              <Input id="exc-to" type="date" value={to} min={from || undefined} onChange={(e) => changeFilter(() => setTo(e.target.value))} />
            </div>
            <div className="space-y-1 sm:w-40">
              <Label htmlFor="exc-state">Estado</Label>
              <Select value={activeFilter} onValueChange={(v) => changeFilter(() => setActiveFilter(v))}>
                <SelectTrigger id="exc-state">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Vigentes</SelectItem>
                  <SelectItem value="annulled">Anuladas</SelectItem>
                  <SelectItem value={ALL}>Todas</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </FilterBar>
          {rangeError && (
            <p role="alert" className="text-xs text-destructive">
              {rangeError}
            </p>
          )}
        </CardHeader>

        <CardContent className="max-md:p-0">
          {isError ? (
            <div className="alert-error rounded-md border p-3 text-sm" role="alert">
              {errorMessage || "No se pudieron cargar las excepciones."}
            </div>
          ) : (
            <ResponsiveDataView
              items={items}
              getKey={(e) => e.exceptionId}
              empty={
                isLoading ? null : (
                  <div className="empty-state">
                    <CalendarClock className="empty-state-icon" aria-hidden="true" />
                    <p className="empty-state-title">No hay excepciones de horario con esos filtros.</p>
                  </div>
                )
              }
              renderCard={(e) => (
                <RecordCard
                  tone={e.isActive ? "primary" : "muted"}
                  dimmed={!e.isActive}
                  leading={<RecordAvatar name={e.employeeName} seed={e.employeeIdCard || String(e.employeeId)} />}
                  title={<span className="break-words">{e.employeeName ?? `Empleado ${e.employeeId}`}</span>}
                  subtitle={dmy(e.workDate)}
                  badges={<StatusBadge tone={e.isActive ? "success" : "danger"}>{e.isActive ? "Vigente" : "Anulada"}</StatusBadge>}
                  meta={[
                    { label: "Horario", value: scheduleText(e) },
                    { label: "Motivo", value: e.reason },
                    { label: "Documento", value: e.documentReference ?? "—" },
                  ]}
                  actions={renderActions(e, true)}
                />
              )}
              renderTable={() => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Empleado</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Horario</TableHead>
                      <TableHead>Motivo</TableHead>
                      <TableHead>Documento</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((e) => (
                      <TableRow key={e.exceptionId}>
                        <TableCell>
                          <div className="font-medium">{e.employeeName ?? `Empleado ${e.employeeId}`}</div>
                          <div className="text-xs text-muted-foreground">{e.employeeIdCard}</div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{dmy(e.workDate)}</TableCell>
                        <TableCell>{scheduleText(e)}</TableCell>
                        <TableCell className="max-w-xs break-words">{e.reason}</TableCell>
                        <TableCell>{e.documentReference ?? "—"}</TableCell>
                        <TableCell>
                          <StatusBadge tone={e.isActive ? "success" : "danger"}>{e.isActive ? "Vigente" : "Anulada"}</StatusBadge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">{renderActions(e, false)}</div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            />
          )}

          <DataPagination
            infinite={infinite}
            itemLabel="excepciones"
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
        </CardContent>
      </Card>

      <ScheduleDayExceptionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        exception={editTarget}
        scheduleLabel={editTarget?.scheduleId ? scheduleNames.get(editTarget.scheduleId) : null}
      />

      <ReasonDialog
        open={annulTarget !== null}
        onOpenChange={(open) => !open && setAnnulTarget(null)}
        title="Anular excepción"
        description="El empleado volverá a su horario habitual ese día. La excepción queda registrada como anulada."
        confirmLabel="Anular"
        pending={annulMutation.isPending}
        errorMessage={annulError}
        onConfirm={({ reason }) => annulTarget && annulMutation.mutate({ id: annulTarget.exceptionId, reason })}
      />
    </div>
  );
}
