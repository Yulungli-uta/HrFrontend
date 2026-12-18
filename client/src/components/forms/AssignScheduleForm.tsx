// src/components/schedules/AssignScheduleForm.tsx
import { useDirtyCloseGuard } from "@/hooks/useDirtyCloseGuard";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";
import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/features/auth";
import { HorariosEmpleadosAPI, handleApiError } from "@/lib/api";
import { useRefTypesByCategory } from "@/hooks/useRefTypes";
import type { Employee, Schedule, EmployeeSchedule } from "@/types/schedule";
import { parseApiError } from "@/lib/error-handling";
import { logger } from "@/lib/logger";
import { addDays, todayEcuador } from "@/lib/clock";
import { dateRangeError } from "@/lib/dateRangeValidation";

interface AssignScheduleFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
  schedules: Schedule[];
  existingEmployeeSchedule?: EmployeeSchedule | null;
  onScheduleAssigned: () => void;
}

const fmtTime = (s?: string) => {
  if (!s) return "—";
  if (s.includes(':')) {
    return s.substring(0, 5);
  }
  return s;
};

// Función para calcular fechas
const getToday = () => todayEcuador();
const getTomorrow = () => addDays(todayEcuador(), 1);
const getMaxDate = () => "9999-12-31";

export default function AssignScheduleForm({
  open,
  onOpenChange,
  employee,
  schedules,
  existingEmployeeSchedule,
  onScheduleAssigned,
}: AssignScheduleFormProps) {
  const { toast } = useToast();
  const { employeeDetails } = useAuth();
  const queryClient = useQueryClient();

  // Catálogo vs. horario especial individual (sustituto/maternidad/lactancia/otro)
  const [mode, setMode] = useState<"catalog" | "special">("catalog");
  const { data: caseTypes } = useRefTypesByCategory("EMPLOYEE_SPECIAL_SCHEDULE_TYPE", { enabled: mode === "special" });

  const [formData, setFormData] = useState({
    scheduleId: "",
    validFrom: getTomorrow(), // Por defecto empieza mañana
    validTo: getMaxDate(),
  });

  const [specialData, setSpecialData] = useState({
    caseTypeId: "",
    entryTime: "",
    exitTime: "",
    hasLunchBreak: false,
    lunchStart: "",
    lunchEnd: "",
    reason: "",
    documentReference: "",
    requiresApproval: false,
  });

  // Efecto para inicializar el formulario cuando cambia el empleado
  useEffect(() => {
    if (employee && existingEmployeeSchedule) {
      // Si ya tiene un horario, el nuevo empieza mañana
      setFormData({
        scheduleId: "",
        validFrom: getTomorrow(),
        validTo: getMaxDate(),
      });
    } else if (employee) {
      // Si no tiene horario, puede empezar hoy
      setFormData({
        scheduleId: "",
        validFrom: getToday(),
        validTo: getMaxDate(),
      });
    }
  }, [employee, existingEmployeeSchedule]);

  const resetForm = () => {
    if (existingEmployeeSchedule) {
      setFormData({
        scheduleId: "",
        validFrom: getTomorrow(),
        validTo: getMaxDate(),
      });
    } else {
      setFormData({
        scheduleId: "",
        validFrom: getToday(),
        validTo: getMaxDate(),
      });
    }
    setMode("catalog");
    setSpecialData({
      caseTypeId: "",
      entryTime: "",
      exitTime: "",
      hasLunchBreak: false,
      lunchStart: "",
      lunchEnd: "",
      reason: "",
      documentReference: "",
      requiresApproval: false,
    });
  };

  const assignScheduleMutation = useMutation({
    mutationFn: async (data: any) => {
      const currentUser = employeeDetails;
      if (!currentUser?.employeeID) {
        throw new Error("Usuario no autenticado");
      }

      // Primero, si existe un horario anterior, lo actualizamos para que venza hoy.
      // En un horario especial no se vence: el servidor lo parte y el empleado vuelve al anterior al terminar.
      if (mode === "catalog" && existingEmployeeSchedule && existingEmployeeSchedule.empScheduleId) {
        const updatePreviousSchedulePayload = {
          validTo: getToday(), // El horario anterior vence hoy
          updatedBy: currentUser.employeeID,
          updatedAt: new Date().toISOString(),
        };

        logger.debug("AssignScheduleForm", "Actualizando horario anterior:", updatePreviousSchedulePayload);
        const updateRes = await HorariosEmpleadosAPI.update(
          existingEmployeeSchedule.empScheduleId,
          updatePreviousSchedulePayload
        );

        if (updateRes.status === "error") {
          throw new Error(`Error al actualizar horario anterior: ${handleApiError(updateRes.error)}`);
        }
      }

      // Luego creamos el nuevo horario que empieza mañana (o hoy si no hay horario anterior)
      const payload: Record<string, unknown> = {
        employeeId: employee!.employeeID,
        validFrom: data.validFrom,
        validTo: mode === "special" ? data.validTo : data.validTo || getMaxDate(),
        createdBy: currentUser.employeeID,
        createdAt: new Date().toISOString(),
        updatedBy: currentUser.employeeID,
        updatedAt: new Date().toISOString(),
      };

      if (mode === "special") {
        payload.scheduleId = null;
        payload.specialCaseTypeId = parseInt(specialData.caseTypeId);
        payload.specialEntryTime = specialData.entryTime;
        payload.specialExitTime = specialData.exitTime;
        payload.specialHasLunchBreak = specialData.hasLunchBreak;
        payload.specialLunchStart = specialData.hasLunchBreak ? specialData.lunchStart : null;
        payload.specialLunchEnd = specialData.hasLunchBreak ? specialData.lunchEnd : null;
        payload.specialReason = specialData.reason || null;
        payload.specialDocumentReference = specialData.documentReference || null;
        payload.specialRequiresApproval = specialData.requiresApproval;
      } else {
        payload.scheduleId = parseInt(data.scheduleId);
      }

      logger.debug("AssignScheduleForm", "Creando nuevo horario:", payload);
      const createRes = await HorariosEmpleadosAPI.create(payload);
      
      if (createRes.status === "error") {
        throw new Error(handleApiError(createRes.error));
      }
      return createRes.data;
    },
    onSuccess: () => {
      const message = mode === "special"
        ? "Horario especial asignado exitosamente. Al terminar su vigencia el empleado volverá a su horario anterior."
        : existingEmployeeSchedule 
        ? "Horario actualizado exitosamente. El horario anterior ha sido vencido."
        : "Horario asignado exitosamente";
      
      toast({
        title: message,
        description: `El horario ha sido ${existingEmployeeSchedule ? 'actualizado' : 'asignado'} al empleado`,
      });
      
      // Invalidar las queries relevantes
      queryClient.invalidateQueries({ queryKey: ["employee-details"] });
      queryClient.invalidateQueries({ queryKey: ["employee-schedules"] });
      
      resetForm();
      onScheduleAssigned();
    },
    onError: (error: unknown) => {
      toast({
        title: `Error al ${existingEmployeeSchedule ? 'actualizar' : 'asignar'} horario`,
        description: parseApiError(error).message,
        variant: "destructive",
      });
    },
  });

  const specialEndMissing = mode === "special" && (!formData.validTo || formData.validTo === getMaxDate());
  const validityError = specialEndMissing
    ? "Para un horario especial debe indicar la fecha de término (Válido Hasta)."
    : dateRangeError(formData.validFrom, formData.validTo, { fromLabel: "Válido Desde", toLabel: "Válido Hasta" });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!employee) {
      toast({
        title: "Error",
        description: "Por favor complete todos los campos requeridos",
        variant: "destructive",
      });
      return;
    }

    if (mode === "catalog") {
      const selectedSchedule = schedules.find(s => s.scheduleId?.toString() === formData.scheduleId);
      if (!formData.scheduleId || !selectedSchedule) {
        toast({
          title: "Error",
          description: "Horario seleccionado no válido",
          variant: "destructive",
        });
        return;
      }
    } else {
      if (!specialData.caseTypeId || !specialData.entryTime || !specialData.exitTime
          || (specialData.hasLunchBreak && (!specialData.lunchStart || !specialData.lunchEnd))) {
        toast({
          title: "Error",
          description: "Complete tipo de caso, entrada, salida y almuerzo (si aplica) del horario especial",
          variant: "destructive",
        });
        return;
      }
    }

    if (validityError) {
      toast({ title: "Error", description: validityError, variant: "destructive" });
      return;
    }

    // Validar que la fecha de inicio sea al menos mañana si hay horario existente (el especial puede iniciar hoy)
    if (existingEmployeeSchedule && mode === "catalog") {
      const tomorrow = getTomorrow();
      if (formData.validFrom < tomorrow) {
        toast({
          title: "Error",
          description: "Cuando se reemplaza un horario existente, la fecha de inicio debe ser al menos mañana",
          variant: "destructive",
        });
        return;
      }
    }

    assignScheduleMutation.mutate(formData);
  };

  const selectedSchedule = schedules.find(s => s.scheduleId?.toString() === formData.scheduleId);

  // Manejar cierre del diálogo
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      resetForm();
    }
    onOpenChange(open);
  };

  const guard = useDirtyCloseGuard(open, () => handleOpenChange(false));

  const hasExistingSchedule = !!existingEmployeeSchedule;

  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) handleOpenChange(true);
        else guard.requestClose();
      }}
    >
      <DialogContent {...guard.dirtyProps} className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {hasExistingSchedule ? "Reemplazar Horario" : "Asignar Horario"}
          </DialogTitle>
          <DialogDescription>
            {hasExistingSchedule 
              ? `Reemplace el horario actual de ${employee?.fullName}. El horario anterior vencerá hoy.`
              : `Asigne un horario a ${employee?.fullName}`
            }
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Información del empleado */}
          <div className="grid grid-cols-2 gap-4 p-4 bg-background rounded-lg">
            <div>
              <Label className="text-sm font-medium">Empleado</Label>
              <div className="text-sm text-muted-foreground mt-1">{employee?.fullName}</div>
            </div>
            <div>
              <Label className="text-sm font-medium">Departamento</Label>
              <div className="text-sm text-muted-foreground mt-1">{employee?.departmentName || "—"}</div>
            </div>
            <div>
              <Label className="text-sm font-medium">Email</Label>
              <div className="text-sm text-muted-foreground mt-1">{employee?.email || "—"}</div>
            </div>
            <div>
              <Label className="text-sm font-medium">Tipo de contrato</Label>
              <div className="text-sm text-muted-foreground mt-1">{employee?.contractType || "—"}</div>
            </div>
          </div>

          {/* Información del horario actual (si existe) */}
          {hasExistingSchedule && (
            <div className="p-3 bg-warning/10 border border-warning/30 rounded-lg">
              <h4 className="font-medium text-sm mb-2 text-warning">Horario Actual</h4>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <span className="text-warning">Horario:</span>
                  <div className="font-medium">{existingEmployeeSchedule.schedule?.name || "—"}</div>
                </div>
                <div>
                  <span className="text-warning">Horas:</span>
                  <div className="font-medium">
                    {fmtTime(existingEmployeeSchedule.schedule?.startTime)} - {fmtTime(existingEmployeeSchedule.schedule?.endTime)}
                  </div>
                </div>
                <div>
                  <span className="text-warning">Válido desde:</span>
                  <div className="font-medium">{existingEmployeeSchedule.validFrom || "—"}</div>
                </div>
                <div>
                  <span className="text-warning">Válido hasta:</span>
                  <div className="font-medium text-destructive">Hoy (se vencerá)</div>
                </div>
              </div>
            </div>
          )}

          {/* Catálogo vs. horario especial individual */}
          <div className="space-y-2">
            <Label>Tipo de horario <span className="text-destructive">*</span></Label>
            <div className="flex gap-2 flex-wrap">
              <Button type="button" size="sm" variant={mode === "catalog" ? "default" : "outline"}
                onClick={() => {
                  setMode("catalog");
                  setFormData(f => ({ ...f, validTo: f.validTo || getMaxDate() }));
                }} disabled={assignScheduleMutation.isPending}>
                Horario del catálogo
              </Button>
              <Button type="button" size="sm" variant={mode === "special" ? "default" : "outline"}
                onClick={() => {
                  setMode("special");
                  setFormData(f => ({ ...f, validTo: f.validTo === getMaxDate() ? "" : f.validTo }));
                }} disabled={assignScheduleMutation.isPending}>
                Horario especial 
              </Button>
            </div>
          </div>

          {mode === "special" && (
            <div className="space-y-3 p-3 border rounded-lg">
              <div className="space-y-2">
                <Label htmlFor="specialCaseType">Tipo de caso <span className="text-destructive">*</span></Label>
                <Select
                  value={specialData.caseTypeId}
                  onValueChange={(value) => setSpecialData(f => ({ ...f, caseTypeId: value }))}
                  disabled={assignScheduleMutation.isPending}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccione el tipo de caso" />
                  </SelectTrigger>
                  <SelectContent>
                    {caseTypes.map((ct: any) => (
                      <SelectItem key={ct.typeId} value={String(ct.typeId)}>{ct.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="specialEntryTime">Entrada <span className="text-destructive">*</span></Label>
                  <Input id="specialEntryTime" type="time" value={specialData.entryTime}
                    onChange={(e) => setSpecialData(f => ({ ...f, entryTime: e.target.value }))}
                    disabled={assignScheduleMutation.isPending} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="specialExitTime">Salida <span className="text-destructive">*</span></Label>
                  <Input id="specialExitTime" type="time" value={specialData.exitTime}
                    onChange={(e) => setSpecialData(f => ({ ...f, exitTime: e.target.value }))}
                    disabled={assignScheduleMutation.isPending} />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={specialData.hasLunchBreak}
                  onCheckedChange={(v) => setSpecialData(f => ({ ...f, hasLunchBreak: v }))}
                  disabled={assignScheduleMutation.isPending} />
                <Label>Tiene almuerzo (jornada partida)</Label>
              </div>
              {specialData.hasLunchBreak && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="specialLunchStart">Salida almuerzo <span className="text-destructive">*</span></Label>
                    <Input id="specialLunchStart" type="time" value={specialData.lunchStart}
                      onChange={(e) => setSpecialData(f => ({ ...f, lunchStart: e.target.value }))}
                      disabled={assignScheduleMutation.isPending} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="specialLunchEnd">Regreso almuerzo <span className="text-destructive">*</span></Label>
                    <Input id="specialLunchEnd" type="time" value={specialData.lunchEnd}
                      onChange={(e) => setSpecialData(f => ({ ...f, lunchEnd: e.target.value }))}
                      disabled={assignScheduleMutation.isPending} />
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="specialReason">Motivo</Label>
                <Input id="specialReason" value={specialData.reason}
                  onChange={(e) => setSpecialData(f => ({ ...f, reason: e.target.value }))}
                  placeholder="Ej. Sustitución, licencia por maternidad…"
                  disabled={assignScheduleMutation.isPending} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="specialDocumentReference">Referencia documental</Label>
                <Input id="specialDocumentReference" value={specialData.documentReference}
                  onChange={(e) => setSpecialData(f => ({ ...f, documentReference: e.target.value }))}
                  placeholder="Ej. Memorando Nro. UTA-XXX-2026-000-M"
                  disabled={assignScheduleMutation.isPending} />
              </div>
            </div>
          )}

          {/* Selección de horario del catálogo */}
          {mode === "catalog" && (
          <div className="space-y-2">
            <Label htmlFor="scheduleId">
              {hasExistingSchedule ? "Nuevo Horario *" : "Horario *"}
            </Label>
            <Select
              value={formData.scheduleId} 
              onValueChange={(value) => setFormData(f => ({ ...f, scheduleId: value }))}
              disabled={assignScheduleMutation.isPending}
            >
              <SelectTrigger>
                <SelectValue placeholder="Seleccione un horario" />
              </SelectTrigger>
              <SelectContent>
                {schedules
                  .filter(schedule => schedule.isActive !== false)
                  .map(schedule => (
                    <SelectItem key={schedule.scheduleId} value={schedule.scheduleId!.toString()}>
                      {schedule.name} ({fmtTime(schedule.startTime)} - {fmtTime(schedule.endTime)})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          )}

          {/* Detalles del horario seleccionado */}
          {selectedSchedule && (
            <div className="p-3 bg-primary/10 rounded-lg">
              <h4 className="font-medium text-sm mb-2">
                {hasExistingSchedule ? "Detalles del Nuevo Horario:" : "Detalles del Horario:"}
              </h4>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  <span className="text-muted-foreground">Nombre:</span>
                  <div className="font-medium">{selectedSchedule.name}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Horario:</span>
                  <div className="font-medium">
                    {fmtTime(selectedSchedule.startTime)} - {fmtTime(selectedSchedule.endTime)}
                  </div>
                </div>
                {selectedSchedule.description && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground">Descripción:</span>
                    <div className="font-medium">{selectedSchedule.description}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Fechas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="validFrom">Válido Desde <span className="text-destructive">*</span></Label>
              <Input
                id="validFrom"
                type="date"
                value={formData.validFrom}
                onChange={(e) => setFormData(f => ({ ...f, validFrom: e.target.value }))}
                required
                disabled={assignScheduleMutation.isPending}
                min={hasExistingSchedule && mode === "catalog" ? getTomorrow() : getToday()}
                max={formData.validTo && formData.validTo !== getMaxDate() ? formData.validTo : undefined}
              />
              {hasExistingSchedule && mode === "catalog" && (
                <p className="text-xs text-muted-foreground">Mínimo: mañana (para reemplazar horario actual)</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="validTo">
                Válido Hasta{mode === "special" && <span className="text-destructive"> *</span>}
              </Label>
              <Input
                id="validTo"
                type="date"
                value={formData.validTo}
                onChange={(e) => setFormData(f => ({ ...f, validTo: e.target.value }))}
                min={formData.validFrom}
                required={mode === "special"}
                disabled={assignScheduleMutation.isPending}
              />
              {validityError && <p role="alert" className="text-xs text-destructive">{validityError}</p>}
              {mode === "special" ? (
                <p className="text-xs text-muted-foreground">
                  Obligatoria. Después de esta fecha el empleado vuelve a su horario anterior.
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">Deje en 31/12/9999 para horario permanente</p>
              )}
            </div>
          </div>

          {/* Resumen de cambios */}
          {hasExistingSchedule && mode === "special" && (
            <div className="alert-info rounded-md border p-3 text-sm" role="status">
              El horario actual no se vence: el horario especial rige hasta la fecha indicada y luego el empleado
              vuelve a su horario anterior.
            </div>
          )}
          {hasExistingSchedule && mode === "catalog" && (
            <div className="p-3 bg-success/10 border border-success/30 rounded-lg">
              <h4 className="font-medium text-sm mb-2 text-success">Resumen de Cambios</h4>
              <ul className="text-sm text-success space-y-1">
                <li>• El horario actual vencerá hoy</li>
                <li>• El nuevo horario comenzará el {formData.validFrom}</li>
                <li>• El empleado tendrá un historial completo de horarios</li>
              </ul>
            </div>
          )}

          {/* Acciones */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={assignScheduleMutation.isPending}
            >
              Cancelar
            </Button>
            <Button 
              type="submit" 
              disabled={assignScheduleMutation.isPending || !!validityError || (mode === "catalog" ? !formData.scheduleId : !specialData.caseTypeId || !specialData.entryTime || !specialData.exitTime)}
            >
              {assignScheduleMutation.isPending 
                ? hasExistingSchedule ? "Actualizando..." : "Asignando..." 
                : hasExistingSchedule ? "Reemplazar Horario" : "Asignar Horario"
              }
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
    <UnsavedChangesDialog open={guard.confirmOpen} onClose={guard.closeConfirm} onConfirmExit={guard.confirmExit} />
    </>
  );
}