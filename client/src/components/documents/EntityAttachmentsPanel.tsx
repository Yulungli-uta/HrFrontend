// src/components/documents/EntityAttachmentsPanel.tsx
// Panel único de ANEXOS de contratos y acciones de personal (resoluciones, oficios, memos…).
// El documento firmado final NO va aquí: tiene su propio panel versionado (SignedDocumentPanel).
// Mismo catálogo de tipos para ambos módulos (DOCUMENT_TYPE, con número/fecha de referencia cuando
// el tipo lo pide en su Metadata). Quitar un anexo es soft-delete (Status=2) y exige DOCUMENTS.DELETE.
//
// Uso según pantalla:
// - Detalle (flujo normal): editable solo en BORRADOR/GENERADO; luego solo consulta.
// - Corrección / Histórico: editable siempre (el servidor lo permite con *.MANAGE o en BORRADOR).
import { useMemo } from 'react';
import { FolderOpen } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ReusableDocumentManager } from '@/components/ReusableDocumentManager';
import { useDirectoryParams } from '@/hooks/directoryParams/useDirectoryParams';
import { useActionPermission } from '@/hooks/useActionPermission';
import { ACTION_PERMISSIONS } from '@/features/actionPermissions';
import { REF_TYPE_CATEGORIES } from '@/features/refTypeCategories';
import { useSignedDocumentVersions, type SignedDocumentKind } from '@/hooks/useSignedDocumentVersions';
import {
  CONTRACT_DIRECTORY_CODE,
  CONTRACT_ENTITY_TYPE,
  PERSONNEL_ACTION_DIRECTORY_CODE,
  PERSONNEL_ACTION_ENTITY_TYPE,
} from '@/features/constants';

const CONFIG: Record<SignedDocumentKind, { directoryCode: string; entityType: string; title: string }> = {
  action: { directoryCode: PERSONNEL_ACTION_DIRECTORY_CODE, entityType: PERSONNEL_ACTION_ENTITY_TYPE, title: 'Anexos de la acción' },
  contract: { directoryCode: CONTRACT_DIRECTORY_CODE, entityType: CONTRACT_ENTITY_TYPE, title: 'Anexos del contrato' },
};

type Props = {
  kind: SignedDocumentKind;
  /** ActionId o ContractID. */
  id: number;
  /** false = solo consulta (ver y descargar). */
  editable: boolean;
};

export function EntityAttachmentsPanel({ kind, id, editable }: Props) {
  const cfg = CONFIG[kind];
  // Tipos y tamaño: HR.tbl_DirectoryParameters (lo mismo que valida el servidor).
  const { params } = useDirectoryParams(cfg.directoryCode);
  const { can } = useActionPermission();
  // Las versiones del firmado se muestran en su propio panel: aquí solo anexos.
  const versions = useSignedDocumentVersions(kind, id, id > 0);
  const signedFileIds = useMemo(() => (versions.data ?? []).map((v) => v.storedFileId), [versions.data]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider flex items-center gap-2">
          <FolderOpen className="h-4 w-4" />
          {cfg.title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ReusableDocumentManager
          bare
          label=""
          directoryCode={cfg.directoryCode}
          entityType={cfg.entityType}
          entityId={id}
          entityReady={id > 0}
          relativePath=""
          excludeFileIds={signedFileIds}
          accept={params.accept || '.pdf'}
          maxSizeMB={params.maxSizeMB}
          maxFiles={20}
          disabled={!editable}
          roles={{
            canUpload: editable,
            canPreview: true,
            canDownload: true,
            canDelete: editable && can(ACTION_PERMISSIONS.DOCUMENTS_DELETE),
          }}
          documentType={{
            enabled: true,
            category: REF_TYPE_CATEGORIES.DOCUMENT_TYPE,
            label: 'Tipo de documento',
            required: true,
            // "CONTRATO" es el documento principal: va en su panel de firmado, no como anexo.
            excludeTypeNames: ['CONTRATO'],
          }}
          referenceFields={{
            enabled: true,
            numberLabel: 'Número de resolución/oficio',
            dateLabel: 'Fecha de resolución/oficio',
          }}
        />
      </CardContent>
    </Card>
  );
}
