import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export const CANCEL_REASON_MIN = 5;
export const CANCEL_REASON_MAX = 500;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** Texto del botón destructivo, p. ej. "Cancelar planificación". */
  confirmLabel: string;
  isPending: boolean;
  /** Mensaje exacto devuelto por el backend (p. ej. 409). */
  errorMessage?: string | null;
  onConfirm: (reason: string) => void;
};

/** Diálogo con motivo obligatorio (5 a 500 caracteres) para cancelar un plan o un empleado del plan. */
export default function CancelReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  isPending,
  errorMessage,
  onConfirm,
}: Props) {
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (open) setReason("");
  }, [open]);

  const trimmed = reason.trim();
  const tooShort = trimmed.length < CANCEL_REASON_MIN;

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!isPending) onOpenChange(next); }}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="cancel-reason">Motivo (obligatorio)</Label>
          <Textarea
            id="cancel-reason"
            value={reason}
            maxLength={CANCEL_REASON_MAX}
            rows={4}
            onChange={(e) => setReason(e.target.value)}
            placeholder={`Entre ${CANCEL_REASON_MIN} y ${CANCEL_REASON_MAX} caracteres`}
          />
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{tooShort && reason.length > 0 ? `Mínimo ${CANCEL_REASON_MIN} caracteres.` : ""}</span>
            <span>
              {reason.length}/{CANCEL_REASON_MAX}
            </span>
          </div>
        </div>

        {errorMessage && <p className="alert-error text-sm">{errorMessage}</p>}

        <DialogFooter className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            Cerrar
          </Button>
          <Button variant="destructive" onClick={() => onConfirm(trimmed)} disabled={tooShort || isPending}>
            {isPending ? "Cancelando..." : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
