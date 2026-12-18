import { useDirtyCloseGuard } from "@/hooks/useDirtyCloseGuard";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";
import { useEffect, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Texto del botón de confirmación. */
  confirmLabel: string;
  /** Si se indica, pide además una fecha (p. ej. fecha de caducidad). */
  dateLabel?: string;
  dateDefault?: string;
  /** Texto del campo de motivo. */
  reasonLabel?: string;
  pending?: boolean;
  /** Mensaje de error devuelto por el servidor, si lo hubo. */
  errorMessage?: string | null;
  onConfirm: (values: { reason: string; date: string }) => void;
}

/** Diálogo de confirmación con motivo obligatorio (anular, caducar, reabrir) y fecha opcional. */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  dateLabel,
  dateDefault = "",
  reasonLabel = "Motivo",
  pending = false,
  errorMessage,
  onConfirm,
}: ReasonDialogProps) {
  const [reason, setReason] = useState("");
  const [date, setDate] = useState(dateDefault);

  useEffect(() => {
    if (open) {
      setReason("");
      setDate(dateDefault);
    }
  }, [open, dateDefault]);

  const missingReason = reason.trim() === "";
  const missingDate = !!dateLabel && date === "";

  const guard = useDirtyCloseGuard(open, () => onOpenChange(false));

  return (
    <>
    <Dialog open={open} onOpenChange={(next) => {
        if (pending) return;
        if (next) return;
        guard.requestClose();
      }}>
      <DialogContent {...guard.dirtyProps} className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>

        <div className="space-y-4">
          {dateLabel ? (
            <div className="space-y-2">
              <Label htmlFor="reason-dialog-date">
                {dateLabel} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="reason-dialog-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={pending}
              />
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="reason-dialog-reason">
              {reasonLabel} <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="reason-dialog-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              disabled={pending}
            />
          </div>

          {errorMessage ? (
            <div className="alert-error rounded-md border p-3 text-sm" role="alert">
              {errorMessage}
            </div>
          ) : null}
        </div>

        <DialogFooter className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => onConfirm({ reason: reason.trim(), date })}
            disabled={pending || missingReason || missingDate}
          >
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
      <UnsavedChangesDialog
        open={guard.confirmOpen}
        onClose={guard.closeConfirm}
        onConfirmExit={guard.confirmExit}
      />
    </>
  );
}
