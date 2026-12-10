import { useDirtyCloseGuard } from '@/hooks/useDirtyCloseGuard';
import { RowAction } from "@/components/ui/row-action";
import { UnsavedChangesDialog } from '@/components/ui/UnsavedChangesDialog';
import { useState } from 'react';
import { ClipboardList, Plus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { ScheduleCombobox } from '@/components/ui/ScheduleCombobox';
import {
  useCoverageRequirementsPaged, useCoverageMutations,
  useGuardLocationsAssignable,
} from '@/hooks/guards/useGuards';
import { DataPagination } from '@/components/ui/DataPagination';
import type {
  GuardShiftCoverageRequirementDto,
  CreateCoverageRequirementDto,
  UpdateCoverageRequirementDto,
} from '@/types/guards';
import { todayEcuador } from "@/lib/clock";
import { dateRangeError } from '@/lib/dateRangeValidation';

// Rango permitido por el backend (GuardShiftCoverageRequirementService.ValidateRequiredGuards).
const MIN_REQUIRED_GUARDS = 1;
const MAX_REQUIRED_GUARDS = 50;

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

type DialogMode = 'create' | 'edit';

export default function GuardCoverageRequirementsPage() {
  const {
    items: requirements, isLoading, page, pageSize, totalCount,
    totalPages, hasPreviousPage, hasNextPage, goToPage, setPageSize, infinite,
  } = useCoverageRequirementsPaged(20);
  const { create, update } = useCoverageMutations();
  const { data: locResp } = useGuardLocationsAssignable();

  const locations = locResp?.status === 'success' ? locResp.data : [];

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<DialogMode>('create');
  const [selected, setSelected] = useState<GuardShiftCoverageRequirementDto | null>(null);
  const [form, setForm] = useState({
    locationId: 0,
    scheduleId: null as number | null,
    scheduleLabel: '',
    dayOfWeek: 1,
    requiredGuards: 1,
    validFrom: todayEcuador(),
    validTo: '',
    isActive: true,
    notes: '',
  });
  const guard = useDirtyCloseGuard(open, () => setOpen(false));
  const setFormTouched: typeof setForm = (v) => { guard.touch(); setForm(v); };

  const openCreate = () => {
    setForm({
      locationId: 0, scheduleId: null, scheduleLabel: '',
      dayOfWeek: 1, requiredGuards: 1,
      validFrom: todayEcuador(),
      validTo: '', isActive: true, notes: '',
    });
    setMode('create');
    setSelected(null);
    setOpen(true);
  };

  const openEdit = (r: GuardShiftCoverageRequirementDto) => {
    setForm({
      locationId: r.locationId,
      scheduleId: r.scheduleId,
      scheduleLabel: r.scheduleDescription,
      dayOfWeek: r.dayOfWeek,
      requiredGuards: r.requiredGuards,
      validFrom: r.validFrom,
      validTo: r.validTo ?? '',
      isActive: r.isActive,
      notes: r.notes ?? '',
    });
    setMode('edit');
    setSelected(r);
    setOpen(true);
  };

  const handleSubmit = () => {
    if (!form.locationId || !form.scheduleId || requiredGuardsInvalid || rangeError) return;
    if (mode === 'create') {
      const dto: CreateCoverageRequirementDto = {
        locationId: form.locationId,
        scheduleId: form.scheduleId,
        dayOfWeek: form.dayOfWeek,
        requiredGuards: form.requiredGuards,
        validFrom: form.validFrom,
        validTo: form.validTo || undefined,
        notes: form.notes || undefined,
      };
      create.mutate(dto, { onSuccess: (r) => { if (r.status === 'success') setOpen(false); } });
    } else if (selected) {
      const dto: UpdateCoverageRequirementDto = {
        dayOfWeek: form.dayOfWeek,
        requiredGuards: form.requiredGuards,
        validFrom: form.validFrom,
        validTo: form.validTo || undefined,
        isActive: form.isActive,
        notes: form.notes || undefined,
      };
      update.mutate({ id: selected.requirementId, dto }, { onSuccess: (r) => { if (r.status === 'success') setOpen(false); } });
    }
  };

  const isSaving = create.isPending || update.isPending;
  // Mismo rango que valida el backend (1 a 50): sin negativos, sin cero, sin decimales.
  const rangeError = dateRangeError(form.validFrom, form.validTo, { fromLabel: 'Válido desde', toLabel: 'Válido hasta' });
  const requiredGuardsInvalid = !Number.isInteger(form.requiredGuards)
    || form.requiredGuards < MIN_REQUIRED_GUARDS || form.requiredGuards > MAX_REQUIRED_GUARDS;

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <ClipboardList className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Requisitos de Cobertura</h1>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4 mr-2" />
          Nuevo requisito
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Requisitos configurados
            {totalCount > 0 && (
              <span className="ml-2 text-sm font-normal text-muted-foreground">({totalCount})</span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground py-4">Cargando requisitos…</p>
          ) : requirements.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">No hay requisitos de cobertura configurados.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ubicación</TableHead>
                  <TableHead>Horario</TableHead>
                  <TableHead>Día</TableHead>
                  <TableHead>Guardias req.</TableHead>
                  <TableHead>Válido desde</TableHead>
                  <TableHead>Válido hasta</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requirements.map(r => (
                  <TableRow key={r.requirementId}>
                    <TableCell className="font-medium text-sm">{r.locationName}</TableCell>
                    <TableCell className="text-sm">{r.scheduleDescription}</TableCell>
                    <TableCell>{DAY_NAMES[r.dayOfWeek] ?? r.dayOfWeekName}</TableCell>
                    <TableCell className="text-center font-bold">{r.requiredGuards}</TableCell>
                    <TableCell className="font-mono text-sm">{r.validFrom}</TableCell>
                    <TableCell className="font-mono text-sm">{r.validTo ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant={r.isActive ? 'default' : 'secondary'}>
                        {r.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <RowAction action="edit" onClick={() => openEdit(r)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {totalPages > 1 && (
            <DataPagination
              infinite={infinite}
              itemLabel="requerimientos"
              page={page}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              hasPreviousPage={hasPreviousPage}
              hasNextPage={hasNextPage}
              onPageChange={goToPage}
              onPageSizeChange={setPageSize}
              disabled={isLoading}
            />
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={v => (v ? setOpen(true) : guard.requestClose())}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{mode === 'create' ? 'Nuevo requisito de cobertura' : 'Editar requisito'}</DialogTitle>
            <DialogDescription>
              {mode === 'create'
                ? 'Define un nuevo requisito de cobertura de guardias para una ubicación.'
                : 'Modifica el requisito de cobertura seleccionado.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {mode === 'create' && (
              <>
                <div>
                  <Label>Ubicación *</Label>
                  <select
                    className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
                    value={form.locationId || ''}
                    onChange={e => setFormTouched(f => ({ ...f, locationId: Number(e.target.value) }))}
                  >
                    <option value="">Seleccionar ubicación…</option>
                    {locations.map(l => (
                      <option key={l.locationId} value={l.locationId}>
                        {l.locationCode ? `[${l.locationCode}] ` : ''}{l.locationName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Horario *</Label>
                  <div className="mt-1">
                    <ScheduleCombobox
                      value={form.scheduleId}
                      label={form.scheduleLabel || null}
                      placeholder="Buscar horario…"
                      onSelect={(id, s) => setFormTouched(f => ({
                        ...f,
                        scheduleId: id,
                        scheduleLabel: s ? `${s.description}` : '',
                      }))}
                    />
                  </div>
                </div>
              </>
            )}
            {mode === 'edit' && selected && (
              <div className="bg-muted rounded p-3 text-sm space-y-0.5">
                <p><span className="text-muted-foreground">Ubicación:</span> {selected.locationName}</p>
                <p><span className="text-muted-foreground">Horario:</span> {selected.scheduleDescription}</p>
              </div>
            )}
            <div>
              <Label>Día de la semana</Label>
              <select
                className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
                value={form.dayOfWeek}
                onChange={e => setFormTouched(f => ({ ...f, dayOfWeek: Number(e.target.value) }))}
              >
                {DAY_NAMES.map((name, i) => <option key={i} value={i}>{name}</option>)}
              </select>
            </div>
            <div>
              <Label>Guardias requeridos</Label>
              <Input
                type="number" min={MIN_REQUIRED_GUARDS} max={MAX_REQUIRED_GUARDS} step={1}
                value={form.requiredGuards}
                aria-invalid={requiredGuardsInvalid}
                onChange={e => setFormTouched(f => ({ ...f, requiredGuards: Number(e.target.value) }))}
              />
              {requiredGuardsInvalid && (
                <p className="text-xs text-destructive mt-1">
                  Debe ser un número entero entre {MIN_REQUIRED_GUARDS} y {MAX_REQUIRED_GUARDS}.
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Válido desde</Label>
                <Input type="date" value={form.validFrom} onChange={e => setFormTouched(f => ({ ...f, validFrom: e.target.value }))} />
              </div>
              <div>
                <Label>Válido hasta</Label>
                <Input type="date" min={form.validFrom} value={form.validTo} onChange={e => setFormTouched(f => ({ ...f, validTo: e.target.value }))} />
              </div>
            </div>
            {rangeError && <p className="text-xs text-destructive">{rangeError}</p>}
            {mode === 'edit' && (
              <div className="flex items-center justify-between">
                <Label>Activo</Label>
                <Switch checked={form.isActive} onCheckedChange={v => setFormTouched(f => ({ ...f, isActive: v }))} />
              </div>
            )}
            <div>
              <Label>Notas</Label>
              <Input value={form.notes} onChange={e => setFormTouched(f => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={isSaving}>Cancelar</Button>
            <Button
              onClick={handleSubmit}
              disabled={isSaving || !form.locationId || !form.scheduleId || requiredGuardsInvalid || !!rangeError}
            >
              {isSaving ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <UnsavedChangesDialog open={guard.confirmOpen} onClose={guard.closeConfirm} onConfirmExit={guard.confirmExit} />
    </div>
  );
}
