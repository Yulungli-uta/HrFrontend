// src/pages/PersonnelActionDetail.tsx
import { useState } from 'react';
import { useParams, Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Loader2, ArrowLeft, History } from 'lucide-react';
import { usePersonnelActionDetail } from '@/hooks/personnelActions/usePersonnelActionDetail';
import { usePersonnelActionLookups } from '@/hooks/personnelActions/usePersonnelActionLookups';
import { PersonnelActionActions } from '@/components/personnelActions/PersonnelActionActions';
import { PersonnelActionForm } from '@/components/personnelActions/PersonnelActionForm';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '@/components/ui/UnsavedChangesDialog';
import { DocumentPreviewPanel } from '@/components/documents/DocumentPreviewPanel';
import { SignedDocumentPanel } from '@/components/documents/SignedDocumentPanel';
import { StatusHistoryTimeline } from '@/components/personnelActions/StatusHistoryTimeline';
import { EntityAttachmentsPanel } from '@/components/documents/EntityAttachmentsPanel';
import { ActionDataCard } from '@/components/personnelActions/ActionDataCard';
import { ActionSituationCard } from '@/components/personnelActions/ActionSituationCard';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { useSignedDocumentVersions } from '@/hooks/useSignedDocumentVersions';
import { SIGNED_STAGE_STATUSES, workflowStatusLabel, workflowStatusTone } from '@/lib/workflowStatus';
import { useRefTypesByCategory } from '@/hooks/useRefTypes';
import { REF_TYPE_CATEGORIES } from '@/features/refTypeCategories';
import type { VwJobWithDegreeAndGroup, VwDepartmentWithType } from '@/lib/api/services/views';
import type { CreatePersonnelActionRequest, UpdatePersonnelActionRequest, PersonnelActionDetail } from '@/types/personnel-actions';

// Estados en los que todavía se puede adjuntar archivos desde esta pantalla — fuera de estos
// la acción ya avanzó de trámite; solo se debe poder visualizar lo ya cargado (para corregir
// documentos de una acción ya avanzada, usar la página de Corrección).
const EDITABLE_ACTION_STATUSES = ['BORRADOR', 'GENERADO'];

function formatCurrency(value: number): string {
  return value.toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Grupo ocupacional con su clasificación adicional (UEP) si la tiene; misma regla que el backend (PersonnelActionRepository.WithUep):
 * si el nombre del grupo ya dice UEP (p. ej. "UEP NIVEL OCUPACIONAL B3") no se repite.
 */
function groupWithUep(group: string, uepScaleName?: string | null): string {
  if (!uepScaleName || /uep/i.test(group)) return group;
  return `${group} (${uepScaleName})`;
}

function buildDocumentOverrides(
  action: PersonnelActionDetail,
  jobs: VwJobWithDegreeAndGroup[],
  departments: VwDepartmentWithType[]
): Record<string, string> {
  const ov: Record<string, string> = {};

  const originJob = jobs.find(j => j.jobID === action.originJobId);
  if (originJob) {
    if (originJob.jobDescription) ov['CURRENT_JOB_TITLE'] = originJob.jobDescription;
    if (originJob.occupationalGroup) ov['CURRENT_OCCUPATIONAL_GROUP'] = groupWithUep(originJob.occupationalGroup, originJob.uepScaleName);
    if (originJob.degree) ov['CURRENT_GRADE'] = originJob.degree;
  }

  // Lugar de la situación de origen guardado en la acción: tiene prioridad sobre la ubicación del departamento.
  if (action.originWorkplaceName) ov['CURRENT_WORKPLACE'] = action.originWorkplaceName;

  const originDept = departments.find(d => d.departmentID === action.originDepartmentId);
  if (originDept) {
    if (!action.originWorkplaceName && originDept.location) ov['CURRENT_WORKPLACE'] = originDept.location;
  }

  // CURRENT_/PROPOSED_INSTITUTIONAL_PROCESS y CURRENT_/PROPOSED_MANAGEMENT_LEVEL los
  // resuelve el backend directamente (PersonnelActionService.BuildActionOverrides) —
  // el campo único del formulario describe el DESTINO, y el de ORIGEN se deriva del tipo
  // del departamento de origen. No se envían como overrides desde aquí para que crear y
  // regenerar el documento den siempre el mismo resultado. Corregido 2026-08-18 (antes
  // el campo del formulario se imprimía por error en SITUACIÓN ACTUAL).

  // Declaración juramentada: marca para la plantilla.
  // swornDeclaration=true → presentó la declaración (marca en SI); false → marca en NO APLICA.
  ov['DECLARACION_JURADA_SI_MARK'] = action.swornDeclaration ? 'X' : '';
  ov['DECLARACION_JURADA_MARK'] = action.swornDeclaration ? '' : 'X';

  const destJob = jobs.find(j => j.jobID === action.destinationJobId);
  if (destJob) {
    if (destJob.jobDescription) ov['PROPOSED_JOB_TITLE'] = destJob.jobDescription;
    if (destJob.occupationalGroup) ov['PROPOSED_OCCUPATIONAL_GROUP'] = groupWithUep(destJob.occupationalGroup, destJob.uepScaleName);
    if (destJob.degree) ov['PROPOSED_GRADE'] = destJob.degree;
  }

  const destDept = departments.find(d => d.departmentID === action.destinationDepartmentId);
  if (destDept) {
    if (destDept.departmentName) ov['PROPOSED_ADMIN_UNIT'] = destDept.departmentName;
    if (destDept.location) ov['PROPOSED_WORKPLACE'] = destDept.location;
    if (destDept.budgetCode) ov['PROPOSED_BUDGET_CODE'] = destDept.budgetCode;
  }

  if (action.newRmu != null) ov['PROPOSED_SALARY'] = formatCurrency(action.newRmu);
  if (action.previousRmu != null) ov['CURRENT_SALARY'] = formatCurrency(action.previousRmu);
  if (action.destinationBudgetCode && !ov['PROPOSED_BUDGET_CODE']) ov['PROPOSED_BUDGET_CODE'] = action.destinationBudgetCode;
  if (action.originBudgetCode && !ov['CURRENT_BUDGET_CODE']) ov['CURRENT_BUDGET_CODE'] = action.originBudgetCode;

  // Nombre y cargo de los 5 responsables (Director DTH, Autoridad Nominadora,
  // Elaborador, Revisor, Registrador) los resuelve el backend directamente
  // (PersonnelActionRepository.ResolveEmployeeAsync) a partir del ID guardado en la
  // acción — incluye prioridad a HR.tbl_DepartmentAuthorities cuando la persona
  // seleccionada tiene una autoridad institucional vigente. No se envían como
  // overrides desde aquí: antes existía un fallback que, si el ID no resolvía,
  // adivinaba el responsable tomando la primera autoridad activa que calzara por
  // nombre de tipo (ej. "RECTOR"/"NOMIN") — podía asignar a la persona equivocada
  // como firmante de un documento oficial. Eliminado 2026-08-18.

  return ov;
}

export default function PersonnelActionDetail() {
  const { id } = useParams<{ id: string }>();
  const actionId = Number(id);

  const [editOpen, setEditOpen] = useState(false);
  const {
    setIsFormDirty: setEditFormDirty,
    handleOpenChange: guardedEditOpenChange,
    confirmOpen: editConfirmOpen,
    confirmExit: confirmEditExit,
    closeConfirm: closeEditConfirm,
  } = useUnsavedChangesGuard(setEditOpen);
  const [historyOpen, setHistoryOpen] = useState(false);

  const {
    action,
    isLoading,
    isError,
    isBusy,
    isGeneratingDocument,
    generatedDocResponse,
    createdDocPdfBase64,
    createdDocFileName,
    updateAction,
    generateDocument,
    markPending,
    finalize,
    finalizeAsync,
    finalizePreviousVigente,
    cancelAction,
  } = usePersonnelActionDetail(actionId);

  const { departments, jobs } = usePersonnelActionLookups(true);
  // Mismo caché que el panel del firmado: decide qué documento va primero.
  const signedVersions = useSignedDocumentVersions('action', actionId, actionId > 0);

  const { data: institutionalProcessTypes } = useRefTypesByCategory(REF_TYPE_CATEGORIES.AP_PROCESO_INSTITUCIONAL);
  const { data: managementLevelTypes } = useRefTypesByCategory(REF_TYPE_CATEGORIES.AP_NIVEL_GESTION);
  const { data: workplaceTypes } = useRefTypesByCategory(REF_TYPE_CATEGORIES.AP_LUGAR_TRABAJO);

  const handleGenerateDocument = () => {
    if (!action) return;

    // Nombre/cargo de los 5 responsables los resuelve el backend directamente
    // (ver comentario en buildDocumentOverrides) — no se resuelven ni se envían
    // como overrides desde aquí.
    const overrides = buildDocumentOverrides(action, jobs, departments);
    generateDocument({ overrides: Object.keys(overrides).length > 0 ? overrides : null });
  };

  const buildUpdatePayload = (data: CreatePersonnelActionRequest): UpdatePersonnelActionRequest => ({
    // Subtipo: el backend lo acepta si es de la misma familia del tipo actual (ej. una serie de licencia).
    actionTypeId: data.actionTypeId,
    actionNumber: data.actionNumber,
    actionDate: data.actionDate,
    effectiveDate: data.effectiveDate,
    endDate: data.endDate,
    originDepartmentId: data.originDepartmentId,
    originJobId: data.originJobId,
    originBudgetCode: data.originBudgetCode,
    originBudgetProgramCode: data.originBudgetProgramCode,
    originInstitutionalProcess: data.originInstitutionalProcess,
    originManagementLevel: data.originManagementLevel,
    originWorkplace: data.originWorkplace,
    destinationDepartmentId: data.destinationDepartmentId,
    destinationJobId: data.destinationJobId,
    destinationBudgetCode: data.destinationBudgetCode,
    destinationBudgetProgramCode: data.destinationBudgetProgramCode,
    previousRmu: data.previousRmu,
    newRmu: data.newRmu,
    legalBasis: data.legalBasis,
    reason: data.reason,
    observations: data.observations,
    swornDeclaration:     data.swornDeclaration,
    possessionEnabled:    data.possessionEnabled,
    institutionalProcess: data.institutionalProcess,
    managementLevel:      data.managementLevel,
    workplace:            data.workplace,
    dthDirectorId:        data.dthDirectorId,
    authorityNominatorId: data.authorityNominatorId,
    elaboratorId:         data.elaboratorId,
    reviewerId:           data.reviewerId,
    registrarId:          data.registrarId,
    // Motivo (0 = borrar) y bloque de comunicación electrónica / firma del servidor (reemplaza el bloque).
    leaveReasonId:        data.leaveReasonId,
    notification:         data.notification,
  });

  const handleUpdate = (data: CreatePersonnelActionRequest) => {
    updateAction(buildUpdatePayload(data), {
      onSuccess: () => {
        setEditFormDirty(false);
        setEditOpen(false);
      },
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isError || !action) {
    return (
      <div className="container mx-auto p-6">
        <p className="text-destructive">No se pudo cargar la acción de personal.</p>
        <Link href="/personnel-actions">
          <Button variant="outline" className="mt-4">
            <ArrowLeft className="mr-2 h-4 w-4" /> Volver al listado
          </Button>
        </Link>
      </div>
    );
  }

  // Firmado ya cargado (por versiones; mientras cargan, por estado): se muestra primero.
  const hasSigned = signedVersions.data
    ? signedVersions.data.some((v) => v.isCurrent)
    : SIGNED_STAGE_STATUSES.includes(action.status);

  const pdfToShow = generatedDocResponse?.pdfBase64 ?? createdDocPdfBase64 ?? undefined;
  const fileNameToShow = generatedDocResponse?.fileName ?? action.generatedDocumentFileName ?? createdDocFileName;

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6 max-w-5xl">

      {/* ── Cabecera ──────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <Link href="/personnel-actions">
            <Button variant="ghost" size="sm" className="mb-1 -ml-2 text-muted-foreground">
              <ArrowLeft className="mr-1 h-4 w-4" /> Acciones de Personal
            </Button>
          </Link>
          <h1 className="text-2xl font-bold">
            Acción de Personal #{action.actionId}
          </h1>
          {action.actionNumber && (
            <p className="text-sm text-muted-foreground">{action.actionNumber}</p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <StatusBadge label={workflowStatusLabel(action.status)} tone={workflowStatusTone(action.status)} />
          <Button
            variant="outline"
            size="sm"
            onClick={() => setHistoryOpen(true)}
          >
            <History className="mr-2 h-4 w-4" /> Historial
          </Button>
        </div>
      </div>

      {/* ── Panel de acciones del flujo ───────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider">
            Acciones del trámite
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PersonnelActionActions
            actionId={actionId}
            status={action.status}
            isBusy={isBusy}
            onEdit={() => setEditOpen(true)}
            onGenerateDocument={handleGenerateDocument}
            onMarkPending={markPending}
            onFinalize={finalize}
            onCancel={cancelAction}
            requiresAdUserDisable={action.actionTypeRequiresAdUserDisable ?? false}
            requiresAdUserCreation={action.actionTypeRequiresAdUserCreation ?? false}
            employeeId={action.employeeId}
            onAutoFinalize={async () => { await finalizeAsync(undefined); }}
            onFinalizePreviousAction={async () => { await finalizePreviousVigente(action.employeeId); }}
            reachesVigente={action.actionTypeReachesVigente ?? false}
          />
        </CardContent>
      </Card>

      {/* ── Documento principal según el momento: el firmado si ya existe; si no, el generado (el que se imprime para firmar) ── */}
      {hasSigned ? (
        <SignedDocumentPanel kind="action" id={actionId} canManage={false} />
      ) : (
        <DocumentPreviewPanel
          pdfBase64={pdfToShow}
          fileName={fileNameToShow}
          generatedDocumentId={action.generatedDocumentId}
          onRegenerate={handleGenerateDocument}
          isRegenerating={isGeneratingDocument}
        />
      )}

      {/* ── Datos de la acción (valor único) y situación actual / propuesta (como el documento) ── */}
      <ActionDataCard action={action}>
        <ActionSituationCard
          action={action}
          proposedNames={{
            institutionalProcess: institutionalProcessTypes.find(
              (t) => (t.typeID ?? (t as any).typeId) === action.institutionalProcess
            )?.name,
            managementLevel: managementLevelTypes.find(
              (t) => (t.typeID ?? (t as any).typeId) === action.managementLevel
            )?.name,
            workplace: workplaceTypes.find((t) => (t.typeID ?? (t as any).typeId) === action.workplace)?.name,
          }}
        />
      </ActionDataCard>

      {/* ── Base legal / motivo / observaciones ──────────── */}
      {(action.legalBasis || action.reason || action.observations) && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Sustento</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {action.legalBasis && (
              <div>
                <p className="font-medium text-muted-foreground text-xs uppercase mb-1">Base Legal</p>
                <p>{action.legalBasis}</p>
              </div>
            )}
            {action.reason && (
              <div>
                <p className="font-medium text-muted-foreground text-xs uppercase mb-1">Motivo</p>
                <p>{action.reason}</p>
              </div>
            )}
            {action.observations && (
              <div>
                <p className="font-medium text-muted-foreground text-xs uppercase mb-1">Observaciones</p>
                <p>{action.observations}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Documento generado (consulta) una vez firmado ── */}
      {hasSigned && (
        <DocumentPreviewPanel
          pdfBase64={pdfToShow}
          fileName={fileNameToShow}
          generatedDocumentId={action.generatedDocumentId}
          onRegenerate={handleGenerateDocument}
          isRegenerating={isGeneratingDocument}
        />
      )}

      {/* ── Anexos: se agregan en BORRADOR/GENERADO; después solo consulta (Corrección para cambios) ── */}
      <EntityAttachmentsPanel kind="action" id={actionId} editable={EDITABLE_ACTION_STATUSES.includes(action.status)} />

      {/* ── Dialog Editar ─────────────────────────────────── */}
      <Dialog open={editOpen} onOpenChange={guardedEditOpenChange}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar Acción de Personal</DialogTitle>
            <DialogDescription>Modifica los datos de esta acción de personal.</DialogDescription>
          </DialogHeader>
          <PersonnelActionForm
            defaultValues={action}
            isEdit
            isBusy={isBusy}
            onSubmit={handleUpdate}
            onCancel={() => guardedEditOpenChange(false)}
            onDirtyChange={setEditFormDirty}
          />
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog
        open={editConfirmOpen}
        onClose={closeEditConfirm}
        onConfirmExit={confirmEditExit}
      />

      {/* ── Dialog Historial ──────────────────────────────── */}
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" /> Historial de Estados
            </DialogTitle>
            <DialogDescription>Registro cronológico de los cambios de estado de esta acción de personal.</DialogDescription>
          </DialogHeader>
          <StatusHistoryTimeline actionId={actionId} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
