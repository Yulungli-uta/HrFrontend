// pages/AttendanceRules.tsx
// Reglas de asistencia: cobertura de días/horas por empleado (lactancia, teletrabajo, etc.) con su ciclo de vida
// (borrador, expedida, vencida, caducada, anulada). Segunda pestaña: relación tipo de acción -> regla.
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CalendarX, Hourglass, ListChecks, Plus, Send } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AttendanceRuleActionTypesTab } from "@/components/attendance/AttendanceRuleActionTypesTab";
import { AttendanceRuleDetailDialog } from "@/components/attendance/AttendanceRuleDetailDialog";
import { AttendanceRuleFormDialog } from "@/components/attendance/AttendanceRuleFormDialog";
import { ConfirmActionDialog } from "@/components/attendance/ConfirmActionDialog";
import { ReasonDialog } from "@/components/attendance/ReasonDialog";
import { ACTION_PERMISSIONS } from "@/features/actionPermissions";
import { useActionPermission } from "@/hooks/useActionPermission";
import { usePaged } from "@/hooks/pagination/usePaged";
import { useToast } from "@/hooks/use-toast";
import { unwrapServerMessage } from "@/lib/api";
import { AttendanceRulesAPI } from "@/lib/api/services/attendanceControl";
import {
  coverageLabel,
  errorText,
  originLabel,
  ruleStatusLabel,
  ruleStatusTone,
  validityLabel,
} from "@/lib/attendanceControlFormat";
import { dateRangeError } from "@/lib/dateRangeValidation";
import { todayEcuador } from "@/lib/clock";
import type { AttendanceRule, AttendanceRuleOrigin } from "@/types/attendanceControl";

const ALL = "all";
const QUERY_KEY = "attendance-rules";

type RuleActionKind = "issue" | "expire" | "terminate" | "annul";

const statusOf = (rule: AttendanceRule) => (rule.statusName ?? "").toUpperCase();

export default function AttendanceRulesPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { can } = useActionPermission();
  const canCreate = can(ACTION_PERMISSIONS.ATTENDANCE_RULES_CREATE);
  const canUpdate = can(ACTION_PERMISSIONS.ATTENDANCE_RULES_UPDATE);
  const canCancel = can(ACTION_PERMISSIONS.ATTENDANCE_RULES_CANCEL);

  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [statusTypeId, setStatusTypeId] = useState<string>(ALL);
  const [caseTypeId, setCaseTypeId] = useState<string>(ALL);
  const [origin, setOrigin] = useState<string>(ALL);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AttendanceRule | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [action, setAction] = useState<{ kind: RuleActionKind; rule: AttendanceRule } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const statusesQuery = useQuery({
    queryKey: [QUERY_KEY, "statuses"],
    queryFn: async () => unwrapServerMessage(await AttendanceRulesAPI.statuses()),
    staleTime: 10 * 60_000,
  });
  const caseTypesQuery = useQuery({
    queryKey: [QUERY_KEY, "case-types"],
    queryFn: async () => unwrapServerMessage(await AttendanceRulesAPI.caseTypes()),
    staleTime: 10 * 60_000,
  });
  const statuses = statusesQuery.data ?? [];
  const caseTypes = caseTypesQuery.data ?? [];

  const rangeError = dateRangeError(dateFrom, dateTo, { fromLabel: "Vigencia desde", toLabel: "Vigencia hasta" });

  const filters = useMemo(
    () => ({
      employeeId: employeeId ?? undefined,
      statusTypeId: statusTypeId === ALL ? undefined : Number(statusTypeId),
      caseTypeId: caseTypeId === ALL ? undefined : Number(caseTypeId),
      origin: origin === ALL ? undefined : (origin as AttendanceRuleOrigin),
      dateFrom: rangeError ? undefined : dateFrom || undefined,
      dateTo: rangeError ? undefined : dateTo || undefined,
    }),
    [employeeId, statusTypeId, caseTypeId, origin, dateFrom, dateTo, rangeError]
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
  } = usePaged<AttendanceRule>({
    queryKey: [QUERY_KEY, "list", filters],
    queryFn: (params) => AttendanceRulesAPI.list({ ...filters, page: params.page, pageSize: params.pageSize }),
    initialPageSize: 20,
  });

  const changeFilter = (apply: () => void) => {
    apply();
    goToPage(1);
  };

  const actionMutation = useMutation({
    mutationFn: async (input: { kind: RuleActionKind; rule: AttendanceRule; reason?: string; date?: string }) => {
      const id = input.rule.ruleId;
      switch (input.kind) {
        case "issue":
          return unwrapServerMessage(await AttendanceRulesAPI.issue(id));
        case "expire":
          return unwrapServerMessage(await AttendanceRulesAPI.expire(id));
        case "terminate":
          return unwrapServerMessage(
            await AttendanceRulesAPI.terminate(id, { terminatedDate: input.date ?? "", reason: input.reason ?? "" })
          );
        case "annul":
          return unwrapServerMessage(await AttendanceRulesAPI.annul(id, input.reason ?? ""));
      }
    },
    onSuccess: (_data, input) => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });
      const done: Record<RuleActionKind, string> = {
        issue: "Regla expedida",
        expire: "Regla vencida",
        terminate: "Regla caducada",
        annul: "Regla anulada",
      };
      toast({ title: done[input.kind] });
      setAction(null);
    },
    onError: (error: unknown) => setActionError(errorText(error)),
  });

  const openAction = (kind: RuleActionKind, rule: AttendanceRule) => {
    setActionError(null);
    setAction({ kind, rule });
  };

  const openCreate = () => {
    setEditTarget(null);
    setFormOpen(true);
  };
  const openEdit = (rule: AttendanceRule) => {
    setEditTarget(rule);
    setFormOpen(true);
  };

  const renderActions = (rule: AttendanceRule, touch: boolean) => {
    const status = statusOf(rule);
    const editable = status === "BORRADOR" || status === "EXPEDIDA";
    return (
      <>
        <RowAction action="view" label="Ver detalle e historial" touch={touch} onClick={() => setDetailId(rule.ruleId)} />
        {canUpdate && editable && <RowAction action="edit" touch={touch} onClick={() => openEdit(rule)} />}
        {canUpdate && status === "BORRADOR" && (
          <ActionIconButton icon={Send} label="Expedir" tone="success" touch={touch} onClick={() => openAction("issue", rule)} />
        )}
        {canUpdate && status === "EXPEDIDA" && (
          <ActionIconButton icon={Hourglass} label="Vencer" tone="warning" touch={touch} onClick={() => openAction("expire", rule)} />
        )}
        {canUpdate && status === "EXPEDIDA" && (
          <ActionIconButton icon={CalendarX} label="Caducar" tone="warning" touch={touch} onClick={() => openAction("terminate", rule)} />
        )}
        {canCancel && editable && (
          <ActionIconButton icon={Ban} label="Anular" tone="destructive" touch={touch} onClick={() => openAction("annul", rule)} />
        )}
      </>
    );
  };

  const cardTone = (rule: AttendanceRule) => {
    switch (statusOf(rule)) {
      case "EXPEDIDA": return "success" as const;
      case "ANULADA": return "danger" as const;
      case "VENCIDA": return "warning" as const;
      default: return "muted" as const;
    }
  };

  return (
    <div className="container mx-auto space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Reglas de asistencia"
        description="Reglas que cubren días u horas de un empleado al calcular su asistencia, con su ciclo de vida e historial."
        icon={<ListChecks className="h-6 w-6 text-primary" aria-hidden="true" />}
        actions={
          canCreate ? (
            <Button type="button" onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Nueva regla
            </Button>
          ) : undefined
        }
      />

      <Tabs defaultValue="rules" className="space-y-4">
        <TabsList>
          <TabsTrigger value="rules">Reglas</TabsTrigger>
          <TabsTrigger value="action-types">Tipos de acción</TabsTrigger>
        </TabsList>

        <TabsContent value="rules" className="space-y-4">
          <Card className="max-md:border-0 max-md:bg-transparent max-md:shadow-none">
            <CardHeader>
              <CardTitle>Reglas registradas</CardTitle>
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
                <div className="space-y-1 sm:w-44">
                  <Label htmlFor="filter-status">Estado</Label>
                  <Select value={statusTypeId} onValueChange={(v) => changeFilter(() => setStatusTypeId(v))}>
                    <SelectTrigger id="filter-status">
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Todos</SelectItem>
                      {statuses.map((s) => (
                        <SelectItem key={s.typeId} value={String(s.typeId)}>
                          {ruleStatusLabel(s.name)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 sm:w-52">
                  <Label htmlFor="filter-case">Tipo de caso</Label>
                  <Select value={caseTypeId} onValueChange={(v) => changeFilter(() => setCaseTypeId(v))}>
                    <SelectTrigger id="filter-case">
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Todos</SelectItem>
                      {caseTypes.map((c) => (
                        <SelectItem key={c.typeId} value={String(c.typeId)}>
                          {c.description || c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 sm:w-40">
                  <Label htmlFor="filter-origin">Origen</Label>
                  <Select value={origin} onValueChange={(v) => changeFilter(() => setOrigin(v))}>
                    <SelectTrigger id="filter-origin">
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Todos</SelectItem>
                      <SelectItem value="ACTION">Acción</SelectItem>
                      <SelectItem value="MANUAL">Manual</SelectItem>
                      <SelectItem value="MIGRATION">Migración</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1 sm:w-40">
                  <Label htmlFor="filter-from">Vigencia desde</Label>
                  <Input id="filter-from" type="date" value={dateFrom} onChange={(e) => changeFilter(() => setDateFrom(e.target.value))} />
                </div>
                <div className="space-y-1 sm:w-40">
                  <Label htmlFor="filter-to">Vigencia hasta</Label>
                  <Input id="filter-to" type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => changeFilter(() => setDateTo(e.target.value))} />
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
                  {errorMessage || "No se pudieron cargar las reglas."}
                </div>
              ) : (
                <ResponsiveDataView
                  items={items}
                  getKey={(r) => r.ruleId}
                  empty={
                    isLoading ? null : (
                      <div className="empty-state">
                        <ListChecks className="empty-state-icon" aria-hidden="true" />
                        <p className="empty-state-title">No hay reglas de asistencia con esos filtros.</p>
                      </div>
                    )
                  }
                  renderCard={(r) => (
                    <RecordCard
                      tone={cardTone(r)}
                      leading={<RecordAvatar name={r.employeeName} seed={r.employeeIdCard || String(r.employeeId)} />}
                      title={<span className="break-words">{r.employeeName ?? `Empleado ${r.employeeId}`}</span>}
                      subtitle={r.caseTypeLabel ?? r.caseTypeName ?? "—"}
                      badges={
                        <>
                          <StatusBadge tone={ruleStatusTone(r.statusName)}>{ruleStatusLabel(r.statusName)}</StatusBadge>
                          <StatusBadge tone="neutral">{originLabel(r)}</StatusBadge>
                        </>
                      }
                      meta={[
                        { label: "Cobertura", value: coverageLabel(r) },
                        { label: "Vigencia", value: validityLabel(r) },
                      ]}
                      actions={renderActions(r, true)}
                    />
                  )}
                  renderTable={() => (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Empleado</TableHead>
                          <TableHead>Tipo de caso</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead>Origen</TableHead>
                          <TableHead>Cobertura</TableHead>
                          <TableHead>Vigencia</TableHead>
                          <TableHead>Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {items.map((r) => (
                          <TableRow key={r.ruleId}>
                            <TableCell>
                              <div className="font-medium">{r.employeeName ?? `Empleado ${r.employeeId}`}</div>
                              <div className="text-xs text-muted-foreground">{r.employeeIdCard}</div>
                            </TableCell>
                            <TableCell>{r.caseTypeLabel ?? r.caseTypeName ?? "—"}</TableCell>
                            <TableCell>
                              <StatusBadge tone={ruleStatusTone(r.statusName)}>{ruleStatusLabel(r.statusName)}</StatusBadge>
                            </TableCell>
                            <TableCell>{originLabel(r)}</TableCell>
                            <TableCell>{coverageLabel(r)}</TableCell>
                            <TableCell>{validityLabel(r)}</TableCell>
                            <TableCell>
                              <div className="flex gap-1">{renderActions(r, false)}</div>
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
                itemLabel="reglas"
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
        </TabsContent>

        <TabsContent value="action-types">
          <AttendanceRuleActionTypesTab caseTypes={caseTypes} />
        </TabsContent>
      </Tabs>

      <AttendanceRuleFormDialog open={formOpen} onOpenChange={setFormOpen} rule={editTarget} caseTypes={caseTypes} />
      <AttendanceRuleDetailDialog ruleId={detailId} onOpenChange={(open) => !open && setDetailId(null)} />

      <ConfirmActionDialog
        open={action?.kind === "issue" || action?.kind === "expire"}
        onOpenChange={(open) => !open && setAction(null)}
        title={action?.kind === "issue" ? "Expedir regla" : "Vencer regla"}
        description={
          action?.kind === "issue"
            ? "La regla pasará a EXPEDIDA y empezará a aplicarse en el cálculo de asistencia."
            : "La regla pasará a VENCIDA y dejará de aplicarse."
        }
        confirmLabel={action?.kind === "issue" ? "Expedir" : "Vencer"}
        pending={actionMutation.isPending}
        errorMessage={actionError}
        onConfirm={() => action && actionMutation.mutate({ kind: action.kind, rule: action.rule })}
      />

      <ReasonDialog
        open={action?.kind === "terminate"}
        onOpenChange={(open) => !open && setAction(null)}
        title="Caducar regla"
        description="Indique desde qué fecha deja de regir la regla y el motivo."
        confirmLabel="Caducar"
        dateLabel="Fecha de caducidad"
        dateDefault={todayEcuador()}
        pending={actionMutation.isPending}
        errorMessage={actionError}
        onConfirm={({ reason, date }) =>
          action && actionMutation.mutate({ kind: "terminate", rule: action.rule, reason, date })
        }
      />

      <ReasonDialog
        open={action?.kind === "annul"}
        onOpenChange={(open) => !open && setAction(null)}
        title="Anular regla"
        description="La regla dejará de aplicarse y quedará registrada como anulada."
        confirmLabel="Anular"
        pending={actionMutation.isPending}
        errorMessage={actionError}
        onConfirm={({ reason }) => action && actionMutation.mutate({ kind: "annul", rule: action.rule, reason })}
      />
    </div>
  );
}
