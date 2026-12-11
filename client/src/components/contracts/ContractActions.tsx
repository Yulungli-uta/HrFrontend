// src/components/contracts/ContractActions.tsx
import { RowAction } from "@/components/ui/row-action";
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { FileText, ClipboardCheck, CheckCircle2, XCircle, Loader2, Upload } from 'lucide-react';
import { UploadSignedDialog } from '@/components/documents/UploadSignedDialog';
import { ContractsRHAPI } from '@/lib/api/services/contracts';
import { SignedFileTrackingAPI } from '@/lib/api/services/signedFileTracking';
import { useSignedFilePreview } from '@/hooks/useSignedFilePreview';
import { PdfPreviewModal } from '@/components/reports/PdfPreviewModal';
import { WorkflowStatusHighlight } from '@/components/shared/WorkflowStatusHighlight';

type ContractStatus = 'BORRADOR' | 'GENERADO' | 'PENDIENTE_FIRMAS' | 'FIRMADO_CARGADO' | 'VIGENTE' | 'FINALIZADO' | 'ANULADO';
type DialogType = 'generate' | 'markPending' | 'uploadSigned' | 'finalize' | 'cancel';

type Props = {
  contractId: number;
  status: string;
  isBusy: boolean;
  onGenerateDocument: (payload?: { overrides?: Record<string, string>; forceRegenerate?: boolean }) => void;
  onMarkPending: (payload?: { comment?: string | null }) => void;
  onFinalize: (payload?: { comment?: string | null }) => void;
  onCancel: (payload: { reason: string }) => void;
  documentOverrides?: Record<string, string>;
  onUploadSuccess?: () => void;
  /** ID del archivo firmado: muestra "Ver documento firmado". El detalle no lo pasa (tiene su panel del firmado). */
  signedDocumentStoredFileId?: number | null;
};

export function ContractActions({
  contractId,
  status,
  isBusy,
  onGenerateDocument,
  onMarkPending,
  onFinalize,
  onCancel,
  documentOverrides,
  onUploadSuccess,
  signedDocumentStoredFileId,
}: Props) {
  const [activeDialog, setActiveDialog] = useState<DialogType | null>(null);
  const [comment, setComment] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  // Firmado vigente leído por el backend (mismo visor que "Contratos con archivo firmado"); los
  // errores se muestran en un aviso. Antes, si no lo encontraba, abría el archivo más reciente
  // del contrato aunque fuera un anexo.
  const { open: openSignedPreview, close: closeSignedPreview, loadingId: signedLoadingId, preview: signedPreview } =
    useSignedFilePreview(SignedFileTrackingAPI.contractFile);
  const handleViewSignedDocument = () => openSignedPreview(contractId, `Contrato #${contractId} — documento firmado`);

  const s = status as ContractStatus;
  const isTerminal = s === 'FINALIZADO' || s === 'ANULADO';
  // Estados sin ningún paso disponible (ni Anular): se informa en vez de dejar el bloque vacío.
  const isClosed = isTerminal || status === 'RENUNCIA' || status === 'VENCIDO';
  // Un contrato vigente no se anula: se termina anticipadamente o por renuncia (el servidor también lo rechaza).
  const canCancel = !isClosed && s !== 'VIGENTE';

  const openDialog = (type: DialogType) => {
    setComment('');
    setCancelReason('');
    setActiveDialog(type);
  };
  const closeDialog = () => setActiveDialog(null);

  const confirmGenerate = () => {
    onGenerateDocument({
      overrides: documentOverrides,
      forceRegenerate: s === 'GENERADO',
    });
    closeDialog();
  };

  const confirmMarkPending = () => {
    onMarkPending({ comment: comment.trim() || undefined });
    closeDialog();
  };

  const confirmFinalize = () => {
    onFinalize({ comment: comment.trim() || undefined });
    closeDialog();
  };

  const confirmCancel = () => {
    if (!cancelReason.trim()) return;
    onCancel({ reason: cancelReason.trim() });
    closeDialog();
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {/* BORRADOR / GENERADO: generar documento */}
        {(s === 'BORRADOR' || s === 'GENERADO') && (
          <Button size="sm" onClick={() => openDialog('generate')} disabled={isBusy}>
            {isBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
            {s === 'GENERADO' ? 'Regenerar Documento' : 'Generar Documento'}
          </Button>
        )}

        {/* GENERADO: marcar pendiente de firmas */}
        {s === 'GENERADO' && (
          <Button size="sm" variant="outline" onClick={() => openDialog('markPending')} disabled={isBusy}>
            <ClipboardCheck className="mr-2 h-4 w-4" /> Marcar Pendiente de Firmas
          </Button>
        )}

        {/* PENDIENTE_FIRMAS: cargar firmado */}
        {s === 'PENDIENTE_FIRMAS' && (
          <Button size="sm" onClick={() => openDialog('uploadSigned')} disabled={isBusy}>
            <Upload className="mr-2 h-4 w-4" /> Cargar Documento Firmado
          </Button>
        )}

        {/* FIRMADO_CARGADO / VIGENTE / FINALIZADO: ver documento firmado */}
        {(s === 'FIRMADO_CARGADO' || s === 'VIGENTE' || s === 'FINALIZADO') && signedDocumentStoredFileId && (
          <RowAction action="view" label="Ver documento firmado" onClick={handleViewSignedDocument} loading={signedLoadingId === contractId} />
        )}

        {/* FIRMADO_CARGADO: finalizar */}
        {s === 'FIRMADO_CARGADO' && (
          <Button
            size="sm"
            className="bg-success hover:bg-success/90 text-success-foreground"
            onClick={() => openDialog('finalize')}
            disabled={isBusy}
          >
            <CheckCircle2 className="mr-2 h-4 w-4" /> Finalizar
          </Button>
        )}

        {/* Estado final: no hay pasos; el estado ya se ve en la cabecera y el firmado en su panel. */}
        {isClosed && (
          <WorkflowStatusHighlight status={status} hint="Sin acciones pendientes · cambios en Modificar Contratos" />
        )}

        {s === 'VIGENTE' && (
          <p className="text-xs text-muted-foreground">
            Un contrato vigente no se anula: use «Terminar anticipadamente» o la renuncia.
          </p>
        )}

        {/* Anular (solo antes de la vigencia) */}
        {canCancel && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => openDialog('cancel')}
            disabled={isBusy}
          >
            <XCircle className="mr-2 h-4 w-4" /> Anular
          </Button>
        )}
      </div>

      {/* Dialog — Generar / Regenerar */}
      <AlertDialog open={activeDialog === 'generate'} onOpenChange={closeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              {s === 'GENERADO' ? 'Regenerar Documento' : 'Generar Documento'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {s === 'GENERADO'
                ? 'Se regenerará el documento con los datos actuales. El anterior será reemplazado.'
                : 'Se generará el documento del contrato desde la plantilla configurada en el tipo de contrato.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={closeDialog}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmGenerate}>
              {s === 'GENERADO' ? 'Regenerar' : 'Generar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog — Marcar pendiente de firmas */}
      <AlertDialog open={activeDialog === 'markPending'} onOpenChange={closeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5" /> Marcar Pendiente de Firmas
            </AlertDialogTitle>
            <AlertDialogDescription>
              El contrato pasará al estado <b>PENDIENTE_FIRMAS</b> para firma física.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="px-1 space-y-2">
            <Label>Comentario (opcional)</Label>
            <Textarea value={comment} onChange={e => setComment(e.target.value)} placeholder="Observaciones…" rows={2} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={closeDialog}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmMarkPending}>Confirmar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog — Finalizar */}
      <AlertDialog open={activeDialog === 'finalize'} onOpenChange={closeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-success" /> Finalizar Contrato
            </AlertDialogTitle>
            <AlertDialogDescription>
              El contrato quedará <b>FINALIZADO</b>. Esta operación no se puede revertir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="px-1 space-y-2">
            <Label>Comentario (opcional)</Label>
            <Textarea value={comment} onChange={e => setComment(e.target.value)} placeholder="Observaciones…" rows={2} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={closeDialog}>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-success hover:bg-success/90" onClick={confirmFinalize}>
              Finalizar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog — Anular */}
      <AlertDialog open={activeDialog === 'cancel'} onOpenChange={closeDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-destructive" /> Anular Contrato
            </AlertDialogTitle>
            <AlertDialogDescription>
              El contrato quedará sin validez operativa. Esta operación no se puede revertir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="px-1 space-y-2">
            <Label>Motivo de anulación <span className="text-destructive">*</span></Label>
            <Input
              value={cancelReason}
              onChange={e => setCancelReason(e.target.value)}
              placeholder="Indique el motivo…"
              maxLength={250}
            />
            <p className="text-xs text-muted-foreground mt-1">Máximo 250 caracteres.</p>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={closeDialog}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              onClick={confirmCancel}
              disabled={!cancelReason.trim()}
            >
              Anular
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog — Cargar firmado (diálogo único de contratos y acciones) */}
      <UploadSignedDialog
        open={activeDialog === 'uploadSigned'}
        onOpenChange={(v) => { if (!v) closeDialog(); }}
        kind="contract"
        id={contractId}
        description="Sube el PDF con las firmas manuales del contrato para registrarlo."
        register={(payload) => ContractsRHAPI.uploadSignedDocument(contractId, payload)}
        invalidateKeys={[
          ['contract-detail', contractId],
          ['contract-doc-status', contractId],
          ['contract-history', contractId],
          ['contracts-rh'],
        ]}
        successDescription="El contrato pasó a FIRMADO_CARGADO."
        onSuccess={onUploadSuccess}
      />

      <PdfPreviewModal
        isOpen={signedPreview !== null}
        onClose={closeSignedPreview}
        base64Data={signedPreview?.base64 ?? null}
        reportName={signedPreview?.title ?? ''}
      />
    </>
  );
}
