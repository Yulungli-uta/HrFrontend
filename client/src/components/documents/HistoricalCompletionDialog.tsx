// src/components/documents/HistoricalCompletionDialog.tsx
// Último paso de "Ingresar Histórico" (contratos y acciones): el usuario elige el estado final
// del registro, sube el documento firmado si lo tiene y, opcionalmente, anexos. El firmado no es
// obligatorio: sin él se guarda igual y se avisa que puede cargarse después desde Corrección.
// El servidor valida el estado elegido (POST .../historical/complete).
import { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { UnsavedChangesDialog } from '@/components/ui/UnsavedChangesDialog';
import { History, Loader2 } from 'lucide-react';
import {
  ReusableDocumentManager,
  type ReusableDocumentManagerHandle,
} from '@/components/ReusableDocumentManager';
import { useDirectoryParams } from '@/hooks/directoryParams/useDirectoryParams';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useToast } from '@/hooks/use-toast';
import { REF_TYPE_CATEGORIES } from '@/features/refTypeCategories';
import type { ApiResponse } from '@/lib/api/core/fetch';
import type { CompleteHistoricalEntryRequest } from '@/types/storedFileVersions';

export type HistoricalStatusOption = {
  value: string;
  label: string;
  hint: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "el contrato" / "la acción": se usa en los textos. */
  subject: string;
  entityId: number;
  directoryCode: string;
  entityType: string;
  statusOptions: HistoricalStatusOption[];
  defaultStatus: string;
  /** Anexos en este paso (las acciones no los piden en su formulario; los contratos sí). */
  showAnnexes?: boolean;
  complete: (id: number, payload: CompleteHistoricalEntryRequest) => Promise<ApiResponse<void>>;
  onCompleted: (finalStatus: string, hasSigned: boolean) => void;
};

export function HistoricalCompletionDialog({
  open,
  onOpenChange,
  subject,
  entityId,
  directoryCode,
  entityType,
  statusOptions,
  defaultStatus,
  showAnnexes = false,
  complete,
  onCompleted,
}: Props) {
  const { toast } = useToast();
  const { params } = useDirectoryParams(directoryCode);
  const signedRef = useRef<ReusableDocumentManagerHandle>(null);
  const annexRef = useRef<ReusableDocumentManagerHandle>(null);

  const [finalStatus, setFinalStatus] = useState(defaultStatus);
  const [comment, setComment] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  // Error del último intento: se muestra dentro del diálogo, junto a los botones (no en un aviso flotante).
  const [error, setError] = useState<{ title: string; detail?: string } | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  // Firmado ya subido en un intento anterior que falló al cerrar: se reutiliza para no duplicarlo.
  const uploadedSignedIdRef = useRef<number | null>(null);

  // Cerrar sin completar deja el registro en BORRADOR sin estado final: siempre se pide confirmar.
  const {
    setIsFormDirty,
    handleOpenChange: guardedOpenChange,
    confirmOpen: unsavedConfirmOpen,
    confirmExit,
    closeConfirm,
  } = useUnsavedChangesGuard(onOpenChange);

  useEffect(() => {
    if (open) {
      setFinalStatus(defaultStatus);
      setComment('');
      setError(null);
      uploadedSignedIdRef.current = null;
      setIsFormDirty(true);
    }
  }, [open, defaultStatus, setIsFormDirty]);

  const fail = (title: string, detail?: string) => setError({ title, detail });

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [error]);

  const handleSave = async () => {
    setError(null);
    setIsSaving(true);
    try {
      // 1. Anexos (mientras el registro sigue en BORRADOR, que es cuando el servidor los acepta).
      if (showAnnexes && (annexRef.current?.getSelectedCount() ?? 0) > 0) {
        const annexes = await annexRef.current!.uploadAll(entityId);
        if (!annexes || annexes.failed > 0 || annexes.uploaded < annexes.total) {
          const detail = annexes?.items?.find((i) => !i.success)?.message ?? annexes?.message;
          fail('No se subieron todos los anexos', detail ?? 'Revise los archivos e intente de nuevo.');
          return;
        }
        annexRef.current!.clearSelected();
      }

      // 2. Documento firmado (opcional).
      let signedStoredFileId: number | null = uploadedSignedIdRef.current;
      if ((signedRef.current?.getSelectedCount() ?? 0) > 0) {
        const signed = await signedRef.current!.uploadAll(entityId);
        signedStoredFileId = signed?.items?.[0]?.storedFile?.fileId ?? null;
        if (!signed || signed.uploaded === 0 || !signedStoredFileId) {
          const detail = signed?.items?.[0]?.message ?? signed?.message;
          fail('No se pudo subir el documento firmado', detail ?? 'Revise el archivo e intente de nuevo.');
          return;
        }
        uploadedSignedIdRef.current = signedStoredFileId;
        signedRef.current!.clearSelected();
      }

      // 3. Estado final elegido (lo valida el servidor).
      const res = await complete(entityId, {
        finalStatus,
        signedStoredFileId,
        comment: comment.trim() || null,
      });
      if (res.status === 'error') {
        fail('No se pudo cerrar el registro histórico', res.error.message);
        return;
      }

      // Un solo aviso (el sistema muestra uno a la vez): con firmado, éxito; sin él, advertencia.
      const label = statusOptions.find((o) => o.value === finalStatus)?.label ?? finalStatus;
      toast(signedStoredFileId
        ? { title: 'Registro histórico guardado', description: `Quedó en estado ${label}.` }
        : {
            className: 'border-warning bg-warning/10 text-foreground',
            title: `Registro histórico guardado en estado ${label}`,
            description: 'No se cargó el documento firmado. Puede cargarlo después desde Corrección.',
          });
      setIsFormDirty(false);
      onCompleted(finalStatus, signedStoredFileId !== null);
      onOpenChange(false);
    } catch (err) {
      fail('No se pudo cerrar el registro histórico', err instanceof Error ? err.message : 'Error inesperado.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => { if (!isSaving) guardedOpenChange(v); }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" /> Completar registro histórico #{entityId}
            </DialogTitle>
            <DialogDescription>
              Elija el estado en que debe quedar {subject} y cargue el documento firmado si lo tiene.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5 min-w-0">
            <div className="space-y-2">
              <Label>Estado final</Label>
              <RadioGroup value={finalStatus} onValueChange={setFinalStatus} className="gap-2" disabled={isSaving}>
                {statusOptions.map((o) => (
                  <Label
                    key={o.value}
                    htmlFor={`hist-status-${o.value}`}
                    className="flex items-start gap-3 rounded-md border border-border p-3 cursor-pointer font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
                  >
                    <RadioGroupItem id={`hist-status-${o.value}`} value={o.value} className="mt-0.5" />
                    <span className="space-y-0.5">
                      <span className="block text-sm font-medium">{o.label}</span>
                      <span className="block text-xs text-muted-foreground">{o.hint}</span>
                    </span>
                  </Label>
                ))}
              </RadioGroup>
            </div>

            <div className="min-w-0 [overflow-wrap:anywhere]">
              <ReusableDocumentManager
                bare
                ref={signedRef}
                label="Documento firmado (opcional)"
                directoryCode={directoryCode}
                entityType={entityType}
                entityId={entityId}
                entityReady={true}
                relativePath={params.relativePath}
                documentRole="signed"
                accept={params.accept || '.pdf'}
                maxSizeMB={params.maxSizeMB}
                maxFiles={1}
                showInternalUploadButton={false}
                disabled={isSaving}
                roles={{ canUpload: true, canPreview: true, canDownload: true, canDelete: false }}
              />
            </div>

            {showAnnexes && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <ReusableDocumentManager
                  bare
                  ref={annexRef}
                  label="Anexos (opcional)"
                  directoryCode={directoryCode}
                  entityType={entityType}
                  entityId={entityId}
                  entityReady={true}
                  relativePath=""
                  accept={params.accept || '.pdf'}
                  maxSizeMB={params.maxSizeMB}
                  maxFiles={20}
                  showInternalUploadButton={false}
                  disabled={isSaving}
                  roles={{ canUpload: true, canPreview: true, canDownload: true, canDelete: false }}
                  documentType={{
                    enabled: true,
                    category: REF_TYPE_CATEGORIES.PROCESS_ATTACHMENT_TYPE,
                    label: 'Tipo de documento',
                    required: false,
                    excludeTypeNames: ['DOCUMENTO_FIRMADO'],
                  }}
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="hist-comment">Observación (opcional)</Label>
              <Textarea
                id="hist-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
                disabled={isSaving}
                placeholder="Se guarda en el historial de estados."
              />
            </div>
          </div>

          {error && (
            <div ref={errorRef} role="alert" className="alert-error text-sm space-y-1">
              <p className="font-medium">{error.title}</p>
              {error.detail && <p>{error.detail}</p>}
            </div>
          )}

          <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" onClick={() => guardedOpenChange(false)} disabled={isSaving}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={isSaving || !finalStatus}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar registro histórico
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog
        open={unsavedConfirmOpen}
        onClose={closeConfirm}
        onConfirmExit={confirmExit}
        onSave={() => { closeConfirm(); void handleSave(); }}
        saveLabel="Guardar"
        isSaving={isSaving}
      />
    </>
  );
}
