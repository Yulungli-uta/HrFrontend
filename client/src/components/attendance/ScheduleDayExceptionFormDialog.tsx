import { useDirtyCloseGuard } from "@/hooks/useDirtyCloseGuard";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmployeeCombobox } from "@/components/ui/EmployeeCombobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScheduleCombobox } from "@/components/ui/ScheduleCombobox";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { unwrapServerMessage } from "@/lib/api";
import { ScheduleDayExceptionsAPI } from "@/lib/api/services/attendanceControl";
import { errorText, toDateInput } from "@/lib/attendanceControlFormat";
import { todayEcuador } from "@/lib/clock";
import type { ScheduleDayException } from "@/types/attendanceControl";

type ScheduleSource = "catalog" | "special";

interface ScheduleDayExceptionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Excepción a editar; null para crear una nueva. */
  exception: ScheduleDayException | null;
  /** Nombre del horario de catálogo de la excepción en edición (para mostrarlo en el selector). */
  scheduleLabel?: string | null;
}

interface ExceptionFormState {
  employeeId: number | null;
  workDate: string;
  source: ScheduleSource;
  scheduleId: number | null;
  specialScheduleId: string;
  reason: string;
  documentReference: string;
}

function buildForm(exception: ScheduleDayException | null): ExceptionFormState {
  if (!exception) {
    return {
      employeeId: null,
      workDate: todayEcuador(),
      source: "catalog",
      scheduleId: null,
      specialScheduleId: "",
      reason: "",
      documentReference: "",
    };
  }
  return {
    employeeId: exception.employeeId,
    workDate: toDateInput(exception.workDate),
    source: exception.employeeSpecialScheduleId ? "special" : "catalog",
    scheduleId: exception.scheduleId ?? null,
    specialScheduleId: exception.employeeSpecialScheduleId ? String(exception.employeeSpecialScheduleId) : "",
    reason: exception.reason,
    documentReference: exception.documentReference ?? "",
  };
}

/** Alta y edición de una excepción de horario para un día puntual de un empleado. */
export function ScheduleDayExceptionFormDialog({
  open,
  onOpenChange,
  exception,
  scheduleLabel,
}: ScheduleDayExceptionFormDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isEdit = exception !== null;
  const [form, setForm] = useState<ExceptionFormState>(() => buildForm(exception));
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(buildForm(exception));
      setServerError(null);
    }
  }, [open, exception]);

  const set = <K extends keyof ExceptionFormState>(key: K, value: ExceptionFormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const errors = useMemo(() => {
    const list: string[] = [];
    if (!isEdit && !form.employeeId) list.push("Seleccione el empleado.");
    if (!isEdit && !form.workDate) list.push("Indique la fecha.");
    if (form.source === "catalog" && !form.scheduleId) list.push("Seleccione el horario de catálogo.");
    if (form.source === "special" && !/^\d+$/.test(form.specialScheduleId)) {
      list.push("Indique el número del horario especial del empleado.");
    }
    if (form.reason.trim() === "") list.push("El motivo es obligatorio.");
    return list;
  }, [form, isEdit]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const schedule = {
        scheduleId: form.source === "catalog" ? form.scheduleId : null,
        employeeSpecialScheduleId: form.source === "special" ? Number(form.specialScheduleId) : null,
        reason: form.reason.trim(),
        documentReference: form.documentReference.trim() || null,
      };
      if (isEdit && exception) {
        return unwrapServerMessage(await ScheduleDayExceptionsAPI.update(exception.exceptionId, schedule));
      }
      return unwrapServerMessage(
        await ScheduleDayExceptionsAPI.create({
          ...schedule,
          employeeId: form.employeeId as number,
          workDate: form.workDate,
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["schedule-day-exceptions"] });
      toast({ title: isEdit ? "Excepción actualizada" : "Excepción creada" });
      onOpenChange(false);
    },
    onError: (error: unknown) => setServerError(errorText(error)),
  });

  const pending = saveMutation.isPending;

  const guard = useDirtyCloseGuard(open, () => onOpenChange(false));

  return (
    <>
    <Dialog open={open} onOpenChange={(next) => {
        if (pending) return;
        if (next) return;
        guard.requestClose();
      }}>
      <DialogContent {...guard.dirtyProps} className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar excepción de horario" : "Nueva excepción de horario"}</DialogTitle>
          <DialogDescription>
            Cambia el horario de un empleado solo para un día puntual, sin tocar su horario habitual.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>
              Empleado {!isEdit && <span className="text-destructive">*</span>}
            </Label>
            {isEdit ? (
              <p className="text-sm font-medium">
                {exception?.employeeName ?? `Empleado ${exception?.employeeId}`}
                {exception?.employeeIdCard ? <span className="text-muted-foreground"> · {exception.employeeIdCard}</span> : null}
              </p>
            ) : (
              <EmployeeCombobox
                value={form.employeeId}
                onSelect={(id) => set("employeeId", id)}
                disabled={pending}
                placeholder="Buscar por cédula o nombre"
              />
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="exc-date">
              Fecha {!isEdit && <span className="text-destructive">*</span>}
            </Label>
            <Input
              id="exc-date"
              type="date"
              value={form.workDate}
              onChange={(e) => set("workDate", e.target.value)}
              disabled={pending || isEdit}
            />
            {isEdit && <p className="text-xs text-muted-foreground">Para cambiar el empleado o el día, anule la excepción y cree otra.</p>}
          </div>

          <div className="space-y-2">
            <Label>
              Horario <span className="text-destructive">*</span>
            </Label>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Origen del horario">
              <Button
                type="button"
                size="sm"
                variant={form.source === "catalog" ? "default" : "outline"}
                aria-pressed={form.source === "catalog"}
                onClick={() => set("source", "catalog")}
                disabled={pending}
              >
                Horario de catálogo
              </Button>
              <Button
                type="button"
                size="sm"
                variant={form.source === "special" ? "default" : "outline"}
                aria-pressed={form.source === "special"}
                onClick={() => set("source", "special")}
                disabled={pending}
              >
                Horario especial del empleado
              </Button>
            </div>
            {form.source === "catalog" ? (
              <ScheduleCombobox
                value={form.scheduleId}
                label={scheduleLabel ?? null}
                onSelect={(id) => set("scheduleId", id)}
                disabled={pending}
                placeholder="Seleccione un horario"
              />
            ) : (
              <div className="space-y-1">
                <Input
                  inputMode="numeric"
                  aria-label="Número del horario especial del empleado"
                  value={form.specialScheduleId}
                  onChange={(e) => set("specialScheduleId", e.target.value.replace(/\D/g, ""))}
                  placeholder="Número del horario especial"
                  disabled={pending}
                />
                <p className="text-xs text-muted-foreground">
                  Debe ser un horario especial ya asignado a este empleado (se ve en Asignación de horarios).
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="exc-reason">
              Motivo <span className="text-destructive">*</span>
            </Label>
            <Textarea id="exc-reason" rows={2} maxLength={500} value={form.reason} onChange={(e) => set("reason", e.target.value)} disabled={pending} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="exc-doc">Documento de respaldo</Label>
            <Input
              id="exc-doc"
              value={form.documentReference}
              onChange={(e) => set("documentReference", e.target.value)}
              placeholder="Ej. Memorando Nro. UTA-XXX-2026-000-M"
              maxLength={200}
              disabled={pending}
            />
          </div>

          {errors.length > 0 && (
            <div className="alert-warning rounded-md border p-3 text-sm" role="status">
              <ul className="list-disc space-y-1 pl-4">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            </div>
          )}

          {serverError && (
            <div className="alert-error rounded-md border p-3 text-sm" role="alert">
              {serverError}
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => saveMutation.mutate()} disabled={pending || errors.length > 0}>
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
      <UnsavedChangesDialog
        open={guard.confirmOpen}
        onClose={guard.closeConfirm}
        onConfirmExit={guard.confirmExit}
        onSave={errors.length > 0 ? undefined : () => { guard.closeConfirm(); saveMutation.mutate(); }}
        isSaving={pending}
      />
    </>
  );
}
