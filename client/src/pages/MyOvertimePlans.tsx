import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, Hourglass, TimerReset, Clock, CheckCircle2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { StatCard } from "@/components/ui/stat-card";
import { FilterBar } from "@/components/ui/filter-bar";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { dateRangeError } from "@/lib/dateRangeValidation";
import { StatusBadge } from "@/components/ui/status-badge";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { RecordAvatar, RecordCard } from "@/components/ui/RecordCard";
import { DataPagination } from "@/components/ui/DataPagination";
import { RowAction } from "@/components/ui/row-action";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePaged } from "@/hooks/pagination/usePaged";
import { useRefTypesByCategory } from "@/hooks/useRefTypes";
import { REF_TYPE_CATEGORIES } from "@/features/refTypeCategories";
import { TimePlanningsAPI, unwrapServerMessage, type MyTimePlanDto } from "@/lib/api";
import { formatDateOnly } from "@/lib/dateOnly";
import { formatClock } from "@/components/planning/planningFormat";
import { planStatusTone } from "@/components/planning/planStatusTone";
import MyOvertimeExecutionsDialog from "@/components/planning/MyOvertimeExecutionsDialog";

const ALL = "all";

/** Minutos → "Xh Ym". */
function formatHm(minutes?: number | null): string {
  const total = Math.max(0, Math.round(minutes ?? 0));
  return `${Math.floor(total / 60)}h ${total % 60}m`;
}

const planTypeLabel = (type: MyTimePlanDto["planType"]) => (type === "Recovery" ? "Recuperación" : "Horas extra");

export default function MyOvertimePlansPage() {
  const [planType, setPlanType] = useState<string>(ALL);
  const [status, setStatus] = useState<string>(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const rangeError = dateRangeError(from, to);
  // Con un rango inválido no se consulta: se conservan los últimos datos válidos y se muestra el error.
  const range = rangeError ? null : { from: from || undefined, to: to || undefined };
  const [executionsPlan, setExecutionsPlan] = useState<MyTimePlanDto | null>(null);

  const { data: planStatuses } = useRefTypesByCategory(REF_TYPE_CATEGORIES.PLAN_STATUS);

  const summary = useQuery({
    queryKey: ["my-time-plans", "summary", range?.from, range?.to],
    queryFn: async () => unwrapServerMessage(await TimePlanningsAPI.getMineSummary(range ?? {})),
    enabled: range !== null,
    placeholderData: (previous) => previous,
    staleTime: 30_000,
  });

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
  } = usePaged<MyTimePlanDto>({
    queryKey: ["my-time-plans", "list", planType, status, range?.from, range?.to],
    queryFn: (params) =>
      TimePlanningsAPI.getMine({
        page: params.page,
        pageSize: params.pageSize,
        planType: planType === ALL ? undefined : planType,
        status: status === ALL ? undefined : status,
        from: range?.from,
        to: range?.to,
      }),
    enabled: range !== null,
    initialPageSize: 10,
  });

  const dateRange = (p: MyTimePlanDto) => `${formatDateOnly(p.startDate)} – ${formatDateOnly(p.endDate)}`;
  const schedule = (p: MyTimePlanDto) => `${formatClock(p.startTime)} – ${formatClock(p.endTime)}`;

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader
        title="Mis horas extra y recuperación"
        description="Consulta tus planificaciones y las horas ejecutadas. Las horas ejecutadas se calculan automáticamente con tus picadas."
        icon={<Clock className="h-6 w-6" aria-hidden="true" />}
      />

      {summary.isError && (
        <p className="alert-error text-sm">
          {summary.error instanceof Error ? summary.error.message : "No se pudo cargar el resumen."}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Horas extra planificadas"
          value={formatHm(summary.data?.plannedOvertimeMinutes)}
          icon={CalendarClock}
          tone="info"
          hint="Planes vigentes, sin cancelados"
          loading={summary.isLoading}
        />
        <StatCard
          label="Horas extra ejecutadas"
          value={formatHm(summary.data?.executedOvertimeMinutes)}
          icon={CheckCircle2}
          tone="success"
          hint="Según tus picadas"
          loading={summary.isLoading}
        />
        <StatCard
          label="Recuperación asignada"
          value={formatHm(summary.data?.plannedRecoveryMinutes)}
          icon={CalendarClock}
          tone="primary"
          hint={`Recuperado: ${formatHm(summary.data?.executedRecoveryMinutes)}`}
          loading={summary.isLoading}
        />
        <StatCard
          label="Tiempo por recuperar"
          value={formatHm(summary.data?.pendingRecoveryMinutes)}
          icon={Hourglass}
          tone="warning"
          hint="Saldo pendiente de recuperación"
          loading={summary.isLoading}
        />
      </div>

      <Card>
        <CardContent className="space-y-4 pt-6 max-md:px-3">
          <FilterBar>
            <div className="space-y-1.5 sm:min-w-[200px]">
              <Label htmlFor="my-plan-type">Tipo</Label>
              <Select
                value={planType}
                onValueChange={(value) => {
                  setPlanType(value);
                  goToPage(1);
                }}
              >
                <SelectTrigger id="my-plan-type" className="sm:w-48">
                  <SelectValue placeholder="Tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos</SelectItem>
                  <SelectItem value="Overtime">Horas extra</SelectItem>
                  <SelectItem value="Recovery">Recuperación</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:min-w-[200px]">
              <Label htmlFor="my-plan-status">Estado</Label>
              <Select
                value={status}
                onValueChange={(value) => {
                  setStatus(value);
                  goToPage(1);
                }}
              >
                <SelectTrigger id="my-plan-status" className="sm:w-48">
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos</SelectItem>
                  {planStatuses
                    .filter((s) => s.isActive !== false)
                    .map((s) => (
                      <SelectItem key={s.typeId} value={s.name}>
                        {s.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="my-plan-from">Desde</Label>
              <Input
                id="my-plan-from"
                type="date"
                max={to || undefined}
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  goToPage(1);
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="my-plan-to">Hasta</Label>
              <Input
                id="my-plan-to"
                type="date"
                min={from || undefined}
                value={to}
                aria-invalid={rangeError ? true : undefined}
                aria-describedby={rangeError ? "my-plan-range-error" : undefined}
                onChange={(e) => {
                  setTo(e.target.value);
                  goToPage(1);
                }}
              />
            </div>
          </FilterBar>

          {rangeError && (
            <p id="my-plan-range-error" role="alert" className="text-xs text-destructive">
              {rangeError}
            </p>
          )}

          {isError && <p className="alert-error text-sm">{errorMessage ?? "No se pudieron cargar tus planificaciones."}</p>}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Cargando planificaciones...</p>
          ) : (
            <ResponsiveDataView
              items={items}
              getKey={(p) => p.planEmployeeId}
              empty={
                <div className="empty-state">
                  <TimerReset className="empty-state-icon" aria-hidden="true" />
                  <p className="empty-state-title">No tienes planificaciones</p>
                  <p className="empty-state-desc">Aquí verás las horas extra y recuperaciones que te asignen.</p>
                </div>
              }
              renderTable={(rows) => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Planificación</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Fechas</TableHead>
                      <TableHead>Horario</TableHead>
                      <TableHead>Plan</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Asignado</TableHead>
                      <TableHead className="text-right">Ejecutado</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((p) => (
                      <TableRow key={p.planEmployeeId}>
                        <TableCell className="max-w-[280px]">
                          <p className="text-sm font-medium">{p.title}</p>
                          <p className="text-xs text-muted-foreground">Creado por {p.createdByName || "—"}</p>
                          {p.cancelReason && (
                            <p className="mt-1 break-words text-xs text-destructive">Motivo de cancelación: {p.cancelReason}</p>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">{planTypeLabel(p.planType)}</TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{dateRange(p)}</TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{schedule(p)}</TableCell>
                        <TableCell>
                          <StatusBadge tone={planStatusTone(p.planStatus)}>{p.planStatus}</StatusBadge>
                        </TableCell>
                        <TableCell>
                          <StatusBadge tone={planStatusTone(p.employeeStatus)}>{p.employeeStatus}</StatusBadge>
                        </TableCell>
                        <TableCell className="text-right text-sm">{formatHm(p.assignedMinutes)}</TableCell>
                        <TableCell className="text-right text-sm">{formatHm(p.actualMinutes)}</TableCell>
                        <TableCell>
                          <div className="flex justify-end">
                            <RowAction action="view" label="Ver ejecución" onClick={() => setExecutionsPlan(p)} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              renderCard={(p) => (
                <RecordCard
                  tone={p.planStatus === "Cancelado" ? "danger" : "primary"}
                  leading={<RecordAvatar seed={p.planType} icon={p.planType === "Recovery" ? TimerReset : Clock} />}
                  title={p.title}
                  subtitle={planTypeLabel(p.planType)}
                  badges={
                    <>
                      <StatusBadge tone={planStatusTone(p.planStatus)}>Plan: {p.planStatus}</StatusBadge>
                      <StatusBadge tone={planStatusTone(p.employeeStatus)}>{p.employeeStatus}</StatusBadge>
                    </>
                  }
                  meta={[
                    { label: "Fechas", value: dateRange(p) },
                    { label: "Horario", value: schedule(p) },
                    { label: "Asignado", value: formatHm(p.assignedMinutes) },
                    { label: "Ejecutado", value: formatHm(p.actualMinutes) },
                    ...(p.cancelReason ? [{ label: "Motivo", value: p.cancelReason, tone: "danger" as const }] : []),
                  ]}
                  actions={<RowAction action="view" label="Ver ejecución" onClick={() => setExecutionsPlan(p)} />}
                />
              )}
            />
          )}
        </CardContent>
      </Card>

      <DataPagination
        infinite={infinite}
        itemLabel="planificaciones"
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

      <MyOvertimeExecutionsDialog plan={executionsPlan} onClose={() => setExecutionsPlan(null)} />
    </div>
  );
}
