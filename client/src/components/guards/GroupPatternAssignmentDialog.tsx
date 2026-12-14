import { useEffect, useState } from 'react';
import { RowAction } from "@/components/ui/row-action";
import { RotateCw, Loader2 } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useRotationPatterns, useGroupPatterns, useGroupPatternMutations } from '@/hooks/guards/useGuards';
import { nearestSundayOnOrBefore } from '@/lib/guardRotationPattern';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '@/components/ui/UnsavedChangesDialog';
import type { LocationGroupDetailDto, RotationPatternDto, RotationPatternDetailDto, GuardGroupRotationPatternDto } from '@/types/guards';
import { addMonths, todayEcuador } from "@/lib/clock";
import { dateRangeError } from "@/lib/dateRangeValidation";

const today = todayEcuador();

const SEQ_COLORS: Record<string, string> = {
  L: 'bg-muted text-muted-foreground',
  M: 'bg-warning/10 text-warning',
  T: 'bg-warning/10 text-warning',
  N: 'bg-primary/10 text-primary',
};

function detailLetter(d: RotationPatternDetailDto): string {
  if (d.isRestDay) return 'L';
  const code = (d.scheduleCode ?? '').toUpperCase();
  if (code.includes('M')) return 'M';
  if (code.includes('T')) return 'T';
  if (code.includes('N')) return 'N';
  return code.slice(0, 1) || '?';
}

function PatternDayChips({ pattern }: { pattern: RotationPatternDto }) {
  return (
    <div className="mt-1.5 space-y-1">
      <p className="text-xs text-muted-foreground">{pattern.cycleDays} días de ciclo</p>
      <div className="flex flex-wrap gap-0.5">
        {pattern.details.map(d => {
          const letter = detailLetter(d);
          return (
            <span
              key={d.dayOrder}
              title={d.isRestDay ? 'Libre' : (d.scheduleDescription ?? d.scheduleCode ?? `Día ${d.dayOrder}`)}
              className={`w-6 h-6 rounded text-xs flex flex-col items-center justify-center font-semibold ${SEQ_COLORS[letter] ?? 'bg-muted text-muted-foreground'}`}
            >
              {letter}
            </span>
          );
        })}
      </div>
    </div>
  );
}

type Props = {
  open: boolean;
  group: LocationGroupDetailDto | null;
  onClose: () => void;
};

const BLANK_FORM = { patternId: '', startCycleDate: today, validFrom: today, validTo: '', notes: '' };

export function GroupPatternAssignmentDialog({ open, group, onClose }: Props) {
  const { data: patternsResp } = useRotationPatterns();
  const { data: currentResp, isLoading: loadingCurrent } = useGroupPatterns(group?.groupId ?? null);
  const { assign, update, remove } = useGroupPatternMutations(() => { setEditingId(null); onClose(); });

  const [form, setForm] = useState(BLANK_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);

  const setOpenAdapter = (v: boolean) => { if (!v) onClose(); };
  const { setIsFormDirty, handleOpenChange, close, confirmOpen, confirmExit, closeConfirm } =
    useUnsavedChangesGuard(setOpenAdapter);

  // Al abrir el diálogo (o cambiar de grupo) siempre se parte en modo "asignar nuevo" —
  // "Editar" en la tarjeta del patrón activo es lo que carga sus datos reales al formulario.
  useEffect(() => {
    if (!open) return;
    setForm(BLANK_FORM);
    setEditingId(null);
    setIsFormDirty(false);
  }, [open, group?.groupId]);

  const patterns = patternsResp?.status === 'success' ? patternsResp.data : [];
  const currentPatterns = currentResp?.status === 'success' ? currentResp.data : [];
  const activePattern = currentPatterns.find(p => p.isActive);
  const selectedPattern = patterns.find(p => String(p.patternId) === form.patternId) ?? null;
  const requiresSundayAnchor = selectedPattern?.cycleDays === 7;
  const cycleRangeError = requiresSundayAnchor
    ? null
    : dateRangeError(form.startCycleDate, form.validFrom, { fromLabel: 'Inicio de ciclo', toLabel: 'Válido desde' });

  // El patrón se configura con "Día 1 = Domingo" (dayOrderLabel). Para que eso sea cierto, el
  // inicio de ciclo de un patrón de 7 días tiene que caer siempre en domingo — se calcula solo,
  // no se deja a criterio de quien asigna el patrón (ver nearestSundayOnOrBefore).
  useEffect(() => {
    if (!requiresSundayAnchor || !form.validFrom) return;
    const sunday = nearestSundayOnOrBefore(form.validFrom);
    if (sunday !== form.startCycleDate) {
      setForm(f => ({ ...f, startCycleDate: sunday }));
    }
  }, [requiresSundayAnchor, form.validFrom, form.startCycleDate]);

  // "Válido hasta" se calcula solo, no se escribe a mano: el tope de vigencia de un patrón
  // asignado a un grupo es de 3 meses (pedido del usuario 2026-10-05, QA obs. 10-11).
  useEffect(() => {
    if (!form.validFrom) return;
    const maxValidTo = addMonths(form.validFrom, 3);
    if (maxValidTo !== form.validTo) {
      setForm(f => ({ ...f, validTo: maxValidTo }));
    }
  }, [form.validFrom, form.validTo]);

  const handleStartEdit = (p: GuardGroupRotationPatternDto) => {
    setEditingId(p.groupPatternId);
    setForm({
      patternId: String(p.patternId),
      startCycleDate: p.startCycleDate,
      validFrom: p.validFrom,
      validTo: p.validTo ?? '',
      notes: p.notes ?? '',
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(BLANK_FORM);
    setIsFormDirty(false);
  };

  const handleAssign = () => {
    if (!group || !form.patternId || !form.startCycleDate || !form.validFrom || cycleRangeError) return;
    const notes = form.notes.trim().replace(/\s+/g, ' ');
    const dto = {
      patternId: Number(form.patternId),
      startCycleDate: form.startCycleDate,
      validFrom: form.validFrom,
      validTo: form.validTo || undefined,
      notes: notes || undefined,
    };
    if (editingId !== null) {
      update.mutate({ groupId: group.groupId, groupPatternId: editingId, dto });
    } else {
      assign.mutate({ groupId: group.groupId, dto });
    }
  };

  const handleRemove = (groupPatternId: number) => {
    if (!group) return;
    remove.mutate({ groupId: group.groupId, groupPatternId });
  };

  const isSaving = assign.isPending || update.isPending || remove.isPending;

  return (
    <>
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RotateCw className="h-4 w-4" />
            Patrón de rotación
          </DialogTitle>
        </DialogHeader>

        {group && (
          <div className="text-sm space-y-0.5 pb-1">
            <p className="font-semibold">{group.groupName}</p>
            {group.groupCode && <p className="text-xs text-muted-foreground font-mono">{group.groupCode}</p>}
          </div>
        )}

        <Separator />

        {/* Patrón activo actual */}
        <div>
          <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">Patrón activo</p>
          {loadingCurrent ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
            </div>
          ) : activePattern ? (
            <div className="rounded-md border px-3 py-2.5 bg-muted/30 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold flex items-center gap-1.5">
                    {activePattern.patternName}
                    {!activePattern.patternIsActive && (
                      <Badge variant="destructive" className="text-xs">Patrón inactivo</Badge>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Vigente desde {activePattern.validFrom}
                    {activePattern.validTo ? ` hasta ${activePattern.validTo}` : ' (sin fecha fin)'}
                    {' '}· Inicio ciclo: {activePattern.startCycleDate}
                  </p>
                  {activePattern.notes && (
                    <p className="text-xs text-muted-foreground italic">{activePattern.notes}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="default" className="text-xs">Activo</Badge>
                  <RowAction action="edit" disabled={isSaving} onClick={() => handleStartEdit(activePattern)} />
                  <Button
                    variant="ghost" size="sm" className="text-destructive text-xs h-7 px-2"
                    disabled={isSaving}
                    onClick={() => handleRemove(activePattern.groupPatternId)}
                  >
                    Quitar
                  </Button>
                </div>
              </div>
              {activePattern.patternCode && (
                <p className="text-xs font-mono text-muted-foreground">{activePattern.patternCode}</p>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground italic">Sin patrón asignado</p>
          )}
        </div>

        <Separator />

        {/* Formulario nuevo patrón / edición del patrón activo */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-muted-foreground">
              {editingId !== null ? 'Editar patrón asignado' : 'Asignar nuevo patrón'}
            </p>
            {editingId !== null && (
              <Button variant="ghost" size="sm" className="text-xs h-6 px-2" onClick={handleCancelEdit} disabled={isSaving}>
                Cancelar edición
              </Button>
            )}
          </div>

          {/* Selector de patrón con preview */}
          <div>
            <Label className="text-xs">Patrón *</Label>
            <select
              className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
              value={form.patternId}
              onChange={e => { setForm(f => ({ ...f, patternId: e.target.value })); setIsFormDirty(true); }}
            >
              <option value="">Seleccionar patrón…</option>
              {patterns.map(p => (
                <option key={p.patternId} value={p.patternId}>
                  {p.name} — {p.cycleDays} días
                </option>
              ))}
            </select>

            {/* Preview del patrón seleccionado */}
            {selectedPattern && (
              <div className="mt-2 rounded-md border px-3 py-2 bg-muted/20">
                {selectedPattern.description && (
                  <p className="text-xs text-muted-foreground mb-1">{selectedPattern.description}</p>
                )}
                <PatternDayChips pattern={selectedPattern} />
                <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-0.5"><span className="w-3 h-3 rounded bg-muted inline-block" /> Libre</span>
                  <span className="flex items-center gap-0.5"><span className="w-3 h-3 rounded bg-warning/10 inline-block" /> Mañana</span>
                  <span className="flex items-center gap-0.5"><span className="w-3 h-3 rounded bg-warning/10 inline-block" /> Tarde</span>
                  <span className="flex items-center gap-0.5"><span className="w-3 h-3 rounded bg-primary/10 inline-block" /> Noche</span>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Inicio de ciclo *</Label>
              <Input
                type="date" className="h-8 text-sm mt-1"
                max={requiresSundayAnchor ? undefined : form.validFrom || undefined}
                value={form.startCycleDate}
                disabled={requiresSundayAnchor}
                onChange={e => { setForm(f => ({ ...f, startCycleDate: e.target.value })); setIsFormDirty(true); }}
              />
              <p className="text-xs text-muted-foreground mt-0.5">
                {requiresSundayAnchor
                  ? 'Calculado automáticamente en domingo, para respetar los días configurados en el patrón (Día 1 = Domingo)'
                  : 'Fecha desde la cual contar el ciclo'}
              </p>
              {cycleRangeError && <p role="alert" className="text-xs text-destructive mt-0.5">{cycleRangeError}</p>}
            </div>
            <div>
              <Label className="text-xs">Válido desde *</Label>
              <Input
                type="date" className="h-8 text-sm mt-1"
                value={form.validFrom}
                onChange={e => { setForm(f => ({ ...f, validFrom: e.target.value })); setIsFormDirty(true); }}
              />
              <p className="text-xs text-muted-foreground mt-0.5">Inicio de vigencia del patrón</p>
            </div>
          </div>

          <div>
            <Label className="text-xs">Válido hasta</Label>
            <Input
              type="date" className="h-8 text-sm mt-1" disabled
              value={form.validTo}
            />
            <p className="text-xs text-muted-foreground mt-0.5">
              Calculado automáticamente: 3 meses después de "Válido desde"
            </p>
          </div>

          <div>
            <Label className="text-xs">Notas <span className="text-muted-foreground font-normal">(opcional)</span></Label>
            <Input
              className="h-8 text-sm mt-1"
              value={form.notes}
              onChange={e => { setForm(f => ({ ...f, notes: e.target.value })); setIsFormDirty(true); }}
              placeholder="Observaciones opcionales"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={isSaving}>Cancelar</Button>
          <Button
            onClick={handleAssign}
            disabled={isSaving || !form.patternId || !form.startCycleDate || !form.validFrom || !!cycleRangeError}
          >
            {assign.isPending || update.isPending
              ? <><Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />{editingId !== null ? 'Guardando…' : 'Asignando…'}</>
              : <><RotateCw className="h-3.5 w-3.5 mr-2" />{editingId !== null ? 'Guardar cambios' : 'Asignar patrón'}</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <UnsavedChangesDialog open={confirmOpen} onClose={closeConfirm} onConfirmExit={confirmExit} />
    </>
  );
}
