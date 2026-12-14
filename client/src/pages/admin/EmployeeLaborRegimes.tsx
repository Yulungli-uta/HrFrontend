// src/pages/admin/EmployeeLaborRegimes.tsx
import { RowAction } from "@/components/ui/row-action";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/ui/status-badge";
import { useActionPermission } from "@/hooks/useActionPermission";
import { ACTION_PERMISSIONS } from "@/features/actionPermissions";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { ScrollText, Plus, Loader2, AlertCircle, XCircle, Star, Lock, LockOpen } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { EmployeeLaborRegimesAPI } from "@/lib/api";
import type { EmployeeLaborRegimeDto } from "@/lib/api/services/employeeLaborRegimes";
import { EmployeeCombobox } from "@/components/ui/EmployeeCombobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRefTypesByCategory } from "@/hooks/useRefTypes";
import { REF_TYPE_CATEGORIES } from "@/features/refTypeCategories";
import { EmployeeLaborRegimeForm } from "@/components/forms/EmployeeLaborRegimeForm";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";
import { parseApiError } from "@/lib/error-handling";
import { dateRangeError } from "@/lib/dateRangeValidation";
import { formatDate as clockFormatDate, todayEcuador } from "@/lib/clock";

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  try {
    return clockFormatDate(dateStr, "es-EC", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

/** Mínimo de caracteres del motivo al fijar o quitar la fijación del principal (igual que el backend). */
const PRINCIPAL_REASON_MIN_LENGTH = 10;

type PrincipalDialog = { regime: EmployeeLaborRegimeDto; mode: "set" | "clear" };

export default function EmployeeLaborRegimesPage() {
  const { toast } = useToast();
  const { can } = useActionPermission();
  const canManagePrincipal = can(ACTION_PERMISSIONS.EMPLOYEES_UPDATE);
  const queryClient = useQueryClient();

  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [employeeLabel, setEmployeeLabel] = useState<string>("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [closeTarget, setCloseTarget] = useState<EmployeeLaborRegimeDto | null>(null);
  const [closeDate, setCloseDate] = useState(() => todayEcuador());
  const closeFrom = closeTarget?.effectiveFrom?.slice(0, 10) ?? "";
  // Régimen que aún no empieza: se anula cerrándolo en su propia fecha de inicio (misma convención que el cierre por contrato).
  const closeNotStarted = !!closeFrom && closeFrom > todayEcuador();
  const closeDateError = closeNotStarted
    ? null
    : dateRangeError(closeFrom, closeDate, {
        fromLabel: "Vigente desde",
        toLabel: "Fecha de desactivación",
      });
  const [principalDialog, setPrincipalDialog] = useState<PrincipalDialog | null>(null);
  const [principalReason, setPrincipalReason] = useState("");

  const { setIsFormDirty, handleOpenChange, close: closeForm, confirmOpen, confirmExit, closeConfirm } =
    useUnsavedChangesGuard(setIsFormOpen);

  const {
    data: regimesResp,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["employee-labor-regimes", employeeId],
    queryFn: () => EmployeeLaborRegimesAPI.byEmployee(employeeId!),
    enabled: !!employeeId,
  });

  const regimes: EmployeeLaborRegimeDto[] = regimesResp?.status === "success" ? regimesResp.data ?? [] : [];

  const { data: relationTypes } = useRefTypesByCategory(REF_TYPE_CATEGORIES.SIIES_RELACION_IES);

  const relationMutation = useMutation({
    mutationFn: async ({ id, typeId }: { id: number; typeId: number | null }) => {
      const res = await EmployeeLaborRegimesAPI.setSiiesRelacionIes(id, { siiesRelacionIesTypeId: typeId });
      if (res.status !== "success") throw new Error(res.error?.message || "No se pudo guardar la relación IES.");
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employee-labor-regimes", employeeId] });
      toast({ title: "Relación IES guardada", description: "El reporte SIIES usará este valor para el régimen." });
    },
    onError: (err: unknown) => {
      toast({
        title: "Error al guardar la relación IES",
        description: err instanceof Error ? err.message : "No se pudo guardar la relación IES.",
        variant: "destructive",
      });
    },
  });

  const closeMutation = useMutation({
    mutationFn: async ({ id, effectiveTo }: { id: number; effectiveTo: string }) => {
      const res = await EmployeeLaborRegimesAPI.close(id, { effectiveTo });
      if (res.status !== "success") throw new Error(res.error?.message || "No se pudo cerrar el régimen.");
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["employee-labor-regimes", employeeId] });
      toast({ title: "Régimen cerrado", description: "El régimen laboral fue desactivado correctamente." });
      setCloseTarget(null);
    },
    onError: (err: unknown) => {
      toast({
        title: "Error al cerrar régimen",
        description: err instanceof Error ? err.message : "No se pudo cerrar el régimen.",
        variant: "destructive",
      });
    },
  });

  const principalMutation = useMutation({
    mutationFn: async ({ id, mode, reason }: { id: number; mode: "set" | "clear"; reason: string }) => {
      const res =
        mode === "set"
          ? await EmployeeLaborRegimesAPI.setPrincipal(id, { reason })
          : await EmployeeLaborRegimesAPI.clearPrincipalLock(id, { reason });
      if (res.status !== "success") throw new Error(res.error?.message || "No se pudo actualizar el régimen principal.");
      return res;
    },
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["employee-labor-regimes", employeeId] });
      toast({
        title: vars.mode === "set" ? "Régimen fijado como principal" : "Fijación quitada",
        description:
          vars.mode === "set"
            ? "La ficha del empleado reflejará este régimen."
            : "El principal vuelve a elegirse con la regla automática.",
      });
      closePrincipalDialog();
    },
    onError: (err: unknown) => {
      toast({
        title: "No se pudo actualizar el régimen principal",
        description: err instanceof Error ? err.message : "Error desconocido.",
        variant: "destructive",
      });
    },
  });

  const openPrincipalDialog = (regime: EmployeeLaborRegimeDto, mode: "set" | "clear") => {
    setPrincipalReason("");
    setPrincipalDialog({ regime, mode });
  };
  const closePrincipalDialog = () => {
    setPrincipalDialog(null);
    setPrincipalReason("");
  };
  const principalReasonValid = principalReason.trim().length >= PRINCIPAL_REASON_MIN_LENGTH;

  const renderPrincipalBadges = (r: EmployeeLaborRegimeDto) => (
    <>
      {r.isPrincipal && (
        <StatusBadge tone="primary">
          <Star className="h-3 w-3" aria-hidden="true" /> Principal
        </StatusBadge>
      )}
      {r.isPrincipalLocked && (
        <StatusBadge tone="warning" title={r.principalLockReason ?? undefined}>
          <Lock className="h-3 w-3" aria-hidden="true" /> Fijado por TH
        </StatusBadge>
      )}
    </>
  );

  const renderRegimeActions = (r: EmployeeLaborRegimeDto) => (
    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
      {r.isActive && canManagePrincipal && !r.isPrincipalLocked && (
        <Button variant="outline" size="sm" onClick={() => openPrincipalDialog(r, "set")} className="h-8 px-2">
          <Star className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          Fijar como principal
        </Button>
      )}
      {r.isActive && canManagePrincipal && r.isPrincipalLocked && (
        <Button variant="outline" size="sm" onClick={() => openPrincipalDialog(r, "clear")} className="h-8 px-2">
          <LockOpen className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
          Quitar fijación
        </Button>
      )}
      {r.isActive && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setCloseTarget(r)}
          className="h-8 px-2 text-destructive hover:text-destructive hover:bg-destructive/10"
        >
          <XCircle className="h-3.5 w-3.5 mr-1" />
          Cerrar
        </Button>
      )}
    </div>
  );

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-foreground flex items-center gap-3">
            <div className="p-2 bg-primary/15 rounded-lg">
              <ScrollText className="h-6 w-6 lg:h-8 lg:w-8 text-primary" />
            </div>
            Régimen Laboral por Empleado
          </h1>
          <p className="text-muted-foreground mt-2 text-sm">
            Un empleado puede tener más de un régimen activo a la vez (ej. nombramiento LOSEP + contrato LOES).
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
          <Label className="mb-2 block">Buscar empleado</Label>
          <EmployeeCombobox
            value={employeeId}
            onSelect={setEmployeeId}
            onSelectEmployee={(emp) => setEmployeeLabel(emp.fullName ?? `Empleado #${emp.employeeID}`)}
            placeholder="Busca por nombre, cédula o cargo…"
            includeInactive
          />
        </CardContent>
      </Card>

      {employeeId && (
        <>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Regímenes de {employeeLabel || `empleado #${employeeId}`}
            </h2>
            <div className="flex items-center gap-2 flex-wrap">
              <RowAction action="refresh" onClick={() => refetch()} />
              <Button size="sm" onClick={() => setIsFormOpen(true)} className="flex items-center gap-2 bg-primary hover:bg-primary/90">
                <Plus className="h-4 w-4" />
                Agregar régimen
              </Button>
            </div>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : error ? (
            <Card className="border-destructive/40">
              <CardContent className="p-6 flex flex-col items-center gap-4 text-center">
                <AlertCircle className="h-8 w-8 text-destructive" />
                <p className="text-sm text-muted-foreground">
                  {parseApiError(error).message || "Error al cargar los regímenes."}
                </p>
                <Button onClick={() => refetch()}>Reintentar</Button>
              </CardContent>
            </Card>
          ) : (
            <>
            <ul className="grid gap-3 sm:hidden">
              {regimes.length === 0 ? (
                <li className="rounded-lg border bg-card p-4 text-center text-sm text-muted-foreground">
                  Este empleado no tiene regímenes registrados.
                </li>
              ) : (
                regimes.map((r) => (
                  <li key={r.id} className="space-y-2 rounded-lg border bg-card p-3 shadow-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{r.laborRegimeName ?? r.laborRegimeId}</span>
                      {renderPrincipalBadges(r)}
                      <StatusBadge tone={r.isActive ? "success" : "neutral"}>{r.isActive ? "Activo" : "Cerrado"}</StatusBadge>
                    </div>
                    <div className="text-sm">
                      {r.departmentName ?? "—"}
                      {r.jobName && <div className="text-xs text-muted-foreground">{r.jobName}</div>}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {r.documentNumber ?? "—"} · {r.documentType} · {formatDate(r.effectiveFrom)}
                      {r.effectiveTo ? ` → ${formatDate(r.effectiveTo)}` : ""}
                    </div>
                    {renderRegimeActions(r)}
                  </li>
                ))
              )}
            </ul>
            <Card className="hidden sm:block">
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50 text-left">
                        <th className="p-3 font-medium">Régimen</th>
                        <th className="p-3 font-medium">Departamento / Cargo</th>
                        <th className="p-3 font-medium">Documento</th>
                        <th className="p-3 font-medium">Vigencia</th>
                        <th className="p-3 font-medium">Relación IES (SIIES)</th>
                        <th className="p-3 font-medium">Estado</th>
                        <th className="p-3 font-medium text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {regimes.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-muted-foreground">
                            Este empleado no tiene regímenes registrados.
                          </td>
                        </tr>
                      ) : (
                        regimes.map((r) => (
                          <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30">
                            <td className="p-3">
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{r.laborRegimeName ?? r.laborRegimeId}</span>
                                {renderPrincipalBadges(r)}
                              </div>
                              {r.isIndefinite && (
                                <span className="text-xs text-muted-foreground">Nombramiento</span>
                              )}
                            </td>
                            <td className="p-3">
                              <div>{r.departmentName ?? <span className="text-muted-foreground">—</span>}</div>
                              {r.jobName && <div className="text-xs text-muted-foreground">{r.jobName}</div>}
                            </td>
                            <td className="p-3">
                              <div>{r.documentNumber ?? <span className="text-muted-foreground">—</span>}</div>
                              <div className="text-xs text-muted-foreground">{r.documentType}</div>
                            </td>
                            <td className="p-3 text-muted-foreground">
                              {formatDate(r.effectiveFrom)}
                              {r.effectiveTo ? ` → ${formatDate(r.effectiveTo)}` : ""}
                            </td>
                            <td className="p-3">
                              <Select
                                value={r.siiesRelacionIesTypeId ? String(r.siiesRelacionIesTypeId) : "derived"}
                                onValueChange={(v) =>
                                  relationMutation.mutate({ id: r.id, typeId: v === "derived" ? null : Number(v) })
                                }
                                disabled={relationMutation.isPending}
                              >
                                <SelectTrigger className="h-8 w-[210px] text-xs">
                                  <SelectValue placeholder="Según el documento" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="derived">Según el documento</SelectItem>
                                  {(relationTypes ?? []).map((t) => (
                                    <SelectItem key={t.typeId ?? t.typeID} value={String(t.typeId ?? t.typeID)}>
                                      {t.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="p-3">
                              <Badge
                                variant={r.isActive ? "default" : "secondary"}
                                className={r.isActive ? "bg-success/15 text-success border-success/30" : ""}
                              >
                                {r.isActive ? "Activo" : "Cerrado"}
                              </Badge>
                            </td>
                            <td className="p-3 text-right">
                              {renderRegimeActions(r)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
            </>
          )}
        </>
      )}

      {/* Diálogo: agregar régimen */}
      <Dialog open={isFormOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Agregar régimen laboral</DialogTitle>
            <DialogDescription>
              Registra un nuevo régimen activo para este empleado sin afectar los que ya tiene.
            </DialogDescription>
          </DialogHeader>
          {employeeId && (
            <EmployeeLaborRegimeForm
              employeeId={employeeId}
              employeeLabel={employeeLabel || `Empleado #${employeeId}`}
              onSuccess={closeForm}
              onCancel={closeForm}
              onDirtyChange={setIsFormDirty}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Diálogo: cerrar régimen */}
      <Dialog open={!!closeTarget} onOpenChange={(open) => !open && setCloseTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cerrar régimen laboral</DialogTitle>
            <DialogDescription>
              {closeTarget?.laborRegimeName ?? "Este régimen"} dejará de estar activo desde la fecha indicada.
            </DialogDescription>
          </DialogHeader>
          {closeNotStarted ? (
            <p className="alert-info text-xs">
              El régimen empieza el {formatDate(closeFrom)} y aún no inicia: se anulará cerrándolo en esa misma fecha.
            </p>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="closeDate">Fecha de desactivación</Label>
              <Input
                id="closeDate"
                type="date"
                value={closeDate}
                min={closeFrom || undefined}
                onChange={(e) => setCloseDate(e.target.value)}
              />
              {closeDateError && <p className="text-xs text-destructive">{closeDateError}</p>}
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2 flex-wrap">
            <Button variant="outline" onClick={() => setCloseTarget(null)} disabled={closeMutation.isPending}>
              Cancelar
            </Button>
            <Button
              onClick={() =>
                closeTarget && closeMutation.mutate({ id: closeTarget.id, effectiveTo: closeNotStarted ? closeFrom : closeDate })
              }
              disabled={closeMutation.isPending || (!closeNotStarted && !closeDate) || !!closeDateError}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
            >
              {closeMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {closeNotStarted ? "Anular régimen" : "Cerrar régimen"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Diálogo: fijar como principal / quitar fijación (motivo obligatorio) */}
      <Dialog open={!!principalDialog} onOpenChange={(open) => !open && closePrincipalDialog()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {principalDialog?.mode === "set" ? "Fijar como régimen principal" : "Quitar fijación del principal"}
            </DialogTitle>
            <DialogDescription>
              {principalDialog?.mode === "set"
                ? `${principalDialog?.regime.laborRegimeName ?? "Este régimen"} será el principal y la ficha del empleado lo reflejará, sin importar la regla automática.`
                : `${principalDialog?.regime.laborRegimeName ?? "Este régimen"} dejará de estar fijado y el principal volverá a elegirse con la regla automática.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="principalReason">
              Motivo <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="principalReason"
              value={principalReason}
              onChange={(e) => setPrincipalReason(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Explique por qué se realiza este cambio..."
              className="bg-card"
            />
            <p className={`text-xs ${principalReasonValid ? "text-muted-foreground" : "text-destructive"}`}>
              {principalReason.trim().length}/{PRINCIPAL_REASON_MIN_LENGTH} caracteres como mínimo
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button variant="outline" onClick={closePrincipalDialog} disabled={principalMutation.isPending}>
              Cancelar
            </Button>
            <Button
              onClick={() =>
                principalDialog &&
                principalMutation.mutate({
                  id: principalDialog.regime.id,
                  mode: principalDialog.mode,
                  reason: principalReason.trim(),
                })
              }
              disabled={!principalReasonValid || principalMutation.isPending}
            >
              {principalMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {principalDialog?.mode === "set" ? "Fijar como principal" : "Quitar fijación"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog open={confirmOpen} onClose={closeConfirm} onConfirmExit={confirmExit} />
    </div>
  );
}
