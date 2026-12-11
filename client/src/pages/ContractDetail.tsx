// src/pages/ContractDetail.tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useLocation, useSearch, Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Loader2, ArrowLeft, History, CheckCircle2, Clock, XCircle, Edit3, Lock, CalendarX } from 'lucide-react';
import { useContractDetail } from '@/hooks/contracts/useContractDetail';
import { useContractLookups } from '@/hooks/contracts/useContractLookups';
import { useAuth } from '@/features/auth';
import { useActionPermission } from '@/hooks/useActionPermission';
import { ACTION_PERMISSIONS } from '@/features/actionPermissions';
import { useRefTypesByCategory } from '@/hooks/useRefTypes';
import { REF_TYPE_CATEGORIES } from '@/features/refTypeCategories';
import { ContractActions } from '@/components/contracts/ContractActions';
import { DocumentPreviewPanel } from '@/components/documents/DocumentPreviewPanel';
import { SignedDocumentPanel } from '@/components/documents/SignedDocumentPanel';
import { EntityAttachmentsPanel } from '@/components/documents/EntityAttachmentsPanel';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { useSignedDocumentVersions } from '@/hooks/useSignedDocumentVersions';
import { SIGNED_STAGE_STATUSES, workflowStatusLabel, workflowStatusTone } from '@/lib/workflowStatus';
import { ContractDialog } from '@/components/contracts/ContractDialog';
import { TerminateEarlyDialog } from '@/components/contracts/TerminateEarlyDialog';
import { ContractDataCard } from '@/components/contracts/ContractDataCard';
import { ContractPositionSection } from '@/components/contracts/ContractPositionSection';
import type { ContractStatusHistoryEntry } from '@/types/contractDetail';
import { formatDateTime } from "@/lib/clock";

const STATUS_LABEL: Record<string, string> = {
  BORRADOR: 'Borrador',
  GENERADO: 'Generado',
  PENDIENTE_FIRMAS: 'Pendiente de firmas',
  FIRMADO_CARGADO: 'Firmado cargado',
  FINALIZADO: 'Finalizado',
  VIGENTE: 'Vigente',
  VENCIDO: 'Vencido',
  RENUNCIA: 'Renuncia',
  ANULADO: 'Anulado',
};

function HistoryEntry({ entry }: { entry: ContractStatusHistoryEntry }) {
  const icon =
    entry.statusCode === 'FINALIZADO' ? (
      <CheckCircle2 className="h-4 w-4 text-success" />
    ) : entry.statusCode === 'ANULADO' ? (
      <XCircle className="h-4 w-4 text-destructive" />
    ) : (
      <Clock className="h-4 w-4 text-muted-foreground" />
    );

  const label = STATUS_LABEL[entry.statusCode] ?? entry.statusCode;

  return (
    <li className="ml-6 min-w-0 break-words">
      <span className="absolute -left-3 flex h-6 w-6 items-center justify-center rounded-full bg-background ring-2 ring-border">
        {icon}
      </span>
      <div className="space-y-0.5">
        <p className="text-sm font-semibold leading-tight">{label}</p>
        <p className="text-xs text-muted-foreground">
          {formatDateTime(entry.changedAt, 'es-EC', { dateStyle: 'medium', timeStyle: 'short' })}
        </p>
        {entry.comment && (
          <p className="text-xs text-muted-foreground italic">"{entry.comment}"</p>
        )}
      </div>
    </li>
  );
}

type DialogMode = 'create' | 'view' | 'edit';

export default function ContractDetail() {
  const { id } = useParams<{ id: string }>();
  const contractId = Number(id);
  const { user, employeeDetails } = useAuth();

  const [historyOpen, setHistoryOpen]   = useState(false);
  const [editOpen, setEditOpen]         = useState(false);
  const [editMode, setEditMode]         = useState<DialogMode>('edit');
  const [terminateOpen, setTerminateOpen] = useState(false);
  const [, navigate] = useLocation();
  const search = useSearch();
  const { can } = useActionPermission();
  const handledActionRef = useRef<string | null>(null);

  const {
    contract,
    docStatus,
    statusHistory,
    isLoading,
    isError,
    isBusy,
    isGeneratingDocument,
    generatedPdfBase64,
    generatedFileName,
    generateDocument,
    markPending,
    finalize,
    cancelContract,
    invalidate,
  } = useContractDetail(contractId);

  // Lookups para resolver IDs → nombres
  const lookups = useContractLookups({ enabled: !!contract });

  const { data: statusTypes } = useRefTypesByCategory(REF_TYPE_CATEGORIES.CONTRACT_STATUS);

  const statusById = useMemo(() => {
    const m = new Map<number, string>();
    for (const s of statusTypes) {
      const id = (s as any).typeId ?? (s as any).typeID;
      if (id != null) m.set(Number(id), (s as any).name as string);
    }
    return m;
  }, [statusTypes]);

  const peopleById = useMemo(() => {
    const m = new Map<number, string>();
    for (const p of lookups.people ?? []) {
      const id = (p as any).personId ?? (p as any).personID;
      if (id != null) {
        const name = `${(p as any).firstName ?? ''} ${(p as any).lastName ?? ''}`.trim();
        m.set(Number(id), name || `ID ${id}`);
      }
    }
    return m;
  }, [lookups.people]);

  const typeById = useMemo(() => {
    const m = new Map<number, string>();
    for (const t of lookups.types ?? []) {
      const id = (t as any).contractTypeId ?? (t as any).contractTypeID;
      if (id != null) m.set(Number(id), (t as any).name ?? String(id));
    }
    return m;
  }, [lookups.types]);

  const deptById = useMemo(() => {
    const m = new Map<number, string>();
    for (const d of lookups.depts ?? []) {
      const id = (d as any).departmentId ?? (d as any).departmentID;
      if (id != null) m.set(Number(id), (d as any).name ?? (d as any).code ?? String(id));
    }
    return m;
  }, [lookups.depts]);

  const jobById = useMemo(() => {
    const m = new Map<number, string>();
    for (const j of lookups.jobs ?? []) {
      const id = (j as any).jobID ?? (j as any).jobId;
      if (id != null) m.set(Number(id), (j as any).description ?? (j as any).name ?? String(id));
    }
    return m;
  }, [lookups.jobs]);

  // Estado del contrato (nombre español) derivado del ref_type ID
  const contractStatusName = contract
    ? (statusById.get(Number(contract.status)) ?? 'BORRADOR')
    : 'BORRADOR';

  // Mismo caché que el panel del firmado: decide qué documento va primero.
  const signedVersions = useSignedDocumentVersions('contract', contractId, contractId > 0);

  // Solo BORRADOR y GENERADO permiten edición de datos
  const isEditable = ['BORRADOR', 'GENERADO'].includes(contractStatusName);
  // Firmado ya cargado (por versiones; mientras cargan, por estado): se muestra primero.
  const hasSigned = signedVersions.data
    ? signedVersions.data.some((v) => v.isCurrent)
    : SIGNED_STAGE_STATUSES.includes(contractStatusName);

  // Terminar anticipadamente: solo contratos VIGENTES y con el mismo permiso del cambio de estado (CONTRACTS.UPDATE).
  const canTerminateEarly = contractStatusName === 'VIGENTE' && can(ACTION_PERMISSIONS.CONTRACTS_UPDATE);

  // Enlaces desde el panel de elegibilidad: ?action=terminate abre la terminación y ?action=edit la edición.
  useEffect(() => {
    if (!contract) return;
    const action = new URLSearchParams(search).get('action');
    if (!action) return;
    const handledKey = `${contractId}:${action}`;
    if (handledActionRef.current === handledKey) return;
    if (action === 'terminate' && canTerminateEarly) {
      setTerminateOpen(true);
    } else if (action === 'edit' && isEditable) {
      setEditMode('edit');
      setEditOpen(true);
    } else {
      return;
    }
    handledActionRef.current = handledKey;
    navigate(`/contracts/${contractId}`, { replace: true });
  }, [contract, search, contractId, canTerminateEarly, isEditable, navigate]);

  const pdfToShow = generatedPdfBase64 ?? undefined;
  const fileNameToShow = generatedFileName ?? docStatus?.fileName ?? undefined;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isError || !contract) {
    return (
      <div className="container mx-auto p-6">
        <p className="text-destructive">No se pudo cargar el contrato.</p>
        <Link href="/contracts">
          <Button variant="outline" className="mt-4">
            <ArrowLeft className="mr-2 h-4 w-4" /> Volver al listado
          </Button>
        </Link>
      </div>
    );
  }

  // Guard de acceso: solo el creador del contrato o administrador HR (permiso /people)
  const isOwner = Number(contract.createdBy) === employeeDetails?.employeeID;
  const isAdmin = user?.permissions?.some((p) => p === '/people') ?? false;
  if (employeeDetails !== null && !isOwner && !isAdmin) {
    return (
      <div className="container mx-auto p-6 flex items-center justify-center min-h-[400px]">
        <div className="text-center max-w-md">
          <Lock className="mx-auto h-16 w-16 text-muted-foreground/70 mb-4" />
          <h2 className="text-xl font-bold text-foreground mb-2">Acceso denegado</h2>
          <p className="text-muted-foreground mb-4">
            No tienes permiso para ver este contrato.
          </p>
          <Link href="/contracts">
            <Button variant="outline">
              <ArrowLeft className="mr-2 h-4 w-4" /> Volver al listado
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6 max-w-5xl">

      {/* ── Cabecera ──────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <Link href="/contracts">
            <Button variant="ghost" size="sm" className="mb-1 -ml-2 text-muted-foreground">
              <ArrowLeft className="mr-1 h-4 w-4" /> Contratos
            </Button>
          </Link>
          <h1 className="text-2xl font-bold">
            Contrato #{contract.contractID}
          </h1>
          {contract.contractCode && (
            <p className="text-sm text-muted-foreground break-words">{contract.contractCode}</p>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0 flex-wrap justify-end">
          <StatusBadge label={STATUS_LABEL[contractStatusName] ?? workflowStatusLabel(contractStatusName)} tone={workflowStatusTone(contractStatusName)} />
          {isEditable && (
            <Button
              size="sm"
              onClick={() => { setEditMode('edit'); setEditOpen(true); }}
            >
              <Edit3 className="mr-2 h-4 w-4" /> Editar datos
            </Button>
          )}
          {canTerminateEarly && (
            <Button variant="outline" size="sm" onClick={() => setTerminateOpen(true)}>
              <CalendarX className="mr-2 h-4 w-4" /> Terminar anticipadamente
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setHistoryOpen(true)}
          >
            <History className="mr-2 h-4 w-4" /> Historial
          </Button>
        </div>
      </div>

      {/* ── Panel de acciones del flujo documental ────────── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">
            Acciones del trámite
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ContractActions
            contractId={contractId}
            status={contractStatusName}
            isBusy={isBusy}
            onGenerateDocument={generateDocument}
            onMarkPending={markPending}
            onFinalize={finalize}
            onCancel={cancelContract}
            onUploadSuccess={invalidate}
          />
        </CardContent>
      </Card>

      {/* ── Documento principal según el momento: el firmado si ya existe; si no, el generado (el que se imprime para firmar) ── */}
      {hasSigned ? (
        <SignedDocumentPanel kind="contract" id={contractId} canManage={false} />
      ) : (
        <DocumentPreviewPanel
          pdfBase64={pdfToShow}
          fileName={fileNameToShow}
          generatedDocumentId={docStatus?.generatedDocumentId}
          onRegenerate={() => generateDocument({ forceRegenerate: true })}
          isRegenerating={isGeneratingDocument}
        />
      )}

      {/* ── Datos del contrato: valor único + puesto (o comparación con el original si es adenda) ── */}
      <ContractDataCard
        contract={contract}
        names={{
          person: peopleById.get(Number(contract.personID)) ?? `ID ${contract.personID}`,
          contractType: typeById.get(Number(contract.contractTypeID)) ?? `ID ${contract.contractTypeID}`,
          laborRegime:
            contract.laborRegimeName ??
            ({ 57: 'LOSEP', 58: 'LOES', 59: 'Código Trabajo' } as Record<number, string>)[contract.laborRegimeID ?? 0] ??
            null,
          workModality:
            contract.workModalityName ??
            ({ 143: 'Medio Día', 144: 'Día Completo', 145: 'Por Horas' } as Record<number, string>)[contract.workModalityID ?? 0] ??
            null,
        }}
      >
        <ContractPositionSection
          contract={contract}
          positionNames={(c) => ({
            department: deptById.get(Number(c.departmentID)) ?? `ID ${c.departmentID}`,
            job: c.jobID != null ? (jobById.get(Number(c.jobID)) ?? `ID ${c.jobID}`) : null,
          })}
        />
      </ContractDataCard>

      {/* ── Descripción ───────────────────────────────────── */}
      {contract.contractDescription && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Descripción</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm break-words">{contract.contractDescription}</p>
          </CardContent>
        </Card>
      )}

      {/* ── Documento generado (consulta) una vez firmado ── */}
      {hasSigned && (
        <DocumentPreviewPanel
          pdfBase64={pdfToShow}
          fileName={fileNameToShow}
          generatedDocumentId={docStatus?.generatedDocumentId}
          onRegenerate={() => generateDocument({ forceRegenerate: true })}
          isRegenerating={isGeneratingDocument}
        />
      )}

      {/* ── Anexos: se agregan en BORRADOR/GENERADO; después solo consulta (Corrección para cambios) ── */}
      <EntityAttachmentsPanel kind="contract" id={contractId} editable={isEditable} />

      {/* ── Dialog de edición ────────────────────────────── */}
      <ContractDialog
        open={editOpen}
        onOpenChange={(v) => {
          setEditOpen(v);
          if (!v) invalidate();
        }}
        mode={editMode}
        setMode={setEditMode}
        selected={contract}
      />

      {/* ── Dialog Terminación anticipada ────────────────── */}
      <TerminateEarlyDialog
        open={terminateOpen}
        onOpenChange={setTerminateOpen}
        contractId={contractId}
        contractCode={contract.contractCode}
        startDate={contract.startDate}
        endDate={contract.endDate}
        onTerminated={invalidate}
      />

      {/* ── Dialog Historial ──────────────────────────────── */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" /> Historial de Estados
            </DialogTitle>
            <DialogDescription>Registro cronológico de los cambios de estado de este contrato.</DialogDescription>
          </DialogHeader>
          {statusHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">Sin historial de estados.</p>
          ) : (
            <ol className="relative border-l border-border ml-3 space-y-6 py-2">
              {statusHistory.map((entry, i) => (
                <HistoryEntry key={entry.historyId ?? i} entry={entry} />
              ))}
            </ol>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
