// pages/AttendancePeriods.tsx
// Cierre mensual de asistencia: lista de meses con estado, fecha de cierre y pendientes; cerrar y reabrir.
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Lock, Unlock } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionIconButton } from "@/components/ui/action-icon-button";
import { DataPagination } from "@/components/ui/DataPagination";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RecordCard } from "@/components/ui/RecordCard";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { RowAction } from "@/components/ui/row-action";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AttendancePeriodDetailDialog } from "@/components/attendance/AttendancePeriodDetailDialog";
import { ConfirmActionDialog } from "@/components/attendance/ConfirmActionDialog";
import { ReasonDialog } from "@/components/attendance/ReasonDialog";
import { ACTION_PERMISSIONS } from "@/features/actionPermissions";
import { useActionPermission } from "@/hooks/useActionPermission";
import { usePaged } from "@/hooks/pagination/usePaged";
import { useToast } from "@/hooks/use-toast";
import { unwrapServerMessage } from "@/lib/api";
import { AttendancePeriodsAPI } from "@/lib/api/services/attendanceControl";
import { MONTH_NAMES, dmy, dmyHm, errorText } from "@/lib/attendanceControlFormat";
import { todayEcuador } from "@/lib/clock";
import type { AttendancePeriod } from "@/types/attendanceControl";

const ALL = "all";
const QUERY_KEY = "attendance-periods";

type PeriodRef = { year: number; month: number };

export default function AttendancePeriodsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { can } = useActionPermission();
  const canClose = can(ACTION_PERMISSIONS.ATTENDANCE_PERIODS_APPROVE);
  const canReopen = can(ACTION_PERMISSIONS.ATTENDANCE_PERIODS_MANAGE);

  const currentYear = Number(todayEcuador().slice(0, 4));
  const [yearFilter, setYearFilter] = useState<string>(String(currentYear));
  const [statusFilter, setStatusFilter] = useState<string>(ALL);
  const [lookupMonth, setLookupMonth] = useState<string>(String(Number(todayEcuador().slice(5, 7))));

  const [detail, setDetail] = useState<PeriodRef | null>(null);
  const [closing, setClosing] = useState<PeriodRef | null>(null);
  const [reopening, setReopening] = useState<PeriodRef | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const yearNumber = /^\d{4}$/.test(yearFilter) ? Number(yearFilter) : undefined;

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
  } = usePaged<AttendancePeriod>({
    queryKey: [QUERY_KEY, "list", yearNumber, statusFilter],
    queryFn: (params) =>
      AttendancePeriodsAPI.list({
        page: params.page,
        pageSize: params.pageSize,
        year: yearNumber,
        status: statusFilter === ALL ? undefined : statusFilter,
      }),
    initialPageSize: 20,
  });

  const closeMutation = useMutation({
    mutationFn: async (ref: PeriodRef) => unwrapServerMessage(await AttendancePeriodsAPI.close(ref.year, ref.month)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: "Mes cerrado" });
      setClosing(null);
    },
    onError: (error: unknown) => setActionError(errorText(error)),
  });

  const reopenMutation = useMutation({
    mutationFn: async (input: PeriodRef & { reason: string }) =>
      unwrapServerMessage(await AttendancePeriodsAPI.reopen(input.year, input.month, input.reason)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
      toast({ title: "Mes reabierto" });
      setReopening(null);
    },
    onError: (error: unknown) => setActionError(errorText(error)),
  });

  const requestClose = (ref: PeriodRef) => {
    setActionError(null);
    setDetail(null);
    setClosing(ref);
  };
  const requestReopen = (ref: PeriodRef) => {
    setActionError(null);
    setDetail(null);
    setReopening(ref);
  };

  const monthName = (p: PeriodRef) => `${MONTH_NAMES[p.month - 1]} ${p.year}`;
  const refOf = (p: AttendancePeriod): PeriodRef => ({ year: p.periodYear, month: p.periodMonth });
  const isClosed = (p: AttendancePeriod) => p.status === "CLOSED";

  const lookupYear = yearNumber ?? currentYear;

  const renderActions = (p: AttendancePeriod, touch: boolean) => (
    <>
      <RowAction action="view" label="Ver detalle e historial" touch={touch} onClick={() => setDetail(refOf(p))} />
      {canClose && !isClosed(p) && (
        <ActionIconButton icon={Lock} label="Cerrar mes" tone="warning" touch={touch} onClick={() => requestClose(refOf(p))} />
      )}
      {canReopen && isClosed(p) && (
        <ActionIconButton icon={Unlock} label="Reabrir mes" tone="destructive" touch={touch} onClick={() => requestReopen(refOf(p))} />
      )}
    </>
  );

  const closedInfo = (p: AttendancePeriod) => {
    if (p.reopenedAt) return `Reabierto ${dmyHm(p.reopenedAt)}`;
    if (p.closedAt) return `Cerrado ${dmyHm(p.closedAt)}`;
    return "—";
  };

  return (
    <div className="container mx-auto space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Cierre mensual de asistencia"
        description="Cierre y reapertura de los meses de asistencia. Un mes sin registro se considera abierto."
        icon={<CalendarCheck className="h-6 w-6 text-primary" aria-hidden="true" />}
      />

      <Card className="max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader>
          <CardTitle>Meses</CardTitle>
          <CardDescription>{totalCount} registrados</CardDescription>
          <FilterBar className="pt-2">
            <div className="space-y-1 sm:w-32">
              <Label htmlFor="period-year">Año</Label>
              <Input
                id="period-year"
                inputMode="numeric"
                maxLength={4}
                value={yearFilter}
                onChange={(e) => {
                  setYearFilter(e.target.value.replace(/\D/g, ""));
                  goToPage(1);
                }}
              />
            </div>
            <div className="space-y-1 sm:w-40">
              <Label htmlFor="period-status">Estado</Label>
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  goToPage(1);
                }}
              >
                <SelectTrigger id="period-status">
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos</SelectItem>
                  <SelectItem value="OPEN">Abierto</SelectItem>
                  <SelectItem value="CLOSED">Cerrado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 sm:w-44">
              <Label htmlFor="period-month">Consultar un mes</Label>
              <Select value={lookupMonth} onValueChange={setLookupMonth}>
                <SelectTrigger id="period-month">
                  <SelectValue placeholder="Mes" />
                </SelectTrigger>
                <SelectContent>
                  {MONTH_NAMES.map((name, i) => (
                    <SelectItem key={name} value={String(i + 1)}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="button" variant="outline" onClick={() => setDetail({ year: lookupYear, month: Number(lookupMonth) })}>
              Ver mes
            </Button>
          </FilterBar>
        </CardHeader>

        <CardContent className="max-md:p-0">
          {isError ? (
            <div className="alert-error rounded-md border p-3 text-sm" role="alert">
              {errorMessage || "No se pudieron cargar los meses."}
            </div>
          ) : (
            <ResponsiveDataView
              items={items}
              getKey={(p) => p.periodId}
              empty={
                isLoading ? null : (
                  <div className="empty-state">
                    <CalendarCheck className="empty-state-icon" aria-hidden="true" />
                    <p className="empty-state-title">No hay meses registrados con esos filtros.</p>
                    <p className="empty-state-desc">Use "Ver mes" para consultar o cerrar un mes que aún no tiene registro.</p>
                  </div>
                )
              }
              renderCard={(p) => (
                <RecordCard
                  tone={isClosed(p) ? "muted" : "success"}
                  title={monthName(refOf(p))}
                  badges={<StatusBadge tone={isClosed(p) ? "neutral" : "success"}>{isClosed(p) ? "Cerrado" : "Abierto"}</StatusBadge>}
                  meta={[
                    { label: "Fecha de cierre", value: dmy(p.closeDueDate) },
                    { label: "Pendientes al cierre", value: p.pendingAtClose ?? "—" },
                    { label: "Movimiento", value: closedInfo(p) },
                  ]}
                  actions={renderActions(p, true)}
                />
              )}
              renderTable={() => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Mes</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Fecha de cierre</TableHead>
                      <TableHead>Pendientes al cierre</TableHead>
                      <TableHead>Movimiento</TableHead>
                      <TableHead>Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((p) => (
                      <TableRow key={p.periodId}>
                        <TableCell className="font-medium">{monthName(refOf(p))}</TableCell>
                        <TableCell>
                          <StatusBadge tone={isClosed(p) ? "neutral" : "success"}>{isClosed(p) ? "Cerrado" : "Abierto"}</StatusBadge>
                        </TableCell>
                        <TableCell>{dmy(p.closeDueDate)}</TableCell>
                        <TableCell>{p.pendingAtClose ?? "—"}</TableCell>
                        <TableCell>{closedInfo(p)}</TableCell>
                        <TableCell>
                          <div className="flex gap-1">{renderActions(p, false)}</div>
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
            itemLabel="meses"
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

      <AttendancePeriodDetailDialog
        period={detail}
        onOpenChange={(open) => !open && setDetail(null)}
        canClose={canClose}
        canReopen={canReopen}
        onRequestClose={(year, month) => requestClose({ year, month })}
        onRequestReopen={(year, month) => requestReopen({ year, month })}
      />

      <ConfirmActionDialog
        open={closing !== null}
        onOpenChange={(open) => !open && setClosing(null)}
        title={closing ? `Cerrar ${monthName(closing)}` : "Cerrar mes"}
        description="Al cerrar el mes ya no se podrán modificar sus registros de asistencia. El cierre se rechaza si quedan pendientes de reprocesar."
        confirmLabel="Cerrar mes"
        pending={closeMutation.isPending}
        errorMessage={actionError}
        onConfirm={() => closing && closeMutation.mutate(closing)}
      />

      <ReasonDialog
        open={reopening !== null}
        onOpenChange={(open) => !open && setReopening(null)}
        title={reopening ? `Reabrir ${monthName(reopening)}` : "Reabrir mes"}
        description="El mes volverá a estar abierto para correcciones. Quedará registrado quién lo reabrió y el motivo."
        confirmLabel="Reabrir mes"
        pending={reopenMutation.isPending}
        errorMessage={actionError}
        onConfirm={({ reason }) => reopening && reopenMutation.mutate({ ...reopening, reason })}
      />
    </div>
  );
}
