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
import { FormGrid } from "@/components/ui/form-grid";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { WeekdaysToggle } from "@/components/attendance/WeekdaysToggle";
import { useToast } from "@/hooks/use-toast";
import { AttendanceRulesAPI } from "@/lib/api/services/attendanceControl";
import { unwrapServerMessage } from "@/lib/api";
import { DEFAULT_WEEKDAYS, errorText, hhmm, toDateInput, toTimeSpan } from "@/lib/attendanceControlFormat";
import { dateRangeError } from "@/lib/dateRangeValidation";
import { todayEcuador } from "@/lib/clock";
import type {
  AttendanceCatalogItem,
  AttendanceCoverageType,
  AttendanceRule,
} from "@/types/attendanceControl";

interface AttendanceRuleFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Regla a editar; null para crear una nueva. */
  rule: AttendanceRule | null;
  caseTypes: AttendanceCatalogItem[];
}

interface RuleFormState {
  employeeId: number | null;
  caseTypeId: string;
  coverageType: AttendanceCoverageType;
  timeFrom: string;
  timeTo: string;
  weekdays: string;
  startDate: string;
  endDate: string;
  documentReference: string;
  notes: string;
  issue: boolean;
}

function buildForm(rule: AttendanceRule | null): RuleFormState {
  if (!rule) {
    return {
      employeeId: null,
      caseTypeId: "",
      coverageType: "FULL_DAY",
      timeFrom: "",
      timeTo: "",
      weekdays: DEFAULT_WEEKDAYS,
      startDate: todayEcuador(),
      endDate: "",
      documentReference: "",
      notes: "",
      issue: true,
    };
  }
  return {
    employeeId: rule.employeeId,
    caseTypeId: String(rule.caseTypeId),
    coverageType: rule.coverageType,
    timeFrom: hhmm(rule.timeFrom),
    timeTo: hhmm(rule.timeTo),
    weekdays: rule.weekdays,
    startDate: toDateInput(rule.startDate),
    endDate: toDateInput(rule.endDate),
    documentReference: rule.documentReference ?? "",
    notes: rule.notes ?? "",
    issue: false,
  };
}

/** Alta y edición manual de una regla de asistencia. */
export function AttendanceRuleFormDialog({ open, onOpenChange, rule, caseTypes }: AttendanceRuleFormDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isEdit = rule !== null;
  const [form, setForm] = useState<RuleFormState>(() => buildForm(rule));
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(buildForm(rule));
      setServerError(null);
    }
  }, [open, rule]);

  const set = <K extends keyof RuleFormState>(key: K, value: RuleFormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const errors = useMemo(() => {
    const list: string[] = [];
    if (!isEdit && !form.employeeId) list.push("Seleccione el empleado.");
    if (!form.caseTypeId) list.push("Seleccione el tipo de caso.");
    if (!form.startDate) list.push("Indique la fecha de inicio.");
    const range = dateRangeError(form.startDate, form.endDate, { fromLabel: "Fecha inicio", toLabel: "Fecha fin" });
    if (range) list.push(range);
    if (form.coverageType === "TIME_RANGE") {
      if (!form.timeFrom || !form.timeTo) list.push("Indique la hora desde y la hora hasta.");
      else if (form.timeTo <= form.timeFrom) list.push('La "Hora hasta" debe ser posterior a la "Hora desde".');
    }
    if (!form.weekdays.includes("1")) list.push("Seleccione al menos un día de la semana.");
    if (form.documentReference.trim() === "") list.push("El documento de respaldo es obligatorio.");
    return list;
  }, [form, isEdit]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const common = {
        caseTypeId: Number(form.caseTypeId),
        coverageType: form.coverageType,
        timeFrom: form.coverageType === "TIME_RANGE" ? toTimeSpan(form.timeFrom) : null,
        timeTo: form.coverageType === "TIME_RANGE" ? toTimeSpan(form.timeTo) : null,
        weekdays: form.weekdays,
        startDate: form.startDate,
        endDate: form.endDate || null,
        documentReference: form.documentReference.trim(),
        notes: form.notes.trim() || null,
      };
      if (isEdit && rule) {
        return unwrapServerMessage(await AttendanceRulesAPI.update(rule.ruleId, common));
      }
      return unwrapServerMessage(
        await AttendanceRulesAPI.create({ ...common, employeeId: form.employeeId as number, issue: form.issue })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["attendance-rules"] });
      toast({ title: isEdit ? "Regla actualizada" : "Regla creada" });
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
      <DialogContent {...guard.dirtyProps} className="sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar regla de asistencia" : "Nueva regla de asistencia"}</DialogTitle>
          <DialogDescription>
            La regla indica qué días y horas el empleado queda cubierto (por ejemplo lactancia o teletrabajo) al calcular su asistencia.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>
              Empleado {!isEdit && <span className="text-destructive">*</span>}
            </Label>
            {isEdit ? (
              <p className="text-sm font-medium">
                {rule?.employeeName ?? `Empleado ${rule?.employeeId}`}
                {rule?.employeeIdCard ? <span className="text-muted-foreground"> · {rule.employeeIdCard}</span> : null}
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

          <FormGrid columns={2}>
            <div className="space-y-2">
              <Label htmlFor="rule-case-type">
                Tipo de caso <span className="text-destructive">*</span>
              </Label>
              <Select value={form.caseTypeId} onValueChange={(v) => set("caseTypeId", v)} disabled={pending}>
                <SelectTrigger id="rule-case-type">
                  <SelectValue placeholder="Seleccione el tipo de caso" />
                </SelectTrigger>
                <SelectContent>
                  {caseTypes.map((c) => (
                    <SelectItem key={c.typeId} value={String(c.typeId)}>
                      {c.description || c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>
                Cobertura <span className="text-destructive">*</span>
              </Label>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Cobertura">
                <Button
                  type="button"
                  size="sm"
                  variant={form.coverageType === "FULL_DAY" ? "default" : "outline"}
                  aria-pressed={form.coverageType === "FULL_DAY"}
                  onClick={() => set("coverageType", "FULL_DAY")}
                  disabled={pending}
                >
                  Día completo
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={form.coverageType === "TIME_RANGE" ? "default" : "outline"}
                  aria-pressed={form.coverageType === "TIME_RANGE"}
                  onClick={() => set("coverageType", "TIME_RANGE")}
                  disabled={pending}
                >
                  Rango de horas
                </Button>
              </div>
            </div>
          </FormGrid>

          {form.coverageType === "TIME_RANGE" && (
            <FormGrid columns={2}>
              <div className="space-y-2">
                <Label htmlFor="rule-time-from">
                  Hora desde <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="rule-time-from"
                  type="time"
                  value={form.timeFrom}
                  onChange={(e) => set("timeFrom", e.target.value)}
                  disabled={pending}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rule-time-to">
                  Hora hasta <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="rule-time-to"
                  type="time"
                  value={form.timeTo}
                  onChange={(e) => set("timeTo", e.target.value)}
                  disabled={pending}
                />
              </div>
            </FormGrid>
          )}

          <div className="space-y-2">
            <Label>
              Días de la semana <span className="text-destructive">*</span>
            </Label>
            <WeekdaysToggle value={form.weekdays} onChange={(v) => set("weekdays", v)} disabled={pending} />
          </div>

          <FormGrid columns={2}>
            <div className="space-y-2">
              <Label htmlFor="rule-start">
                Fecha inicio <span className="text-destructive">*</span>
              </Label>
              <Input
                id="rule-start"
                type="date"
                value={form.startDate}
                onChange={(e) => set("startDate", e.target.value)}
                disabled={pending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rule-end">Fecha fin (opcional)</Label>
              <Input
                id="rule-end"
                type="date"
                value={form.endDate}
                min={form.startDate || undefined}
                onChange={(e) => set("endDate", e.target.value)}
                disabled={pending}
              />
              <p className="text-xs text-muted-foreground">Sin fecha fin = permanente.</p>
            </div>
          </FormGrid>

          <div className="space-y-2">
            <Label htmlFor="rule-document">
              Documento de respaldo <span className="text-destructive">*</span>
            </Label>
            <Input
              id="rule-document"
              value={form.documentReference}
              onChange={(e) => set("documentReference", e.target.value)}
              placeholder="Ej. Memorando Nro. UTA-XXX-2026-000-M"
              maxLength={200}
              disabled={pending}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="rule-notes">Notas</Label>
            <Textarea
              id="rule-notes"
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              rows={2}
              maxLength={500}
              disabled={pending}
            />
          </div>

          {!isEdit && (
            <div className="flex items-center gap-2">
              <Switch id="rule-issue" checked={form.issue} onCheckedChange={(v) => set("issue", v)} disabled={pending} />
              <Label htmlFor="rule-issue">Expedir al guardar (si no, queda en borrador)</Label>
            </div>
          )}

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
            {isEdit ? "Guardar cambios" : "Guardar"}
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
