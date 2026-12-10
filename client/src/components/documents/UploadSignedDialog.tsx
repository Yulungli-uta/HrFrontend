// src/components/documents/UploadSignedDialog.tsx
// Diálogo único "Cargar documento firmado" del flujo normal (PENDIENTE_FIRMAS) de contratos y acciones.
// Sube el PDF al gestor documental y lo registra con `register` (el servidor cambia el estado).
// Si ya hay un firmado vigente pide confirmar el reemplazo con motivo. Los pasos posteriores propios
// de cada módulo (p. ej. AD en acciones) los ejecuta quien lo usa en `afterRegister`.
import { useRef, useState, type ReactNode } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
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
import { Loader2, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  ReusableDocumentManager,
  type ReusableDocumentManagerHandle,
} from '@/components/ReusableDocumentManager';
import { useDirectoryParams } from '@/hooks/directoryParams/useDirectoryParams';
import { ReplaceSignedConfirmDialog } from '@/components/documents/ReplaceSignedConfirmDialog';
import { signedDocumentVersionsKey, useSignedDocumentVersions, type SignedDocumentKind } from '@/hooks/useSignedDocumentVersions';
import type { ApiResponse } from '@/lib/api/core/fetch';
import {
  CONTRACT_DIRECTORY_CODE,
  CONTRACT_ENTITY_TYPE,
  PERSONNEL_ACTION_DIRECTORY_CODE,
  PERSONNEL_ACTION_ENTITY_TYPE,
} from '@/features/constants';

const CONFIG: Record<SignedDocumentKind, { directoryCode: string; entityType: string; subject: 'la acción' | 'el contrato' }> = {
  action: { directoryCode: PERSONNEL_ACTION_DIRECTORY_CODE, entityType: PERSONNEL_ACTION_ENTITY_TYPE, subject: 'la acción' },
  contract: { directoryCode: CONTRACT_DIRECTORY_CODE, entityType: CONTRACT_ENTITY_TYPE, subject: 'el contrato' },
};

export type RegisterSignedPayload = {
  storedFileId: number;
  comment?: string;
  replaceExisting?: boolean;
  replaceReason?: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: SignedDocumentKind;
  /** ActionId o ContractID. */
  id: number;
  description: ReactNode;
  /** Registra el archivo ya subido (POST .../upload-signed...). */
  register: (payload: RegisterSignedPayload) => Promise<ApiResponse<void>>;
  /** Consultas a refrescar tras registrar (además de versiones del firmado y "signed-files"). */
  invalidateKeys: QueryKey[];
  successDescription: string;
  /** Pasos posteriores del módulo; el diálogo sigue ocupado mientras corren. */
  afterRegister?: () => Promise<void>;
  onSuccess?: () => void;
};

export function UploadSignedDialog({
  open,
  onOpenChange,
  kind,
  id,
  description,
  register,
  invalidateKeys,
  successDescription,
  afterRegister,
  onSuccess,
}: Props) {
  const cfg = CONFIG[kind];
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const managerRef = useRef<ReusableDocumentManagerHandle>(null);
  const { directory, params } = useDirectoryParams(cfg.directoryCode);

  const [comment, setComment] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  // Control de firmado existente: si ya hay uno vigente se pide confirmar el reemplazo (con motivo) antes de subir nada.
  const versions = useSignedDocumentVersions(kind, id, open);
  const currentSigned = versions.data?.find((v) => v.isCurrent);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);

  const fail = (title: string, description: string) => toast({ variant: 'destructive', title, description });

  const handleConfirm = async (replaceReason?: string) => {
    if (!managerRef.current) return;

    if (managerRef.current.getSelectedCount() === 0) {
      fail('Sin archivo', 'Selecciona el documento firmado antes de continuar.');
      return;
    }

    // Ya hay un firmado vigente: el usuario decide si continuar (y por qué) antes de subir el archivo.
    if (currentSigned && !replaceReason) {
      setConfirmReplaceOpen(true);
      return;
    }

    setIsBusy(true);
    try {
      // 1. Subir el archivo al gestor documental.
      const result = await managerRef.current.uploadAll(id);
      const storedFileId = result?.items?.[0]?.storedFile?.fileId;
      if (!result || result.uploaded === 0 || !storedFileId) {
        fail('Error al subir el archivo', result?.items?.[0]?.message ?? result?.message ?? 'Revisa los datos del archivo e intenta de nuevo.');
        return;
      }

      // 2. Registrarlo (apiFetch no lanza en errores HTTP: se revisa el status).
      const resp = await register({
        storedFileId,
        comment: comment.trim() || undefined,
        replaceExisting: replaceReason ? true : undefined,
        replaceReason: replaceReason ?? undefined,
      });
      if (resp.status === 'error') {
        fail('Error al registrar', resp.error.message);
        return;
      }

      [...invalidateKeys, signedDocumentVersionsKey(kind, id), ['signed-files']].forEach((queryKey) =>
        queryClient.invalidateQueries({ queryKey })
      );
      toast({ title: 'Documento firmado registrado', description: successDescription });

      // 3. Pasos posteriores del módulo.
      await afterRegister?.();

      setComment('');
      onSuccess?.();
      onOpenChange(false);
    } catch (err: unknown) {
      fail('Error al registrar', err instanceof Error ? err.message : 'Error inesperado al registrar el documento.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!isBusy) onOpenChange(v); }}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" /> Cargar documento firmado
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <ReusableDocumentManager
              bare
              ref={managerRef}
              directoryCode={directory?.code ?? cfg.directoryCode}
              entityType={cfg.entityType}
              entityId={id}
              relativePath={params.relativePath}
              documentRole="signed"
              accept={params.accept || '.pdf'}
              maxSizeMB={params.maxSizeMB}
              maxFiles={1}
              label="Documento firmado"
              // El firmado vigente solo se cambia reemplazándolo (versión nueva); eliminarlo se rechaza en el backend.
              roles={{ canUpload: true, canPreview: true, canDownload: true, canDelete: false }}
              showInternalUploadButton={false}
              entityReady={true}
              disabled={isBusy}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`signed-comment-${kind}`}>Comentario (opcional)</Label>
            <Textarea
              id={`signed-comment-${kind}`}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Observaciones sobre las firmas obtenidas…"
              rows={3}
              disabled={isBusy}
            />
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
            Cancelar
          </Button>
          <Button onClick={() => handleConfirm()} disabled={isBusy}>
            {isBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Confirmar carga
          </Button>
        </DialogFooter>
      </DialogContent>
      <ReplaceSignedConfirmDialog
        open={confirmReplaceOpen}
        onOpenChange={setConfirmReplaceOpen}
        current={currentSigned}
        subject={cfg.subject}
        onConfirm={(reason) => {
          setConfirmReplaceOpen(false);
          void handleConfirm(reason);
        }}
      />
    </Dialog>
  );
}
