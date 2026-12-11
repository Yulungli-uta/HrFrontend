import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormGrid } from "@/components/ui/form-grid";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { useRefTypesByCategory } from "@/hooks/useRefTypes";
import { useToast } from "@/hooks/use-toast";
import { REF_TYPE_CATEGORIES } from "@/features/refTypeCategories";
import { ContractsRHAPI } from "@/lib/api/services/contracts";
import { parseApiError } from "@/lib/error-handling";
import { addDays, formatDate } from "@/lib/clock";

const INDEFINITE_END = "9999-12-31";

/**
 * Terminación anticipada de un contrato vigente: acorta la fecha de fin con motivo y comentario
 * obligatorios. El servidor valida estado, fechas y permisos; aquí solo se evita enviar datos inválidos.
 */
export function TerminateEarlyDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contractId: number;
  contractCode?: string | null;
  startDate: string;
  endDate: string;
  onTerminated: () => void;
}) {
  const { open, onOpenChange, contractId, contractCode, onTerminated } = props;
  const startDate = props.startDate.slice(0, 10);
  const endDate = props.endDate.slice(0, 10);
  const isIndefinite = endDate === INDEFINITE_END;

  const { toast } = useToast();
  const { data: reasonTypes } = useRefTypesByCategory(REF_TYPE_CATEGORIES.CONTRACT_TERMINATION_REASON);
  const reasons = useMemo(
    () =>
      reasonTypes
        .filter((r) => r.isActive !== false)
        .map((r) => ({ id: Number(r.typeId ?? r.typeID), label: r.description || r.name })),
    [reasonTypes]
  );

  const { setIsFormDirty, handleOpenChange, confirmOpen, confirmExit, closeConfirm } =
    useUnsavedChangesGuard(onOpenChange);

  const [newEndDate, setNewEndDate] = useState("");
  const [reasonId, setReasonId] = useState("");
  const [comment, setComment] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNewEndDate("");
    setReasonId("");
    setComment("");
    setServerError(null);
    setIsFormDirty(false);
  }, [open, setIsFormDirty]);

  const dateError = useMemo(() => {
    if (!newEndDate) return null;
    if (newEndDate < startDate) return "La fecha de fin no puede ser anterior al inicio del contrato.";
    if (newEndDate >= endDate) return "La nueva fecha de fin debe ser anterior a la fecha de fin actual.";
    return null;
  }, [newEndDate, startDate, endDate]);

  const canSubmit = !!newEndDate && !dateError && !!reasonId && comment.trim().length > 0;

  const terminateMut = useMutation({
    mutationFn: async () => {
      const res = await ContractsRHAPI.terminateEarly(contractId, {
        endDate: newEndDate,
        reasonTypeId: Number(reasonId),
        comment: comment.trim(),
      });
      if (res.status !== "success") throw res.error;
    },
    onSuccess: () => {
      toast({ title: "Contrato terminado anticipadamente." });
      setIsFormDirty(false);
      onOpenChange(false);
      onTerminated();
    },
    onError: (err: unknown) => setServerError(parseApiError(err).message),
  });

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>Terminar anticipadamente</DialogTitle>
            <DialogDescription>
              {contractCode ? `Contrato ${contractCode}. ` : ""}
              Vigencia actual: {formatDate(startDate)} - {isIndefinite ? "Indefinido" : formatDate(endDate)}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {serverError && (
              <div className="alert-error rounded-md border p-3 text-sm" role="alert">
                {serverError}
              </div>
            )}

            <FormGrid columns={2}>
              <div className="space-y-2">
                <Label htmlFor="terminate-end-date">
                  Nueva fecha de fin <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="terminate-end-date"
                  type="date"
                  value={newEndDate}
                  min={startDate}
                  max={isIndefinite ? undefined : addDays(endDate, -1)}
                  onChange={(e) => {
                    setNewEndDate(e.target.value);
                    setIsFormDirty(true);
                  }}
                />
                {dateError && <p className="text-xs text-destructive">{dateError}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="terminate-reason">
                  Motivo <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={reasonId || undefined}
                  onValueChange={(v) => {
                    setReasonId(v);
                    setIsFormDirty(true);
                  }}
                >
                  <SelectTrigger id="terminate-reason">
                    <SelectValue placeholder="Seleccione el motivo" />
                  </SelectTrigger>
                  <SelectContent>
                    {reasons.map((r) => (
                      <SelectItem key={r.id} value={String(r.id)}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </FormGrid>

            <div className="space-y-2">
              <Label htmlFor="terminate-comment">
                Comentario <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="terminate-comment"
                value={comment}
                rows={4}
                placeholder="Detalle las circunstancias de la terminación anticipada..."
                onChange={(e) => {
                  setComment(e.target.value);
                  setIsFormDirty(true);
                }}
              />
              {!comment.trim() && <p className="text-xs text-muted-foreground">El comentario es obligatorio y queda en el historial del contrato.</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={terminateMut.isPending}>
              Cancelar
            </Button>
            <Button onClick={() => terminateMut.mutate()} disabled={!canSubmit || terminateMut.isPending}>
              {terminateMut.isPending ? "Procesando..." : "Terminar contrato"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog open={confirmOpen} onClose={closeConfirm} onConfirmExit={confirmExit} />
    </>
  );
}
