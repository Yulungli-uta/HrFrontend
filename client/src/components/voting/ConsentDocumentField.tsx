import { useRef, useState } from "react";
import { FileText, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowAction } from "@/components/ui/row-action";
import { useToast } from "@/hooks/use-toast";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { formatDateTime } from "@/lib/clock";
import { formatFileSize } from "@/lib/docflow/formatters";
import { useDeleteConsentDocument, useUploadConsentDocument, useViewConsentDocument } from "@/features/voting/hooks";
import type { ConsentDocument } from "@/features/voting/types";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

const MAX_BYTES = 5 * 1024 * 1024;

interface ConsentDocumentFieldProps {
  /** Evento ya creado; null mientras se crea (el PDF se carga al editarlo). */
  eventId: number | null;
  document: ConsentDocument | null;
  /** Sin permiso de cambio: evento fuera de borrador o con envíos reales. */
  disabled: boolean;
}

/** PDF de consentimiento del evento: cargar, reemplazar, ver y quitar. Se sube al instante, aparte del guardado del formulario. */
export function ConsentDocumentField({ eventId, document, disabled }: ConsentDocumentFieldProps) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const upload = useUploadConsentDocument(eventId ?? 0);
  const remove = useDeleteConsentDocument(eventId ?? 0);
  const view = useViewConsentDocument();
  const busy = upload.isPending || remove.isPending;

  if (eventId === null) {
    return (
      <p className="text-xs text-muted-foreground">
        El PDF de consentimiento (opcional, máximo 5 MB) se carga después de crear el evento: edítelo desde su detalle.
      </p>
    );
  }

  const onFile = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!file.name.toLowerCase().endsWith(".pdf") || (file.type !== "" && file.type !== "application/pdf")) {
      setError("Seleccione un archivo PDF.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("El PDF no puede superar 5 MB.");
      return;
    }
    upload.mutate(file, {
      onSuccess: () => toast({ title: "Documento de consentimiento cargado" }),
      onError: (e) => setError(parseApiError(e, "No se pudo cargar el PDF.")),
    });
  };

  const open = () => {
    setError(null);
    view.mutate(eventId, {
      onSuccess: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank", "noopener");
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      onError: (e) => setError(parseApiError(e, "No se pudo abrir el PDF.")),
    });
  };

  const confirm = () =>
    remove.mutate(undefined, {
      onSuccess: () => {
        setConfirmRemove(false);
        toast({ title: "Documento de consentimiento quitado" });
      },
      onError: (e) => {
        setConfirmRemove(false);
        setError(parseApiError(e, "No se pudo quitar el PDF."));
      },
    });

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium leading-none">PDF de consentimiento</p>
      {document ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border p-2">
          <FileText className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="break-all text-sm font-medium">{document.fileName}</p>
            <p className="text-xs text-muted-foreground">
              {formatFileSize(document.sizeBytes)} · cargado el {formatDateTime(document.uploadedAt)}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <RowAction action="view" label="Ver PDF" loading={view.isPending} onClick={open} />
            {!disabled && <RowAction action="delete" label="Quitar PDF" disabled={busy} onClick={() => setConfirmRemove(true)} />}
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Sin PDF. El votante verá solo el texto de consentimiento.</p>
      )}
      {!disabled && (
        <div>
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; onFile(f); }} />
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>
            {upload.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
            {document ? "Reemplazar PDF" : "Cargar PDF"}
          </Button>
          <p className="mt-1 text-xs text-muted-foreground">Solo PDF, máximo 5 MB. Se muestra al votante dentro de una ventana, antes del formulario.</p>
        </div>
      )}
      {error && (
        <p role="alert" className="alert-error text-sm">
          {error}
        </p>
      )}
      <ConfirmActionDialog
        open={confirmRemove}
        title="¿Quitar el PDF de consentimiento?"
        description="El votante dejará de ver el documento; si el evento no tiene texto de consentimiento, no podrá pasar a Listo."
        confirmLabel="Quitar"
        busy={remove.isPending}
        onConfirm={confirm}
        onCancel={() => setConfirmRemove(false)}
      />
    </div>
  );
}
