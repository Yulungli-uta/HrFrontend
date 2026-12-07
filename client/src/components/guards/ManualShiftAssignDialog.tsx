import { useDirtyCloseGuard } from '@/hooks/useDirtyCloseGuard';
import { UnsavedChangesDialog } from '@/components/ui/UnsavedChangesDialog';
import { useState, useEffect } from 'react';
import { UserPlus, Loader2, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { EmployeeCombobox } from '@/components/ui/EmployeeCombobox';
import { ScheduleCombobox } from '@/components/ui/ScheduleCombobox';
import { useQuery } from '@tanstack/react-query';
import { Switch } from '@/components/ui/switch';
import { usePlanningMutations } from '@/hooks/guards/useGuards';
import { GuardShiftPlanningAPI, GuardServiceLocationsAPI, GuardRotationGroupsAPI } from '@/lib/api/services/guards';
import { useRefTypesByCategory } from '@/hooks/useRefTypes';
import { REF_TYPE_CATEGORIES } from '@/features/refTypeCategories';
import type { GuardShiftCalendarItemDto, GuardServiceLocationDto, GuardRotationGroupDto, PlanningEmployeeDto } from '@/types/guards';
import { todayEcuador } from "@/lib/clock";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function extractArray<T>(res: any): T[] {
  if (Array.isArray(res)) return res as T[];
  if (Array.isArray(res?.data)) return res.data as T[];
  return [];
}

function today() {
  return todayEcuador();
}

// Guardias activos (con grupo o con cargo de guardia): el que aún no tiene grupo activo se marca en el nombre.
async function searchPlanningEmployees(term: string) {
  const res = await GuardRotationGroupsAPI.getPlanningEmployees(term);
  const items = extractArray<PlanningEmployeeDto>(res).map(e => ({
    ...e,
    fullName: e.hasActiveGroup ? e.fullName : `${e.fullName} · sin grupo`,
  }));
  return { ...res, data: items } as typeof res & { data: typeof items };
}

// ─── Props ────────────────────────────────────────────────────────────────────

type Props = {
  open: boolean;
  onClose: () => void;
  /** Fecha preseleccionada (desde el tablero, opcional) */
  preselectedDate?: string;
};

// ─── Componente ───────────────────────────────────────────────────────────────

export function ManualShiftAssignDialog({ open, onClose, preselectedDate }: Props) {
  const { create, createRecurring } = usePlanningMutations(() => handleClose());

  const [employeeId,  setEmployeeId]  = useState<number | null>(null);
  const [workDate,    setWorkDate]    = useState(preselectedDate ?? today());
  const [scheduleId,  setScheduleId]  = useState<number | null>(null);
  const [locationId,  setLocationId]  = useState<number | null>(null);
  const [groupId,     setGroupId]     = useState<number | null>(null);
  const [notes,       setNotes]       = useState('');
  const [overrideConflict, setOverrideConflict] = useState(false);
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [repeatWeeks,  setRepeatWeeks]  = useState(4);

  // Validación de doble turno
  const [conflictLoading, setConflictLoading] = useState(false);
  const [conflicts,       setConflicts]       = useState<GuardShiftCalendarItemDto[]>([]);
  const [conflictChecked, setConflictChecked] = useState(false);

  // Catálogos
  const { data: locationsResp } = useQuery({
    queryKey: ['guards', 'locations', 'assignable'],
    queryFn:  () => GuardServiceLocationsAPI.getAssignable(),
    staleTime: 60_000,
  });
  const { data: groupsResp } = useQuery({
    queryKey: ['guards', 'rotation-groups', 'all'],
    queryFn:  () => GuardRotationGroupsAPI.getAll(),
    staleTime: 60_000,
  });

  // typeIds desde ref_Types
  const { data: sourceTypes } = useRefTypesByCategory(REF_TYPE_CATEGORIES.GUARD_PLANNING_SOURCE);
  const { data: statusTypes } = useRefTypesByCategory(REF_TYPE_CATEGORIES.GUARD_PLANNING_STATUS);

  const locations: GuardServiceLocationDto[] = extractArray(locationsResp);
  const groups:    GuardRotationGroupDto[]   = extractArray(groupsResp);

  const manualSourceTypeId = extractArray<any>(sourceTypes).find(
    t => t.name === 'MANUAL'
  )?.typeId ?? null;

  const plannedStatusTypeId = extractArray<any>(statusTypes).find(
    t => t.name === 'PLANNED'
  )?.typeId ?? null;

  // Sincronizar fecha preseleccionada cuando se abre
  useEffect(() => {
    if (open) setWorkDate(preselectedDate ?? today());
  }, [open, preselectedDate]);

  // Verificar conflicto de doble turno al cambiar empleado o fecha
  useEffect(() => {
    if (!employeeId || !workDate) {
      setConflicts([]);
      setConflictChecked(false);
      setOverrideConflict(false);
      return;
    }

    let cancelled = false;
    setConflictLoading(true);
    setConflicts([]);
    setConflictChecked(false);
    setOverrideConflict(false);

    GuardShiftPlanningAPI.getCalendar({
      employeeId,
      startDate: workDate,
      endDate:   workDate,
    }).then(res => {
      if (cancelled) return;
      const items: GuardShiftCalendarItemDto[] = extractArray(res);
      const activos = items.filter(i => i.status !== 'CANCELLED' && i.status !== 'Cancelado');
      setConflicts(activos);
      setConflictChecked(true);
    }).catch(() => {
      if (!cancelled) setConflictChecked(true);
    }).finally(() => {
      if (!cancelled) setConflictLoading(false);
    });

    return () => { cancelled = true; };
  }, [employeeId, workDate]);

  const handleClose = () => {
    setEmployeeId(null);
    setWorkDate(preselectedDate ?? today());
    setScheduleId(null);
    setLocationId(null);
    setGroupId(null);
    setNotes('');
    setConflicts([]);
    setConflictChecked(false);
    setOverrideConflict(false);
    setRepeatWeekly(false);
    setRepeatWeeks(4);
    createRecurring.reset();
    onClose();
  };

  const handleSubmit = () => {
    if (!employeeId || !locationId || !scheduleId || !workDate) return;
    if (!manualSourceTypeId || !plannedStatusTypeId) return;

    if (repeatWeekly) {
      createRecurring.mutate({
        employeeId,
        locationId,
        startDate: workDate,
        scheduleId,
        repeatWeeks,
        groupId:             groupId ?? undefined,
        notes:               notes.trim() || undefined,
        planningSourceTypeId: manualSourceTypeId,
        statusTypeId:         plannedStatusTypeId,
      });
      return;
    }

    create.mutate({
      employeeId,
      locationId,
      workDate,
      scheduleId,
      groupId:             groupId ?? undefined,
      notes:               notes.trim() || undefined,
      planningSourceTypeId: manualSourceTypeId,
      statusTypeId:         plannedStatusTypeId,
    });
  };

  const isSaving    = create.isPending || createRecurring.isPending;
  const hasConflict = conflicts.length > 0;
  const typesReady  = !!manualSourceTypeId && !!plannedStatusTypeId;
  const recurringResult = createRecurring.data?.status === 'success' ? createRecurring.data.data : null;

  const canSubmit =
    !!employeeId &&
    !!locationId &&
    !!scheduleId &&
    !!workDate &&
    !!repeatWeeks && repeatWeeks >= 1 && repeatWeeks <= 52 &&
    typesReady &&
    // En modo recurrente el backend valida y omite cada semana con conflicto por su
    // cuenta (ver resumen al terminar) — no se bloquea el envío por el conflicto del
    // primer día como en la asignación de un solo turno.
    (repeatWeekly || !hasConflict || overrideConflict) &&
    !conflictLoading;

  const guard = useDirtyCloseGuard(open, handleClose);
  return (
    <>
    <Dialog open={open} onOpenChange={v => !v && guard.requestClose()}>
      <DialogContent {...guard.dirtyProps}
        className="sm:max-w-xl max-h-[92dvh] p-4 sm:p-6 w-[calc(100%-1rem)] grid-rows-[auto_minmax(0,1fr)_auto]"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-4 w-4" />
            Asignar guardia manualmente
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-1 overflow-y-auto min-h-0 px-1 -mx-1">

          {/* Guardia */}
          <div>
            <Label className="text-xs">Guardia *</Label>
            <div className="mt-1">
              <EmployeeCombobox
                value={employeeId}
                onSelect={v => { setEmployeeId(v); setOverrideConflict(false); }}
                placeholder="Buscar guardia…"
                searchFn={searchPlanningEmployees}
                searchKey="guard-planning-employees-search"
              />
            </div>
          </div>

          {/* Fecha y turno */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="workDate" className="text-xs">Fecha de trabajo *</Label>
              <Input
                id="workDate"
                type="date"
                value={workDate}
                onChange={e => { setWorkDate(e.target.value); setOverrideConflict(false); }}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">Turno rotativo *</Label>
              <div className="mt-1">
                <ScheduleCombobox
                  value={scheduleId}
                  label={null}
                  placeholder="Seleccionar turno rotativo…"
                  onSelect={id => setScheduleId(id)}
                  onlyRotating
                />
              </div>
            </div>
          </div>

          {/* Repetir semanalmente */}
          {!recurringResult && (
            <div className="flex items-center justify-between gap-3 rounded-md border p-2">
              <div>
                <Label className="text-xs">Repetir semanalmente</Label>
                <p className="text-xs text-muted-foreground">
                  Crea el mismo turno cada semana a partir de la fecha de arriba.
                </p>
              </div>
              <Switch checked={repeatWeekly} onCheckedChange={setRepeatWeekly} />
            </div>
          )}
          {!recurringResult && repeatWeekly && (
            <div>
              <Label htmlFor="repeatWeeks" className="text-xs">Cantidad de semanas *</Label>
              <Input
                id="repeatWeeks"
                type="number"
                min={1}
                max={52}
                value={repeatWeeks}
                onChange={e => setRepeatWeeks(Math.max(1, Math.min(52, Number(e.target.value) || 1)))}
                className="mt-1 w-28"
              />
            </div>
          )}

          {/* Resumen de asignación recurrente */}
          {recurringResult && (
            <div className="rounded-md border p-3 bg-muted/30 space-y-1.5 text-xs">
              <p className="font-semibold">
                {recurringResult.generated} de {recurringResult.generated + recurringResult.skipped + recurringResult.errors} semana(s) creadas
                {recurringResult.skipped > 0 && `, ${recurringResult.skipped} omitida(s) por conflicto`}
                {recurringResult.errors > 0 && `, ${recurringResult.errors} error(es)`}
              </p>
              {recurringResult.messages.length > 1 && (
                <ul className="space-y-0.5 max-h-32 overflow-y-auto text-muted-foreground">
                  {recurringResult.messages.slice(1).map((m, i) => <li key={i}>{m}</li>)}
                </ul>
              )}
            </div>
          )}

          {/* Verificación de doble turno (informativa para la primera fecha; en modo
              recurrente cada semana se valida/omite por separado en el backend) */}
          {!recurringResult && employeeId && conflictLoading && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Verificando turnos del guardia en esa fecha…
            </div>
          )}

          {!recurringResult && employeeId && conflictChecked && !hasConflict && !conflictLoading && (
            <div className="flex items-center gap-2 text-xs text-success">
              <CheckCircle2 className="h-3.5 w-3.5" />
              El guardia no tiene turnos asignados ese día.
            </div>
          )}

          {/* Alerta de doble turno (no aplica en modo recurrente: cada semana se valida y
              omite por separado, ver resumen al final) */}
          {!recurringResult && !repeatWeekly && hasConflict && !conflictLoading && (
            <Alert variant="destructive" className="py-3">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle className="text-sm">Conflicto: doble turno detectado</AlertTitle>
              <AlertDescription className="text-xs space-y-1 mt-1">
                <p>
                  El guardia ya tiene{' '}
                  {conflicts.length === 1 ? 'un turno asignado' : `${conflicts.length} turnos asignados`}{' '}
                  el <strong>{workDate}</strong>:
                </p>
                <ul className="mt-1.5 space-y-0.5 pl-1">
                  {conflicts.map(c => (
                    <li key={c.planningId} className="flex items-start gap-1">
                      <span className="shrink-0">•</span>
                      <span>
                        {c.scheduleCode ? <strong>[{c.scheduleCode}]</strong> : null}{' '}
                        {c.scheduleDescription} — {c.locationName}
                      </span>
                    </li>
                  ))}
                </ul>
                <label className="flex items-center gap-2 mt-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    className="rounded"
                    checked={overrideConflict}
                    onChange={e => setOverrideConflict(e.target.checked)}
                  />
                  <span>Entiendo el conflicto y deseo continuar de todas formas</span>
                </label>
              </AlertDescription>
            </Alert>
          )}

          {/* Ubicación y grupo */}
          <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="locationId" className="text-xs">Ubicación *</Label>
            <select
              id="locationId"
              className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
              value={locationId ?? ''}
              onChange={e => setLocationId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">— Seleccionar ubicación —</option>
              {locations.map(l => (
                <option key={l.locationId} value={l.locationId}>
                  {l.locationCode ? `[${l.locationCode}] ` : ''}{l.locationName}
                </option>
              ))}
            </select>
          </div>

          {/* Grupo (opcional) */}
          <div>
            <Label htmlFor="groupId" className="text-xs">Grupo (opcional)</Label>
            <select
              id="groupId"
              className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
              value={groupId ?? ''}
              onChange={e => setGroupId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">— Sin grupo —</option>
              {groups.map(g => (
                <option key={g.groupId} value={g.groupId}>{g.name}</option>
              ))}
            </select>
          </div>
          </div>

          {/* Notas */}
          <div>
            <Label className="text-xs">Notas (opcional)</Label>
            <Textarea
              className="mt-1"
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Observaciones sobre esta asignación…"
            />
          </div>

          {/* Advertencia si los typeIds aún no cargaron */}
          {!typesReady && (
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Loader2 className="h-3 w-3 animate-spin" />
              Cargando configuración del sistema…
            </p>
          )}

          {/* Ciclo de vida del estado */}
          {/* <details className="group rounded-md border border-primary/30 bg-primary/10 p-3">
            <summary className="cursor-pointer select-none text-xs font-semibold text-primary flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5 shrink-0" />
              Ciclo de vida del turno asignado
              <span className="ml-auto text-xs font-normal group-open:hidden">Ver</span>
            </summary>
            <ol className="mt-2 text-xs text-primary space-y-1 pl-1">
              <li className="flex items-start gap-1.5">
                <span className="shrink-0 font-bold">1.</span>
                <span>Se crea en estado <strong>PLANNED</strong> — el guardia tiene turno asignado.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <span className="shrink-0 font-bold">2.</span>
                <span>Si se aprueba un reemplazo pasa a <strong>REPLACED</strong> — el reemplazante cubre el turno.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <span className="shrink-0 font-bold">3.</span>
                <span>Al cierre del día el job cruza con las picadas: <strong>COMPLETED</strong> si asistió, <strong>COVERED_BY_LEAVE</strong> si el turno coincide con vacación, permiso o licencia médica, <strong>ABSENT</strong> si no hubo registro.</span>
              </li>
            </ol>
          </details> */}
        </div>

        <DialogFooter>
          {recurringResult ? (
            <Button onClick={handleClose}>Cerrar</Button>
          ) : (
            <>
              <Button variant="outline" onClick={handleClose} disabled={isSaving}>
                Cancelar
              </Button>
              <Button onClick={handleSubmit} disabled={isSaving || !canSubmit}>
                {isSaving
                  ? <><Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />Guardando…</>
                  : repeatWeekly ? `Asignar ${repeatWeeks} semana(s)` : 'Asignar turno'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <UnsavedChangesDialog open={guard.confirmOpen} onClose={guard.closeConfirm} onConfirmExit={guard.confirmExit} />
    </>
  );
}
