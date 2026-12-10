// src/pages/PersonnelActionsHistoricalEntry.tsx
import { RowAction } from "@/components/ui/row-action";
import { useState } from 'react';
import { Link } from 'wouter';
import { useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { UnsavedChangesDialog } from '@/components/ui/UnsavedChangesDialog';
import { History, Loader2, Upload } from 'lucide-react';
import { PersonnelActionsAPI } from '@/lib/api/services/contracts';
import { PersonnelActionForm } from '@/components/personnelActions/PersonnelActionForm';
import { HistoricalCompletionDialog, type HistoricalStatusOption } from '@/components/documents/HistoricalCompletionDialog';
import { PERSONNEL_ACTION_DIRECTORY_CODE, PERSONNEL_ACTION_ENTITY_TYPE } from '@/features/constants';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { useToast } from '@/hooks/use-toast';
import { parseApiError } from '@/lib/error-handling';
import type { CreatePersonnelActionRequest } from '@/types/personnel-actions';
import { addDays, todayEcuador } from "@/lib/clock";

/** Estados que puede elegir el usuario al cerrar el histórico (el servidor valida cada uno). */
const ACTION_HISTORICAL_STATUSES: HistoricalStatusOption[] = [
  { value: 'FINALIZADO', label: 'Finalizado', hint: 'La acción se cumplió y ya no es la situación actual del empleado.' },
  { value: 'VIGENTE', label: 'Vigente', hint: 'Solo tipos que quedan vigentes (nombramiento, traslado, encargo…), si es la acción más reciente del empleado y no ha concluido.' },
  { value: 'ANULADO', label: 'Anulado', hint: 'La acción existió pero quedó sin efecto.' },
];

/** Ayer (YYYY-MM-DD) — un registro histórico ya concluyó, nunca es hoy ni futuro. */
function yesterday(): string {
  return addDays(todayEcuador(), -1);
}

export default function PersonnelActionsHistoricalEntry() {
  const { toast } = useToast();
  const [pendingData, setPendingData] = useState<CreatePersonnelActionRequest | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lastCreatedId, setLastCreatedId] = useState<number | null>(null);
  const [completionOpen, setCompletionOpen] = useState(false);
  // Estado final elegido; null = la acción creada sigue en BORRADOR sin cerrar.
  const [completedStatus, setCompletedStatus] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const maxDate = yesterday();

  const {
    setIsFormDirty,
    handleOpenChange: guardedBack,
    confirmOpen: unsavedConfirmOpen,
    confirmExit: confirmUnsavedExit,
    closeConfirm: closeUnsavedConfirm,
  // Cancelar limpia el formulario y se queda en esta pantalla. Antes navegaba al listado de
  // Acciones ("Nueva Acción" en el menú) y parecía que la pantalla regresaba a creación.
  } = useUnsavedChangesGuard(() => setFormKey((k) => k + 1));

  const createMutation = useMutation({
    mutationFn: (data: CreatePersonnelActionRequest) => PersonnelActionsAPI.create(data),
    onSuccess: (res) => {
      if (res.status === 'error') {
        // res.error ya trae el mensaje real del backend (ProblemDetails.detail, ver core/fetch.ts);
        // el parseApiError de este archivo exige un campo "status" que ese objeto no tiene y
        // devolvía siempre el mensaje genérico de 500.
        toast({ title: '❌ Error', description: res.error.message, variant: 'destructive' });
        setConfirmOpen(false);
        return;
      }
      toast({
        title: '✅ Registro histórico creado',
        description: 'Ahora elija el estado final y cargue el documento firmado si lo tiene.',
      });
      setIsFormDirty(false);
      setConfirmOpen(false);
      setLastCreatedId(res.data.actionId);
      setCompletedStatus(null);
      setPendingData(null);
      setFormKey((k) => k + 1);
      setCompletionOpen(true);
    },
    onError: (error: any) => {
      toast({ title: '❌ Error', description: parseApiError(error).message, variant: 'destructive' });
      setConfirmOpen(false);
    },
  });

  const handleFormSubmit = (data: CreatePersonnelActionRequest) => {
    setPendingData(data);
    setConfirmOpen(true);
  };

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6 max-w-5xl">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <History className="h-6 w-6" /> Ingresar Histórico
        </h1>
        <p className="text-sm text-muted-foreground">
          Registra un movimiento pasado que nunca se cargó al sistema, con su fecha real.
        </p>
      </div>

      <Alert className="border-primary/40 bg-primary/10 text-primary">
        <History className="h-4 w-4" />
        <AlertDescription>
          Esto es un registro <strong>histórico</strong>: usa la fecha real en que ocurrió, no la de hoy.
          Después de guardar los datos elige el estado final (Finalizado, Vigente o Anulado) y cargas
          el documento firmado si lo tienes. Solo una acción Vigente actualiza el estado actual del
          empleado (departamento, cargo, sueldo), y el sistema lo permite únicamente si es su acción
          más reciente.
        </AlertDescription>
      </Alert>

      {lastCreatedId != null && (
        <Alert className="border-success/40 bg-success/10 text-success">
          <AlertDescription className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span>
              {completedStatus
                ? `Acción histórica #${lastCreatedId} guardada en estado ${completedStatus}.`
                : `Acción histórica #${lastCreatedId} creada: falta elegir su estado final.`}
            </span>
            <div className="flex gap-2 flex-wrap">
              {!completedStatus && (
                <Button variant="outline" size="sm" onClick={() => setCompletionOpen(true)}>
                  <Upload className="mr-2 h-4 w-4" /> Completar registro
                </Button>
              )}
              <Link href={`/personnel-actions/${lastCreatedId}`}>
                <RowAction action="view" label="Ver acción" />
              </Link>
            </div>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Datos del registro histórico</CardTitle>
          <CardDescription>Mismo formulario que una acción nueva — la diferencia es la fecha.</CardDescription>
        </CardHeader>
        <CardContent>
          <PersonnelActionForm
            key={formKey}
            isBusy={createMutation.isPending}
            onSubmit={handleFormSubmit}
            onCancel={() => guardedBack(false)}
            onDirtyChange={setIsFormDirty}
            maxDate={maxDate}
            allowOriginRmuEdit
            allowActionNumberEdit
            allowInactiveEmployees
          />
        </CardContent>
      </Card>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Confirmas guardar este registro histórico?</AlertDialogTitle>
            <AlertDialogDescription>
              Se guardará con la fecha indicada. En el siguiente paso elegirás su estado final y
              cargarás el documento firmado si lo tienes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={createMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={createMutation.isPending}
              onClick={(e) => { e.preventDefault(); if (pendingData) createMutation.mutate(pendingData); }}
            >
              {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar y guardar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <UnsavedChangesDialog
        open={unsavedConfirmOpen}
        onClose={closeUnsavedConfirm}
        onConfirmExit={confirmUnsavedExit}
      />

      {/* Último paso: estado final elegido + firmado opcional + anexos. El servidor no dispara AD
          ni separación de contrato en un histórico. */}
      {lastCreatedId != null && (
        <HistoricalCompletionDialog
          open={completionOpen}
          onOpenChange={setCompletionOpen}
          subject="la acción"
          entityId={lastCreatedId}
          directoryCode={PERSONNEL_ACTION_DIRECTORY_CODE}
          entityType={PERSONNEL_ACTION_ENTITY_TYPE}
          statusOptions={ACTION_HISTORICAL_STATUSES}
          defaultStatus="FINALIZADO"
          showAnnexes
          complete={PersonnelActionsAPI.completeHistorical}
          onCompleted={(status) => setCompletedStatus(status)}
        />
      )}
    </div>
  );
}
