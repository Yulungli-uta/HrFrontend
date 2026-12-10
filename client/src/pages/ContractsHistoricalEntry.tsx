// src/pages/ContractsHistoricalEntry.tsx
import { useState } from 'react';
import { Link } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { History, Plus } from 'lucide-react';
import { RowAction } from '@/components/ui/row-action';
import { ContractDialog } from '@/components/contracts/ContractDialog';
import { HistoricalCompletionDialog, type HistoricalStatusOption } from '@/components/documents/HistoricalCompletionDialog';
import { ContractsRHAPI } from '@/lib/api';
import { CONTRACT_DIRECTORY_CODE, CONTRACT_ENTITY_TYPE } from '@/features/constants';
import { addDays, todayEcuador } from "@/lib/clock";

type DialogMode = 'create' | 'view' | 'edit';

/** Estados que puede elegir el usuario al cerrar el histórico (el servidor valida cada uno). */
const CONTRACT_HISTORICAL_STATUSES: HistoricalStatusOption[] = [
  { value: 'FINALIZADO', label: 'Finalizado', hint: 'El contrato se cumplió hasta su fecha de fin.' },
  { value: 'VENCIDO', label: 'Vencido', hint: 'Terminó por vencimiento del plazo.' },
  { value: 'RENUNCIA', label: 'Renuncia', hint: 'Terminó antes por renuncia de la persona.' },
  { value: 'ANULADO', label: 'Anulado', hint: 'El contrato existió pero quedó sin efecto.' },
  { value: 'VIGENTE', label: 'Vigente', hint: 'Solo si la fecha de fin es indefinida (31/12/9999).' },
];

/** Ayer (YYYY-MM-DD) — un contrato histórico ya concluyó, nunca empieza/termina hoy ni futuro. */
function yesterday(): string {
  return addDays(todayEcuador(), -1);
}

export default function ContractsHistoricalEntry() {
  const [open, setOpen] = useState(true);
  const [mode, setMode] = useState<DialogMode>('create');
  const [lastCreatedId, setLastCreatedId] = useState<number | null>(null);
  const [completionOpen, setCompletionOpen] = useState(false);
  // Estado final elegido; null = el contrato creado sigue en BORRADOR sin cerrar.
  const [completedStatus, setCompletedStatus] = useState<string | null>(null);
  // `key` nuevo = formulario vacío al registrar otro contrato.
  const [formKey, setFormKey] = useState(0);
  const maxDate = yesterday();

  // Al guardar o cerrar se queda en esta pantalla. Antes navegaba al listado de Contratos
  // ("Nuevo contrato" en el menú) y parecía que la pantalla regresaba a creación.
  const openForm = () => {
    setMode('create');
    setFormKey((k) => k + 1);
    setOpen(true);
  };

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6 max-w-5xl">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <History className="h-6 w-6" /> Ingresar Histórico
        </h1>
        <p className="text-sm text-muted-foreground">
          Registra un contrato pasado que nunca se cargó al sistema, con su fecha real.
        </p>
      </div>

      <Alert className="border-primary/40 bg-primary/10 text-primary">
        <History className="h-4 w-4" />
        <AlertDescription>
          Esto es un registro <strong>histórico</strong>: usa la fecha real en que ocurrió, no la
          de hoy. Al guardar los datos eliges el estado final y cargas el documento firmado si lo tienes.
        </AlertDescription>
      </Alert>

      {lastCreatedId && (
        <Alert className="border-success/40 bg-success/10 text-success">
          <AlertDescription className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span>
              {completedStatus
                ? `Contrato histórico #${lastCreatedId} guardado en estado ${completedStatus}.`
                : `Contrato histórico #${lastCreatedId} creado: falta elegir su estado final.`}
            </span>
            <div className="flex gap-2 flex-wrap">
              {!completedStatus && (
                <Button variant="outline" size="sm" onClick={() => setCompletionOpen(true)}>
                  <History className="mr-2 h-4 w-4" /> Completar registro
                </Button>
              )}
              <Link href={`/contracts/${lastCreatedId}`}>
                <RowAction action="view" label="Ver contrato" />
              </Link>
            </div>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {open ? 'El formulario está abierto.' : 'Puedes registrar otro contrato histórico.'}
          </p>
          {!open && (
            <Button onClick={openForm}>
              <Plus className="mr-2 h-4 w-4" /> Registrar contrato histórico
            </Button>
          )}
        </CardContent>
      </Card>

      <ContractDialog
        key={formKey}
        open={open}
        onOpenChange={setOpen}
        mode={mode}
        setMode={setMode}
        selected={null}
        maxDate={maxDate}
        onCreated={(id) => {
          setLastCreatedId(id);
          setCompletedStatus(null);
          setCompletionOpen(true);
        }}
      />

      {lastCreatedId != null && (
        <HistoricalCompletionDialog
          open={completionOpen}
          onOpenChange={setCompletionOpen}
          subject="el contrato"
          entityId={lastCreatedId}
          directoryCode={CONTRACT_DIRECTORY_CODE}
          entityType={CONTRACT_ENTITY_TYPE}
          statusOptions={CONTRACT_HISTORICAL_STATUSES}
          defaultStatus="FINALIZADO"
          complete={ContractsRHAPI.completeHistorical}
          onCompleted={(status) => setCompletedStatus(status)}
        />
      )}
    </div>
  );
}
