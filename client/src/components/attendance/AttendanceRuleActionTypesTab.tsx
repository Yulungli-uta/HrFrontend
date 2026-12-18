import { useDirtyCloseGuard } from "@/hooks/useDirtyCloseGuard";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { RecordCard } from "@/components/ui/RecordCard";
import { RowAction } from "@/components/ui/row-action";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { ACTION_PERMISSIONS } from "@/features/actionPermissions";
import { useActionPermission } from "@/hooks/useActionPermission";
import { unwrapServerMessage } from "@/lib/api";
import { AttendanceRulesAPI } from "@/lib/api/services/attendanceControl";
import { PersonnelActionTypeAPI } from "@/lib/api/services/contracts";
import { errorText } from "@/lib/attendanceControlFormat";
import type {
  AttendanceCatalogItem,
  AttendanceRuleActionRole,
  AttendanceRuleActionType,
} from "@/types/attendanceControl";

const QUERY_KEY = ["attendance-rules", "action-types"] as const;

interface FormState {
  actionTypeId: string;
  role: AttendanceRuleActionRole;
  caseTypeId: string;
  targetActionTypeId: string;
  isActive: boolean;
  notes: string;
}

const EMPTY_FORM: FormState = {
  actionTypeId: "",
  role: "CREATES",
  caseTypeId: "",
  targetActionTypeId: "",
  isActive: true,
  notes: "",
};

function roleText(item: AttendanceRuleActionType): string {
  return item.role === "CREATES"
    ? `Crea regla de caso: ${item.caseTypeLabel ?? item.caseTypeName ?? "—"}`
    : `Finaliza acciones de tipo: ${item.targetActionTypeName ?? "—"}`;
}

interface AttendanceRuleActionTypesTabProps {
  caseTypes: AttendanceCatalogItem[];
}

/** Mantenimiento del mapeo tipo de acción de personal → regla de asistencia (crea o finaliza). */
export function AttendanceRuleActionTypesTab({ caseTypes }: AttendanceRuleActionTypesTabProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { can } = useActionPermission();
  const canEdit = can(ACTION_PERMISSIONS.ATTENDANCE_RULES_UPDATE);

  const [editing, setEditing] = useState<AttendanceRuleActionType | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [serverError, setServerError] = useState<string | null>(null);

  const mappingsQuery = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => unwrapServerMessage(await AttendanceRulesAPI.actionTypes(false)),
  });

  const actionTypesQuery = useQuery({
    queryKey: ["personnel-action-types", "all"],
    queryFn: async () => unwrapServerMessage(await PersonnelActionTypeAPI.getAll()),
    staleTime: 5 * 60_000,
  });

  const actionTypes = (actionTypesQuery.data ?? []).filter((t) => t.isActive);
  const items = mappingsQuery.data ?? [];

  useEffect(() => {
    if (!dialogOpen) return;
    setServerError(null);
    setForm(
      editing
        ? {
            actionTypeId: String(editing.actionTypeId),
            role: editing.role,
            caseTypeId: editing.caseTypeId ? String(editing.caseTypeId) : "",
            targetActionTypeId: editing.targetActionTypeId ? String(editing.targetActionTypeId) : "",
            isActive: editing.isActive,
            notes: editing.notes ?? "",
          }
        : EMPTY_FORM
    );
  }, [dialogOpen, editing]);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (item: AttendanceRuleActionType) => {
    setEditing(item);
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        actionTypeId: Number(form.actionTypeId),
        role: form.role,
        caseTypeId: form.role === "CREATES" ? Number(form.caseTypeId) : null,
        targetActionTypeId: form.role === "FINALIZES" ? Number(form.targetActionTypeId) : null,
        isActive: form.isActive,
        notes: form.notes.trim() || null,
      };
      return unwrapServerMessage(
        editing
          ? await AttendanceRulesAPI.updateActionType(editing.actionTypeRuleId, payload)
          : await AttendanceRulesAPI.createActionType(payload)
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast({ title: editing ? "Relación actualizada" : "Relación creada" });
      setDialogOpen(false);
    },
    onError: (error: unknown) => setServerError(errorText(error)),
  });

  const invalid =
    !form.actionTypeId ||
    (form.role === "CREATES" && !form.caseTypeId) ||
    (form.role === "FINALIZES" && !form.targetActionTypeId);
  const pending = saveMutation.isPending;

  const guard = useDirtyCloseGuard(dialogOpen, () => setDialogOpen(false));

  return (
    <Card className="max-md:border-0 max-md:bg-transparent max-md:shadow-none">
      <CardHeader>
        <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle>Tipos de acción</CardTitle>
            <CardDescription>
              Qué acciones de personal crean una regla de asistencia y cuáles finalizan las de otro tipo.
            </CardDescription>
          </div>
          {canEdit && (
            <Button type="button" onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Nueva relación
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="max-md:p-0">
        {mappingsQuery.isError ? (
          <div className="alert-error rounded-md border p-3 text-sm" role="alert">
            {errorText(mappingsQuery.error)}
          </div>
        ) : mappingsQuery.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando…
          </div>
        ) : (
          <ResponsiveDataView
            items={items}
            getKey={(i) => i.actionTypeRuleId}
            empty={
              <div className="empty-state">
                <p className="empty-state-title">No hay relaciones configuradas.</p>
              </div>
            }
            renderCard={(i) => (
              <RecordCard
                tone={i.isActive ? "success" : "muted"}
                title={<span className="break-words">{i.actionTypeName ?? `Tipo ${i.actionTypeId}`}</span>}
                subtitle={roleText(i)}
                badges={<StatusBadge tone={i.isActive ? "success" : "neutral"}>{i.isActive ? "Activo" : "Inactivo"}</StatusBadge>}
                actions={canEdit ? <RowAction action="edit" touch onClick={() => openEdit(i)} /> : undefined}
              />
            )}
            renderTable={() => (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo de acción</TableHead>
                    <TableHead>Efecto</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Notas</TableHead>
                    <TableHead>Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((i) => (
                    <TableRow key={i.actionTypeRuleId}>
                      <TableCell className="font-medium">{i.actionTypeName ?? `Tipo ${i.actionTypeId}`}</TableCell>
                      <TableCell>{roleText(i)}</TableCell>
                      <TableCell>
                        <StatusBadge tone={i.isActive ? "success" : "neutral"}>{i.isActive ? "Activo" : "Inactivo"}</StatusBadge>
                      </TableCell>
                      <TableCell>{i.notes ?? "—"}</TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          {canEdit && <RowAction action="edit" onClick={() => openEdit(i)} />}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          />
        )}
      </CardContent>

      <Dialog
        open={dialogOpen}
        onOpenChange={(next) => {
          if (pending || next) return;
          guard.requestClose();
        }}
      >
        <DialogContent {...guard.dirtyProps} className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar relación" : "Nueva relación"}</DialogTitle>
            <DialogDescription>
              Defina si la acción crea una regla de asistencia de un tipo de caso o finaliza las acciones de otro tipo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="map-action-type">
                Tipo de acción <span className="text-destructive">*</span>
              </Label>
              <Select value={form.actionTypeId} onValueChange={(v) => setForm((f) => ({ ...f, actionTypeId: v }))} disabled={pending || !!editing}>
                <SelectTrigger id="map-action-type">
                  <SelectValue placeholder="Seleccione el tipo de acción" />
                </SelectTrigger>
                <SelectContent>
                  {actionTypes.map((t) => (
                    <SelectItem key={t.personnelActionTypeId} value={String(t.personnelActionTypeId)}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Efecto</Label>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Efecto">
                <Button
                  type="button"
                  size="sm"
                  variant={form.role === "CREATES" ? "default" : "outline"}
                  aria-pressed={form.role === "CREATES"}
                  onClick={() => setForm((f) => ({ ...f, role: "CREATES" }))}
                  disabled={pending}
                >
                  Crea regla de caso
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={form.role === "FINALIZES" ? "default" : "outline"}
                  aria-pressed={form.role === "FINALIZES"}
                  onClick={() => setForm((f) => ({ ...f, role: "FINALIZES" }))}
                  disabled={pending}
                >
                  Finaliza acciones de tipo
                </Button>
              </div>
            </div>

            {form.role === "CREATES" ? (
              <div className="space-y-2">
                <Label htmlFor="map-case-type">
                  Tipo de caso <span className="text-destructive">*</span>
                </Label>
                <Select value={form.caseTypeId} onValueChange={(v) => setForm((f) => ({ ...f, caseTypeId: v }))} disabled={pending}>
                  <SelectTrigger id="map-case-type">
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
            ) : (
              <div className="space-y-2">
                <Label htmlFor="map-target">
                  Tipo de acción que finaliza <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={form.targetActionTypeId}
                  onValueChange={(v) => setForm((f) => ({ ...f, targetActionTypeId: v }))}
                  disabled={pending}
                >
                  <SelectTrigger id="map-target">
                    <SelectValue placeholder="Seleccione el tipo de acción" />
                  </SelectTrigger>
                  <SelectContent>
                    {actionTypes.map((t) => (
                      <SelectItem key={t.personnelActionTypeId} value={String(t.personnelActionTypeId)}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Switch id="map-active" checked={form.isActive} onCheckedChange={(v) => setForm((f) => ({ ...f, isActive: v }))} disabled={pending} />
              <Label htmlFor="map-active">Activo</Label>
            </div>

            <div className="space-y-2">
              <Label htmlFor="map-notes">Notas</Label>
              <Textarea id="map-notes" rows={2} maxLength={500} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} disabled={pending} />
            </div>

            {serverError && (
              <div className="alert-error rounded-md border p-3 text-sm" role="alert">
                {serverError}
              </div>
            )}
          </div>

          <DialogFooter className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => saveMutation.mutate()} disabled={pending || invalid}>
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
        onSave={invalid ? undefined : () => { guard.closeConfirm(); saveMutation.mutate(); }}
        isSaving={pending}
      />
    </Card>
  );
}
