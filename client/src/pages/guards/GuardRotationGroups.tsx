//src/pages/guards/GuardRotationGroups.tsx
import { RowAction } from "@/components/ui/row-action";
import { useToast } from '@/hooks/use-toast';
import { useDirtyCloseGuard } from '@/hooks/useDirtyCloseGuard';
import { UnsavedChangesDialog } from '@/components/ui/UnsavedChangesDialog';
import { useState, useMemo } from 'react';
import { todayEcuador, addDays, addMonths, toDateOnlyString, formatDate } from "@/lib/clock";
import { dateRangeError } from "@/lib/dateRangeValidation";

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}
import {
  Users, Plus, MapPin, Shield, ChevronRight, ChevronLeft,
  Loader2, UserMinus, X, Building2, RotateCw, ChevronDown, ChevronUp,
  Layers, Search, Copy, ListFilter,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { EmployeeCombobox } from '@/components/ui/EmployeeCombobox';
import { GroupPatternAssignmentDialog } from '@/components/guards/GroupPatternAssignmentDialog';
import { GroupLocationAssignmentDialog } from '@/components/guards/GroupLocationAssignmentDialog';
import { GuardRotationGroupsAPI } from '@/lib/api/services/guards';
import {
  useLocationSummary, useGroupsByLocation, useGuardGroupEmployees,
  useGuardGroupMutations, useGeneralGroupsWithSubgroups, useGeneralGroups,
  useGuardRotationGroups,
  useGuardRefTypes, useEmployeeLocationAssignments, useLocationRotationMutations,
  useGuardLocationsAssignable, useGuardLocationsTree, useLocationRotationPeriods, useLocationRotationAssignments,
  useGroupPatterns,
} from '@/hooks/guards/useGuards';
import type {
  LocationSummaryDto, LocationGroupDetailDto,
  GuardRotationGroupDto, GuardRotationGroupWithSubgroupsDto,
  GuardRotationGroupEmployeeDto,
  GuardServiceLocationTreeDto,
  CreateGuardRotationGroupDto, UpdateGuardRotationGroupDto,
  DuplicateGuardRotationGroupDto,
  RemoveEmployeeFromRotationGroupDto, AssignEmployeeToRotationGroupDto,
  GuardLocationRotationAssignmentDto,
} from '@/types/guards';

// ─── helpers ──────────────────────────────────────────────────────────────────

const today = todayEcuador();
// Tope de QA: 'Válido desde' al agregar guardias no puede pasar de 3 meses desde hoy.
const maxMembershipStart = addMonths(today, 3);

const SEQ_COLORS: Record<string, string> = {
  L: 'bg-muted text-muted-foreground',
  M: 'bg-warning/10 text-warning',
  T: 'bg-warning/10 text-warning',
  N: 'bg-primary/10 text-primary',
};

const GROUP_LEVEL_LABEL: Record<string, string> = {
  GENERAL: 'General',
  SUBGROUP: 'Subgrupo',
  ROTATION: 'Rotación',
};

function levelLabel(name?: string | null): string {
  if (!name) return '';
  return GROUP_LEVEL_LABEL[name] ?? name;
}

function PatternChips({ sequence }: { sequence: string | null }) {
  if (!sequence) return <span className="text-xs text-muted-foreground">—</span>;
  const labels: Record<string, string> = { L: 'Libre', M: 'Mañana', T: 'Tarde', N: 'Noche' };
  return (
    <div className="flex flex-wrap gap-0.5">
      {sequence.split('').map((c, i) => (
        <span
          key={i}
          title={labels[c] ?? c}
          className={`w-5 h-5 rounded text-xs flex items-center justify-center font-medium ${SEQ_COLORS[c] ?? 'bg-muted text-muted-foreground'}`}
        >
          {c}
        </span>
      ))}
    </div>
  );
}

function ColorDot({ color }: { color?: string | null }) {
  if (!color) return <div className="w-3 h-3 rounded-full bg-muted border shrink-0" />;
  return <div className="w-3 h-3 rounded-full shrink-0 border" style={{ backgroundColor: color }} />;
}

function getLocationKey(groupCode?: string | null) {
  if (!groupCode?.trim()) return 'SIN_UBICACION';
  const parts = groupCode.split('_');
  return parts.length >= 3 ? parts[2] : 'OTROS';
}

// Carga el patrón activo del grupo y lo muestra inline.
// variant="badge"  → chip compacto para headers de card (una línea)
// variant="cell"   → bloque con nombre + fechas para celdas de tabla
function GroupActivePattern({
  groupId,
  onAssign,
  variant = 'cell',
}: {
  groupId: number;
  onAssign: () => void;
  variant?: 'badge' | 'cell';
}) {
  const { data, isLoading } = useGroupPatterns(groupId);
  const patterns = data?.status === 'success' ? data.data : [];
  const active = patterns.find(p => p.isActive) ?? null;

  if (isLoading) return (
    <span className="text-xs text-muted-foreground flex items-center gap-1">
      <Loader2 className="h-3 w-3 animate-spin" />
    </span>
  );

  if (!active) return (
    <button
      onClick={onAssign}
      className="text-xs text-muted-foreground italic hover:text-primary transition-colors underline-offset-2 hover:underline"
    >
      Sin patrón
    </button>
  );

  if (variant === 'badge') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium bg-primary/10 text-primary cursor-pointer hover:bg-primary/20 transition-colors"
        title={`Desde ${active.validFrom} · Inicio ciclo: ${active.startCycleDate}`}
        onClick={onAssign}
      >
        {active.patternCode ?? active.patternName}
      </span>
    );
  }

  return (
    <div className="space-y-0.5">
      <p className="text-xs font-medium text-foreground leading-tight">{active.patternName}</p>
      <p className="text-xs text-muted-foreground">
        Desde {active.validFrom} · Ciclo: {active.startCycleDate}
      </p>
    </div>
  );
}

function toLocationDetail(g: {
  groupId: number;
  groupCode: string | null;
  name: string;
  description: string | null;
  isActive: boolean;
  employeeCount: number;
  isSpecial: boolean;
}): LocationGroupDetailDto {
  return {
    groupId: g.groupId, groupCode: g.groupCode, groupName: g.name,
    description: g.description, isActive: g.isActive,
    patternId: null, patternCode: null, patternName: null,
    patternSequence: null, patternReadable: null,
    assignedEmployees: g.employeeCount, isSpecial: g.isSpecial,
  };
}

// ─── EmployeeLocationSection ──────────────────────────────────────────────────
// Muestra la asignación actual y un select para cambiarla; sin botón de guardar propio.
// El guardado se maneja en el padre (GroupEmployeesPanel) con un botón único.

function EmployeeLocationSection({
  employeeId,
  locations,
  activePeriod,
  pendingLocationId,
  pendingDelete,
  onPendingChange,
  onMarkDelete,
  onCancelPending,
}: {
  employeeId: number;
  locations: { locationId: number; locationCode: string | null; locationName: string; level: number; parentLabel: string }[];
  activePeriod: { locationRotationPeriodId: number; name: string } | null;
  pendingLocationId: number | '';
  pendingDelete: boolean;
  onPendingChange: (empId: number, locId: number | '', existingAssignmentId: number | null) => void;
  onMarkDelete: (empId: number, existingAssignmentId: number) => void;
  onCancelPending: (empId: number) => void;
}) {
  const { data, isLoading } = useEmployeeLocationAssignments(employeeId);
  const assignments: GuardLocationRotationAssignmentDto[] =
    data?.status === 'success' ? data.data : [];
  const currentAssignment = assignments.length > 0 ? assignments[0] : null;

  // Agrupa las sub-ubicaciones por su ubicación padre (un grupo puede cubrir varios
  // campus a la vez) para que el filtro/selección sea clara cuando hay varias — cada
  // grupo muestra el nivel real de sus ubicaciones (HR.tbl_GuardServiceLocations.Level).
  const locationGroups = new Map<string, typeof locations>();
  for (const l of locations) {
    const arr = locationGroups.get(l.parentLabel) ?? [];
    arr.push(l);
    locationGroups.set(l.parentLabel, arr);
  }

  if (isLoading) return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-1">
      <Loader2 className="h-3 w-3 animate-spin" /> Cargando…
    </div>
  );

  // Estado: pendiente de eliminación
  if (pendingDelete && currentAssignment) {
    return (
      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
        <span className="inline-flex items-center gap-1 text-xs bg-destructive/10 text-destructive border border-destructive/30 rounded-full px-2 py-0.5 font-medium line-through">
          <MapPin className="h-2.5 w-2.5" />
          {currentAssignment.locationCode ? `[${currentAssignment.locationCode}] ` : ''}
          {currentAssignment.locationName}
        </span>
        <span className="text-xs text-destructive font-medium">se quitará</span>
        <button
          className="text-xs text-muted-foreground hover:text-foreground underline"
          onClick={() => onCancelPending(employeeId)}
        >
          deshacer
        </button>
      </div>
    );
  }

  const isPending = pendingLocationId !== '';
  const displayValue = isPending ? pendingLocationId : (currentAssignment?.locationId ?? '');

  return (
    // Antes la etiqueta y el select vivian en una sola fila "flex flex-wrap" — el select
    // (flex-1) no respetaba el ancho angosto del dialogo (sm:max-w-md) y se desbordaba
    // fuera del cuadro en vez de bajar a una linea nueva (hallazgo real 2026-10-02, con
    // datos reales de ubicacion ya asignada). Apilado en columna es mas robusto aqui.
    <div className="mt-1.5 flex flex-col gap-1 w-full min-w-0">
      {/* Badge de asignación actual con botón X para quitar */}
      {currentAssignment && !isPending && (
        <span className="inline-flex items-center gap-1 text-xs bg-primary/10 text-primary border border-primary/30 rounded-full px-2 py-0.5 font-medium max-w-full">
          <MapPin className="h-2.5 w-2.5 shrink-0" />
          <span className="truncate">
            {currentAssignment.locationCode ? `[${currentAssignment.locationCode}] ` : ''}
            {currentAssignment.locationName}
            {currentAssignment.periodName && (
              <span className="text-primary ml-0.5">· {currentAssignment.periodName}</span>
            )}
          </span>
          <button
            className="ml-0.5 shrink-0 text-primary hover:text-destructive transition-colors"
            title="Quitar asignación de ubicación"
            onClick={() => onMarkDelete(employeeId, currentAssignment.locationRotationAssignmentId)}
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </span>
      )}
      {/* Select para cambiar o asignar */}
      <div className="flex items-center gap-1.5 w-full min-w-0">
        <select
          className={`h-7 border rounded-md px-2 text-xs bg-background flex-1 min-w-0 ${isPending ? 'border-primary ring-1 ring-primary/30' : ''}`}
          value={displayValue}
          onChange={e => onPendingChange(
            employeeId,
            e.target.value !== '' ? Number(e.target.value) : '',
            currentAssignment?.locationRotationAssignmentId ?? null,
          )}
          disabled={!activePeriod}
          title={!activePeriod ? 'Sin periodo activo' : undefined}
        >
          <option value="">
            {currentAssignment ? '— Cambiar ubicación —' : 'Seleccionar sub-ubicación…'}
          </option>
          {Array.from(locationGroups.entries()).map(([parentLabel, items]) => (
            <optgroup key={parentLabel} label={parentLabel}>
              {items.map(l => (
                <option key={l.locationId} value={l.locationId}>
                  {l.locationCode ? `[${l.locationCode}] ` : ''}{l.locationName} · Nivel {l.level}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {isPending && (
          <button
            className="shrink-0 text-xs text-muted-foreground hover:text-foreground"
            title="Cancelar cambio"
            onClick={() => onCancelPending(employeeId)}
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}

// ─── GroupEmployeesPanel ──────────────────────────────────────────────────────

type PendingEmployee = { employeeId: number; fullName: string; idCard: string };

type PendingLocation = { locationId: number; existingAssignmentId: number | null };

function GroupEmployeesPanel({ group }: { group: LocationGroupDetailDto }) {
  const { data, isLoading } = useGuardGroupEmployees(group.groupId);
  const { assignBatch, removeEmployee } = useGuardGroupMutations();
  const { data: periodsData } = useLocationRotationPeriods();
  const { data: locData } = useGuardLocationsAssignable();
  const { data: treeData } = useGuardLocationsTree();
  const { createAssignment, updateAssignment, deleteAssignment } = useLocationRotationMutations();
  const { data: periodAssignmentsData } = useLocationRotationAssignments(
    (periodsData?.status === 'success' ? (periodsData.data.find(p => p.isActive) ?? periodsData.data[0] ?? null) : null)?.locationRotationPeriodId ?? null
  );

  const periods = periodsData?.status === 'success' ? periodsData.data : [];
  const allLocations = locData?.status === 'success' ? locData.data : [];
  const periodAssignments = periodAssignmentsData?.status === 'success' ? periodAssignmentsData.data : [];
  const activePeriod = periods.find(p => p.isActive) ?? periods[0] ?? null;

  // Sub-ubicaciones disponibles para este grupo (hijas de TODAS las ubicaciones asignadas al
  // grupo — un grupo puede cubrir varios campus a la vez, ej. AMARILLO cubre los 4; antes se
  // tomaba solo la primera con .find() y se ocultaban las sub-ubicaciones de las demás).
  const groupParentLocationIds = periodAssignments
    .filter(a => a.groupId === group.groupId && a.isActive)
    .map(a => a.locationId);
  const availableLocations = groupParentLocationIds.length > 0
    ? allLocations.filter(l => l.parentLocationId != null && groupParentLocationIds.includes(l.parentLocationId))
    : allLocations;

  // Nombre de cada ubicación por Id (raíz incluida) desde el árbol completo — sirve para
  // resolver el nombre del padre de cada sub-ubicación y así agruparlas/identificarlas
  // mejor cuando el grupo cubre varios campus a la vez.
  const locationNameById = useMemo(() => {
    const map = new Map<number, string>();
    const walk = (nodes: GuardServiceLocationTreeDto[]) => {
      for (const n of nodes) {
        map.set(n.locationId, n.locationName);
        if (n.children.length > 0) walk(n.children);
      }
    };
    if (treeData?.status === 'success') walk(treeData.data);
    return map;
  }, [treeData]);

  const availableLocationsWithLevel = availableLocations.map(l => ({
    locationId: l.locationId,
    locationCode: l.locationCode,
    locationName: l.locationName,
    level: l.level,
    parentLabel: l.parentLocationId != null
      ? (locationNameById.get(l.parentLocationId) ?? 'Otras ubicaciones')
      : 'Otras ubicaciones',
  }));

  // Estado de cambios de ubicación pendientes (empleadoId → { locationId, existingAssignmentId })
  const [pendingLocations, setPendingLocations] = useState<Map<number, PendingLocation>>(new Map());
  // Estado de eliminaciones pendientes (empleadoId → locationRotationAssignmentId a eliminar)
  const [pendingDeletes, setPendingDeletes] = useState<Map<number, number>>(new Map());
  const [isSavingLocations, setIsSavingLocations] = useState(false);

  const employees: GuardRotationGroupEmployeeDto[] =
    data?.status === 'success' ? (data.data ?? []) : [];
  const active = employees.filter(e => e.isActive);

  const [pending, setPending] = useState<PendingEmployee[]>([]);
  const [batchDate, setBatchDate] = useState(today);
  const [comboKey, setComboKey] = useState(0);
  const [removeTarget, setRemoveTarget] = useState<GuardRotationGroupEmployeeDto | null>(null);
  const [removeDate, setRemoveDate] = useState(today);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const { toast } = useToast();

  const activeIds = new Set(active.map(e => e.employeeId));
  const pendingIds = new Set(pending.map(p => p.employeeId));
  const employeeTerm = employeeSearch.trim().toLowerCase();
  const filteredActive = employeeTerm
    ? active.filter(e =>
        e.employeeFullName.toLowerCase().includes(employeeTerm)
        || (e.employeeIdCard ?? '').toLowerCase().includes(employeeTerm)
        || e.employeeId.toString().includes(employeeTerm)
      )
    : active;

  const handleAdd = (emp: any) => {
    const employeeId: number | undefined = emp?.employeeID ?? emp?.employeeId;
    if (!emp || employeeId == null) return;
    if (activeIds.has(employeeId) || pendingIds.has(employeeId)) {
      toast({
        title: 'Guardia ya agregado',
        description: activeIds.has(employeeId)
          ? 'Este guardia ya pertenece al grupo.'
          : 'Este guardia ya está en la lista por asignar.',
        variant: 'destructive',
      });
      setComboKey(k => k + 1);
      return;
    }
    setPending(prev => [...prev, {
      employeeId,
      fullName: emp.fullName ?? emp.employeeFullName ?? '',
      idCard: emp.idCard ?? '',
    }]);
    setComboKey(k => k + 1);
  };

  const handleAssign = () => {
    if (!pending.length) return;
    const assignments: AssignEmployeeToRotationGroupDto[] = pending.map(p => ({
      employeeId: p.employeeId, validFrom: batchDate,
    }));
    assignBatch.mutate({ groupId: group.groupId, assignments }, { onSuccess: () => setPending([]) });
  };

  const removeFrom = toDateOnlyString(removeTarget?.validFrom);
  // Asignación que aún no empieza: se anula (el backend graba fin = un día antes del inicio).
  const removeNotStarted = !!removeFrom && removeFrom > today;
  const removeRangeError = removeNotStarted
    ? null
    : dateRangeError(removeFrom, removeDate, { fromLabel: 'Válido desde', toLabel: 'Válido hasta' });

  const handleRemove = () => {
    if (!removeTarget || removeRangeError) return;
    const dto: RemoveEmployeeFromRotationGroupDto = {
      groupEmployeeId: removeTarget.groupEmployeeId,
      validTo: removeNotStarted ? addDays(removeFrom, -1) : removeDate,
    };
    removeEmployee.mutate({ groupId: group.groupId, dto }, { onSuccess: () => setRemoveTarget(null) });
  };

  const handlePendingLocationChange = (empId: number, locId: number | '', existingAssignmentId: number | null) => {
    setPendingLocations(prev => {
      const next = new Map(prev);
      if (locId === '') next.delete(empId);
      else next.set(empId, { locationId: locId, existingAssignmentId });
      return next;
    });
  };

  const handleMarkDelete = (empId: number, existingAssignmentId: number) => {
    // Quitar de cambios pendientes si existía, y marcar para eliminar
    setPendingLocations(prev => { const n = new Map(prev); n.delete(empId); return n; });
    setPendingDeletes(prev => new Map(prev).set(empId, existingAssignmentId));
  };

  const handleCancelPending = (empId: number) => {
    setPendingLocations(prev => { const n = new Map(prev); n.delete(empId); return n; });
    setPendingDeletes(prev => { const n = new Map(prev); n.delete(empId); return n; });
  };

  const handleSaveAllLocations = () => {
    const totalOps = pendingLocations.size + pendingDeletes.size;
    if (!activePeriod || totalOps === 0) return;
    setIsSavingLocations(true);
    let remaining = totalOps;
    const onSettled = () => {
      remaining--;
      if (remaining === 0) {
        setIsSavingLocations(false);
        setPendingLocations(new Map());
        setPendingDeletes(new Map());
      }
    };
    for (const [empId, { locationId, existingAssignmentId }] of Array.from(pendingLocations.entries())) {
      if (existingAssignmentId != null) {
        updateAssignment.mutate({
          id: existingAssignmentId,
          dto: { locationId, isFixedLocation: false, isFixedSchedule: false, isActive: true },
          employeeId: empId,
        }, { onSettled });
      } else {
        createAssignment.mutate({
          locationRotationPeriodId: activePeriod.locationRotationPeriodId,
          employeeId: empId,
          locationId,
          isFixedLocation: false,
          isFixedSchedule: false,
        }, { onSettled });
      }
    }
    for (const [empId, assignmentId] of Array.from(pendingDeletes.entries())) {
      deleteAssignment.mutate({ id: assignmentId, employeeId: empId }, { onSettled });
    }
  };

  return (
    // min-w-0: este div es hijo directo del grid de DialogContent (ver ui/dialog.tsx,
    // "grid w-full max-w-md ..."). Los items de un grid tienen min-width:auto por defecto
    // — el contenedor no se encogia por debajo del ancho minimo de su contenido, forzando
    // el dialogo entero a desbordarse horizontalmente (~69px) aunque ningun elemento interno
    // mostrara overflow propio (hallazgo real 2026-10-02, confirmado forzando min-width:0
    // en vivo: el desborde desaparecio por completo). Sin esto, cualquier fix de ancho mas
    // adentro (badge, select, etc.) es inutil porque el grid nunca deja que se encojan.
    <div className="space-y-4 min-w-0">
      <div>
        <p className="text-sm font-semibold">{group.groupName}</p>
        {group.groupCode && <p className="text-xs text-muted-foreground font-mono">{group.groupCode}</p>}
        {group.patternReadable && <p className="text-xs text-muted-foreground mt-0.5">{group.patternReadable}</p>}
      </div>
      <Separator />
      <div>
        <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">
          Guardias activos ({active.length})
        </p>
        <div className="mb-2 space-y-1.5">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="h-9 pl-8 text-sm"
              value={employeeSearch}
              onChange={e => setEmployeeSearch(e.target.value)}
              placeholder="Buscar guardia asignado..."
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Mostrando {filteredActive.length} de {active.length}
          </p>
        </div>
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </div>
        ) : active.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin guardias asignados.</p>
        ) : filteredActive.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin guardias para el filtro actual.</p>
        ) : (
          <>
            {/* Alto relativo al viewport en vez de un pixel fijo (antes max-h-[380px]) — en
                pantallas/ventanas mas chicas el ultimo guardia quedaba cortado a la mitad
                contra el borde en vez de verse completo con scroll (hallazgo real 2026-10-02).
                Reservamos espacio para el resto del dialogo (header, buscador, boton guardar,
                seccion "agregar guardias") restando del 90vh que ya limita el DialogContent. */}
            <div className="scrollbar-subtle max-h-[40dvh] overflow-y-auto space-y-2 pr-1">
              {filteredActive.map(e => (
                <div key={e.groupEmployeeId} className="rounded-md border px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{e.employeeFullName}</p>
                      <p className="text-xs text-muted-foreground">{e.employeeIdCard}</p>
                    </div>
                    <Button
                      variant="ghost" size="icon"
                      className="h-6 w-6 shrink-0 text-destructive hover:text-destructive"
                      onClick={() => { setRemoveTarget(e); setRemoveDate(today); }} aria-label="Quitar">
                      <UserMinus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <EmployeeLocationSection
                    employeeId={e.employeeId}
                    locations={availableLocationsWithLevel}
                    activePeriod={activePeriod}
                    pendingLocationId={pendingLocations.get(e.employeeId)?.locationId ?? ''}
                    pendingDelete={pendingDeletes.has(e.employeeId)}
                    onPendingChange={handlePendingLocationChange}
                    onMarkDelete={handleMarkDelete}
                    onCancelPending={handleCancelPending}
                  />
                </div>
              ))}
            </div>
            {(pendingLocations.size > 0 || pendingDeletes.size > 0) && (
              <Button
                size="sm" className="w-full mt-2"
                disabled={isSavingLocations || !activePeriod}
                onClick={handleSaveAllLocations}
              >
                {isSavingLocations
                  ? <><Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />Guardando…</>
                  : `Guardar ${pendingLocations.size + pendingDeletes.size} cambio(s) de ubicación`}
              </Button>
            )}
          </>
        )}
      </div>
      <Separator />
      <div>
        <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">Agregar guardias</p>
        <EmployeeCombobox
          key={comboKey}
          value={null}
          onSelect={() => { }}
          onSelectEmployee={handleAdd}
          placeholder="Buscar guardia…"
          searchFn={(term) => GuardRotationGroupsAPI.getEligibleEmployees(term)}
          searchKey="guard-eligible-employees-search"
        />
        {pending.length > 0 && (
          <>
            <div className="max-h-36 overflow-y-auto mt-2 space-y-1 pr-1">
              {pending.map(p => (
                <div key={p.employeeId} className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-1.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{p.fullName}</p>
                    <p className="text-xs text-muted-foreground">{p.idCard}</p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" aria-label="Quitar empleado de la lista"
                    onClick={() => setPending(prev => prev.filter(x => x.employeeId !== p.employeeId))}>
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-2">
              <div>
                <Label className="text-xs">Válido desde *</Label>
                <Input type="date" className="h-8 text-sm mt-1" value={batchDate} min={today} max={maxMembershipStart}
                  onChange={e => setBatchDate(e.target.value)} />
              </div>
              <Button size="sm" className="w-full" disabled={assignBatch.isPending || !batchDate || batchDate > maxMembershipStart} onClick={handleAssign}>
                {assignBatch.isPending
                  ? <><Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />Asignando…</>
                  : `Asignar ${pending.length} guardia(s)`}
              </Button>
            </div>
          </>
        )}
      </div>
      <Dialog open={!!removeTarget} onOpenChange={() => setRemoveTarget(null)}>
        <DialogContent className="sm:max-w-sm max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
          <DialogHeader><DialogTitle>Cerrar vigencia</DialogTitle></DialogHeader>
          <p className="text-sm">Cerrar la asignación de <strong>{removeTarget?.employeeFullName}</strong>:</p>
          {removeNotStarted ? (
            <p className="alert-info text-xs">
              La asignación empieza el {formatDate(removeFrom)} y aún no inicia: se anulará sin días de vigencia.
            </p>
          ) : (
            <div>
              <Label className="text-xs">Válido hasta *</Label>
              <Input type="date" className="h-8 text-sm mt-1" min={removeFrom || undefined} value={removeDate} onChange={e => setRemoveDate(e.target.value)} />
              {removeRangeError && <p role="alert" className="text-xs text-destructive mt-1">{removeRangeError}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveTarget(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={removeEmployee.isPending || (!removeNotStarted && !removeDate) || !!removeRangeError} onClick={handleRemove}>
              {removeEmployee.isPending ? 'Cerrando…' : removeNotStarted ? 'Anular asignación' : 'Cerrar vigencia'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── GroupFormDialog ──────────────────────────────────────────────────────────

type GroupForm = {
  name: string;
  groupCode: string;
  description: string;
  colorCode: string;
  parentGroupId: number | '';
  /** Solo para mostrar el padre actual si ya no figura entre las opciones (p. ej. quedó inactivo). */
  parentGroupName?: string | null;
  groupLevelTypeId: number | '';
  isActive: boolean;
  isSpecial: boolean;
};

type FormMode = { kind: 'create'; defaultParentId?: number } | { kind: 'edit'; groupId: number; current: GroupForm };

function GroupFormDialog({
  mode, onClose,
  generalGroups,
}: {
  mode: FormMode | null;
  onClose: () => void;
  generalGroups: GuardRotationGroupDto[];
}) {
  const { data: levelTypesData } = useGuardRefTypes('GUARD_GROUP_LEVEL_TYPE');
  const levelTypes = levelTypesData ?? [];
  const { create, update } = useGuardGroupMutations(() => onClose());
  const [colorConflictMessage, setColorConflictMessage] = useState<string | null>(null);

  const [form, setForm] = useState<GroupForm>(() => {
    if (!mode) return { name: '', groupCode: '', description: '', colorCode: '', parentGroupId: '', groupLevelTypeId: '', isActive: true, isSpecial: false };
    if (mode.kind === 'create') return { name: '', groupCode: '', description: '', colorCode: '', parentGroupId: mode.defaultParentId ?? '', groupLevelTypeId: '', isActive: true, isSpecial: false };
    return mode.current;
  });

  const guard = useDirtyCloseGuard(!!mode, onClose);
  const f = <K extends keyof GroupForm>(k: K, v: GroupForm[K]) => { guard.touch(); setColorConflictMessage(null); setForm(p => ({ ...p, [k]: v })); };

  // El backend avisa (sin bloquear del todo) si el color ya lo usa otro grupo activo — se
  // detecta por el prefijo del mensaje y se ofrece confirmar en vez de forzar a elegir otro
  // color (hallazgo real 2026-09-07: colisión de color resuelta en silencio en el tablero).
  const handleSave = (confirmDuplicateColor = false) => {
    if (!form.name.trim()) return;
    const onColorConflict = (msg: string) => { if (msg.startsWith("El color '")) setColorConflictMessage(msg); };

    if (mode?.kind === 'create') {
      const dto: CreateGuardRotationGroupDto = {
        name: normalizeText(form.name),
        groupCode: normalizeText(form.groupCode) || undefined,
        description: normalizeText(form.description) || undefined,
        colorCode: form.colorCode || undefined,
        parentGroupId: form.parentGroupId !== '' ? Number(form.parentGroupId) : undefined,
        groupLevelTypeId: form.groupLevelTypeId !== '' ? Number(form.groupLevelTypeId) : undefined,
        isSpecial: form.isSpecial,
        confirmDuplicateColor,
      };
      create.mutate(dto, { onSuccess: (res) => { if (res.status === 'error') onColorConflict(res.error.message); } });
    } else if (mode?.kind === 'edit') {
      const dto: UpdateGuardRotationGroupDto = {
        name: normalizeText(form.name),
        groupCode: normalizeText(form.groupCode) || undefined,
        description: normalizeText(form.description) || undefined,
        isActive: form.isActive,
        colorCode: form.colorCode || undefined,
        parentGroupId: form.parentGroupId !== '' ? Number(form.parentGroupId) : undefined,
        groupLevelTypeId: form.groupLevelTypeId !== '' ? Number(form.groupLevelTypeId) : undefined,
        isSpecial: form.isSpecial,
        confirmDuplicateColor,
      };
      update.mutate({ id: mode.groupId, dto }, { onSuccess: (res) => { if (res.status === 'error') onColorConflict(res.error.message); } });
    }
  };

  const isSaving = create.isPending || update.isPending;

  return (
    <>
    <Dialog open={!!mode} onOpenChange={v => !v && guard.requestClose()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{mode?.kind === 'create' ? 'Nuevo grupo' : 'Editar grupo'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <div>
            <Label>Nombre *</Label>
            <Input value={form.name} onChange={e => f('name', e.target.value)} placeholder="Ej: Guardia Amarillo" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label>Código</Label>
              <Input value={form.groupCode} onChange={e => f('groupCode', e.target.value)}
                placeholder="G_EXCEL_HUACHI_LM" className="font-mono text-sm" />
            </div>
            <div>
              <Label>Color</Label>
              <div className="flex gap-2 mt-1">
                <input type="color" value={form.colorCode || '#00345e'}
                  onChange={e => f('colorCode', e.target.value)}
                  className="h-9 w-12 rounded border cursor-pointer" />
                <Input value={form.colorCode} onChange={e => f('colorCode', e.target.value)}
                  placeholder="#3b82f6" className="font-mono text-sm" />
              </div>
            </div>
          </div>
          {colorConflictMessage && (
            <div className="rounded-md border border-warning/40 bg-warning/10 p-2.5 text-xs text-warning space-y-1.5">
              <p>{colorConflictMessage}</p>
              <Button size="sm" variant="outline" className="h-7" onClick={() => handleSave(true)} disabled={isSaving}>
                Usar este color de todas formas
              </Button>
            </div>
          )}
          <div>
            <Label>Descripción</Label>
            <Input value={form.description} onChange={e => f('description', e.target.value)} placeholder="Descripción opcional" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label>Grupo padre</Label>
              <select
                className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
                value={form.parentGroupId}
                onChange={e => f('parentGroupId', e.target.value !== '' ? Number(e.target.value) : '')}
              >
                <option value="">Sin grupo padre</option>
                {form.parentGroupId !== '' && !generalGroups.some(g => g.groupId === form.parentGroupId) && (
                  <option value={form.parentGroupId}>{form.parentGroupName ?? `Grupo ${form.parentGroupId}`} (no disponible)</option>
                )}
                {generalGroups.map(g => <option key={g.groupId} value={g.groupId}>{g.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Nivel</Label>
              <select
                className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
                value={form.groupLevelTypeId}
                onChange={e => f('groupLevelTypeId', e.target.value !== '' ? Number(e.target.value) : '')}
              >
                <option value="">Sin nivel</option>
                {levelTypes.map(t => <option key={t.typeId} value={t.typeId}>{levelLabel(t.name)}</option>)}
              </select>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Switch checked={form.isSpecial} onCheckedChange={v => f('isSpecial', v)} />
            <div>
              <Label>Grupo especial</Label>
              <p className="text-xs text-muted-foreground">Permite que sus guardias tengan 2 turnos el mismo día.</p>
            </div>
          </div>
          {mode?.kind === 'edit' && (
            <div className="flex items-center gap-3">
              <Switch checked={form.isActive} onCheckedChange={v => f('isActive', v)} />
              <Label>Activo</Label>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>Cancelar</Button>
          <Button onClick={() => handleSave(false)} disabled={isSaving || !form.name.trim()}>
            {isSaving ? 'Guardando…' : mode?.kind === 'create' ? 'Crear' : 'Guardar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <UnsavedChangesDialog open={guard.confirmOpen} onClose={guard.closeConfirm} onConfirmExit={guard.confirmExit} />
    </>
  );
}

// ─── DuplicateGroupDialog ─────────────────────────────────────────────────────

function DuplicateGroupDialog({
  baseGroup, onClose,
}: {
  baseGroup: GuardRotationGroupDto | GuardRotationGroupWithSubgroupsDto | null;
  onClose: () => void;
}) {
  const { duplicate } = useGuardGroupMutations(() => onClose());

  const [newName, setNewName] = useState('');
  const [newGroupCode, setNewGroupCode] = useState('');

  const handleClose = () => {
    setNewName('');
    setNewGroupCode('');
    onClose();
  };

  const handleSave = () => {
    if (!baseGroup || !newName.trim()) return;
    const dto: DuplicateGuardRotationGroupDto = {
      newName: newName.trim(),
      newGroupCode: newGroupCode || undefined,
    };
    duplicate.mutate({ groupId: baseGroup.groupId, dto });
  };

  const guard2 = useDirtyCloseGuard(!!baseGroup, handleClose);
  return (
    <>
    <Dialog open={!!baseGroup} onOpenChange={v => !v && guard2.requestClose()}>
      <DialogContent {...guard2.dirtyProps} className="sm:max-w-md max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="h-4 w-4" />
            Duplicar grupo
          </DialogTitle>
        </DialogHeader>
        {baseGroup && (
          <p className="text-sm text-muted-foreground">
            Se creará un grupo nuevo copiando configuración (color, nivel, grupo especial) y los guardias
            actualmente asignados a <strong>{baseGroup.name}</strong>. El patrón de rotación no se copia —
            deberás asignar uno al grupo nuevo.
          </p>
        )}
        <div className="space-y-3 py-1">
          <div>
            <Label>Nuevo nombre *</Label>
            <Input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Ej: Guardia Amarillo (copia)" />
          </div>
          <div>
            <Label>Nuevo código</Label>
            <Input value={newGroupCode} onChange={e => setNewGroupCode(e.target.value)}
              placeholder="G_EXCEL_HUACHI_LM_2" className="font-mono text-sm" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={duplicate.isPending}>Cancelar</Button>
          <Button onClick={handleSave} disabled={duplicate.isPending || !newName.trim()}>
            {duplicate.isPending ? 'Duplicando…' : 'Duplicar grupo'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <UnsavedChangesDialog open={guard2.confirmOpen} onClose={guard2.closeConfirm} onConfirmExit={guard2.confirmExit} />
    </>
  );
}

// ─── HierarchyView ────────────────────────────────────────────────────────────

function HierarchyView({
  onOpenForm,
}: {
  onOpenForm: (mode: FormMode) => void;
}) {
  const { data, isLoading } = useGeneralGroupsWithSubgroups();
  const groups: GuardRotationGroupWithSubgroupsDto[] =
    data?.status === 'success' ? (data.data ?? []) : [];

  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [empPanel, setEmpPanel] = useState<LocationGroupDetailDto | null>(null);
  const [patternPanel, setPatternPanel] = useState<LocationGroupDetailDto | null>(null);
  const [locationPanel, setLocationPanel] = useState<LocationGroupDetailDto | null>(null);
  const [duplicateTarget, setDuplicateTarget] = useState<GuardRotationGroupDto | GuardRotationGroupWithSubgroupsDto | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');

  const matchesStatus = (isActive: boolean) =>
    statusFilter === 'all' || (statusFilter === 'active') === isActive;
  const term = search.trim().toLowerCase();
  const matchesSearch = (name: string, code?: string | null) =>
    !term || name.toLowerCase().includes(term) || (code ?? '').toLowerCase().includes(term);

  const filteredGroups = groups
    .map(g => {
      const selfMatches = matchesStatus(g.isActive) && matchesSearch(g.name, g.groupCode);
      const matchingSubs = g.subgroups.filter(s => matchesStatus(s.isActive) && matchesSearch(s.name, s.groupCode));
      if (!selfMatches && matchingSubs.length === 0) return null;
      const visibleSubs = selfMatches ? g.subgroups.filter(s => matchesStatus(s.isActive)) : matchingSubs;
      return { ...g, subgroups: visibleSubs };
    })
    .filter((g): g is GuardRotationGroupWithSubgroupsDto => g !== null);

  const toggle = (id: number) =>
    setExpanded(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const toEditMode = (g: GuardRotationGroupDto): FormMode => ({
    kind: 'edit',
    groupId: g.groupId,
    current: {
      name: g.name, groupCode: g.groupCode ?? '', description: g.description ?? '',
      colorCode: g.colorCode ?? '', parentGroupId: g.parentGroupId ?? '', parentGroupName: g.parentGroupName,
      groupLevelTypeId: g.groupLevelTypeId ?? '', isActive: g.isActive, isSpecial: g.isSpecial,
    },
  });

  const toEditModeGeneral = (g: GuardRotationGroupWithSubgroupsDto): FormMode => ({
    kind: 'edit',
    groupId: g.groupId,
    current: {
      name: g.name, groupCode: g.groupCode ?? '', description: g.description ?? '',
      colorCode: g.colorCode ?? '', parentGroupId: '',
      groupLevelTypeId: g.groupLevelTypeId ?? '', isActive: g.isActive, isSpecial: g.isSpecial,
    },
  });

  if (isLoading) return (
    <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" /> Cargando jerarquía…
    </div>
  );

  if (groups.length === 0) return (
    <p className="text-sm text-muted-foreground text-center py-16">No hay grupos generales registrados.</p>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Buscar por nombre o código…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={v => setStatusFilter(v as typeof statusFilter)}>
          <SelectTrigger className="w-full sm:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="active">Activos</SelectItem>
            <SelectItem value="inactive">Inactivos</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {filteredGroups.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-8">Sin resultados para el filtro actual.</p>
      )}

      {filteredGroups.map(g => {
        const isOpen = expanded.has(g.groupId);
        return (
          <Card key={g.groupId} className={g.isActive ? '' : 'opacity-60'}>
            <CardHeader className="py-3 px-4">
              <div className="flex items-center gap-3 flex-wrap">
                <button onClick={() => toggle(g.groupId)} className="text-muted-foreground hover:text-foreground transition-colors">
                  {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                <ColorDot color={g.colorCode} />
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="font-semibold truncate">{g.name}</span>
                  {g.groupCode && <span className="text-xs font-mono text-muted-foreground">{g.groupCode}</span>}
                  {g.groupLevelTypeName && <Badge variant="outline" className="text-xs">{levelLabel(g.groupLevelTypeName)}</Badge>}
                  {!g.isActive && <Badge variant="secondary" className="text-xs">Inactivo</Badge>}
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <button
                    onClick={() => setEmpPanel(toLocationDetail(g))}
                    className="hover:text-primary transition-colors flex items-center gap-0.5 focus:outline-none"
                    title="Ver listado de guardias"
                  >
                    <Users className="h-3 w-3 inline mr-0.5" />
                    <span>{g.employeeCount}</span>
                  </button>
                  <span><Layers className="h-3 w-3 inline mr-0.5" />{g.subgroupCount} subgrupos</span>
                  <div className="hidden sm:block">
                    <GroupActivePattern
                      groupId={g.groupId}
                      onAssign={() => setPatternPanel(toLocationDetail(g))}
                      variant="badge"
                    />
                  </div>
                </div>
                <div className="flex gap-1 flex-wrap">
                  <Button variant="outline" size="sm" className="h-7 text-xs"
                    onClick={() => setEmpPanel(toLocationDetail(g))}>
                    <Users className="h-3 w-3 mr-1" />Guardias
                  </Button>
                  <Button variant="outline" size="sm" className="h-7 text-xs"
                    onClick={() => setPatternPanel(toLocationDetail(g))}>
                    <RotateCw className="h-3 w-3 mr-1" />Patrón
                  </Button>
                  <Button variant="outline" size="sm" className="h-7 text-xs"
                    onClick={() => setLocationPanel(toLocationDetail(g))}>
                    <MapPin className="h-3 w-3 mr-1" />Ubicación
                  </Button>
                  <RowAction action="edit" onClick={() => onOpenForm(toEditModeGeneral(g))} />
                  <RowAction action="duplicate" onClick={() => setDuplicateTarget(g)} />
                  <Button variant="outline" size="sm" className="h-7 text-xs"
                    onClick={() => onOpenForm({ kind: 'create', defaultParentId: g.groupId })}>
                    <Plus className="h-3 w-3 mr-1" />Subgrupo
                  </Button>
                </div>
              </div>
            </CardHeader>

            {isOpen && (
              <CardContent className="pt-0 px-4 pb-4">
                {g.subgroups.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">Sin subgrupos.</p>
                ) : (
                  <>
                    {/* Vista móvil: cards */}
                    <div className="md:hidden space-y-2">
                      {g.subgroups.map(sub => (
                        <div key={sub.groupId} className={`rounded-md border p-3 space-y-2 ${sub.isActive ? '' : 'opacity-60'}`}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-medium text-sm truncate">{sub.name}</p>
                              <p className="text-xs font-mono text-muted-foreground">{sub.groupCode ?? '—'}</p>
                            </div>
                            <Badge variant={sub.isActive ? 'default' : 'secondary'} className="text-xs shrink-0">
                              {sub.isActive ? 'Activo' : 'Inactivo'}
                            </Badge>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <GroupActivePattern
                              groupId={sub.groupId}
                              onAssign={() => setPatternPanel(toLocationDetail(sub))}
                            />
                            <button
                              onClick={() => setEmpPanel(toLocationDetail(sub))}
                              className="hover:underline text-primary font-semibold text-sm focus:outline-none shrink-0"
                              title="Ver listado de guardias"
                            >
                              <Users className="h-3 w-3 inline mr-1" />{sub.employeeCount}
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <Button variant="outline" size="sm" className="h-7 text-xs"
                              onClick={() => setEmpPanel(toLocationDetail(sub))}>
                              <Users className="h-3 w-3 mr-1" />Guardias
                            </Button>
                            <Button variant="outline" size="sm" className="h-7 text-xs"
                              onClick={() => setPatternPanel(toLocationDetail(sub))}>
                              <RotateCw className="h-3 w-3 mr-1" />Patrón
                            </Button>
                            <Button variant="outline" size="sm" className="h-7 text-xs"
                              onClick={() => setLocationPanel(toLocationDetail(sub))}>
                              <MapPin className="h-3 w-3 mr-1" />Ubicación
                            </Button>
                            <RowAction action="edit" onClick={() => onOpenForm(toEditMode(sub))} />
                            <RowAction action="duplicate" onClick={() => setDuplicateTarget(sub)} />
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Vista escritorio: tabla */}
                    <div className="hidden md:block rounded-md border overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Nombre</TableHead>
                            <TableHead>Código</TableHead>
                            <TableHead>Patrón activo</TableHead>
                            <TableHead className="text-center">Guardias</TableHead>
                            <TableHead className="text-center">Estado</TableHead>
                            <TableHead className="text-right">Acciones</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {g.subgroups.map(sub => (
                            <TableRow key={sub.groupId}>
                              <TableCell className="font-medium text-sm">{sub.name}</TableCell>
                              <TableCell className="font-mono text-xs">{sub.groupCode ?? '—'}</TableCell>
                              <TableCell>
                                <GroupActivePattern
                                  groupId={sub.groupId}
                                  onAssign={() => setPatternPanel(toLocationDetail(sub))}
                                />
                              </TableCell>
                              <TableCell className="text-center">
                                <button
                                  onClick={() => setEmpPanel(toLocationDetail(sub))}
                                  className="hover:underline text-primary font-semibold text-sm focus:outline-none"
                                  title="Ver listado de guardias"
                                >
                                  {sub.employeeCount}
                                </button>
                              </TableCell>
                              <TableCell className="text-center">
                                <Badge variant={sub.isActive ? 'default' : 'secondary'} className="text-xs">
                                  {sub.isActive ? 'Activo' : 'Inactivo'}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex gap-1 justify-end flex-wrap">
                                  <Button variant="outline" size="sm" className="h-7 text-xs"
                                    onClick={() => setEmpPanel(toLocationDetail(sub))}>
                                    <Users className="h-3 w-3 mr-1" />Guardias
                                  </Button>
                                  <Button variant="outline" size="sm" className="h-7 text-xs"
                                    onClick={() => setPatternPanel(toLocationDetail(sub))}>
                                    <RotateCw className="h-3 w-3 mr-1" />Patrón
                                  </Button>
                                  <Button variant="outline" size="sm" className="h-7 text-xs"
                                    onClick={() => setLocationPanel(toLocationDetail(sub))}>
                                    <MapPin className="h-3 w-3 mr-1" />Ubicación
                                  </Button>
                                  <RowAction action="edit" onClick={() => onOpenForm(toEditMode(sub))} />
                                  <RowAction action="duplicate" onClick={() => setDuplicateTarget(sub)} />
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </>
                )}
              </CardContent>
            )}
          </Card>
        );
      })}

      <GroupPatternAssignmentDialog open={!!patternPanel} group={patternPanel} onClose={() => setPatternPanel(null)} />
      <GroupLocationAssignmentDialog open={!!locationPanel} group={locationPanel} onClose={() => setLocationPanel(null)} />

      <DuplicateGroupDialog baseGroup={duplicateTarget} onClose={() => setDuplicateTarget(null)} />

      <Dialog open={!!empPanel} onOpenChange={v => { if (!v) setEmpPanel(null); }}>
        {/* max-w-md sin prefijo "sm:" a proposito: el DialogContent base ya trae
            "max-w-lg" (512px) sin prefijo, y Tailwind-merge no deduplica un override
            "sm:max-w-md" contra un base sin prefijo (son "slots" distintos) — max-w-lg
            terminaba ganando y el dialogo seguia midiendo ~512px pese al override
            (hallazgo real 2026-10-02, confirmado con scrollWidth/clientWidth en vivo). */}
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Users className="h-4 w-4" />Gestión de Guardias</DialogTitle>
          </DialogHeader>
          {empPanel && <GroupEmployeesPanel group={empPanel} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── LocationGroupsView ───────────────────────────────────────────────────────

function AllGroupsView({
  onOpenForm,
}: {
  onOpenForm: (mode: FormMode) => void;
}) {
  const { data, isLoading } = useGuardRotationGroups();
  const groups: GuardRotationGroupDto[] = data?.status === 'success' ? (data.data ?? []) : [];

  const [empPanel, setEmpPanel] = useState<LocationGroupDetailDto | null>(null);
  const [patternPanel, setPatternPanel] = useState<LocationGroupDetailDto | null>(null);
  const [locationPanel, setLocationPanel] = useState<LocationGroupDetailDto | null>(null);
  const [duplicateTarget, setDuplicateTarget] = useState<GuardRotationGroupDto | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const [parentFilter, setParentFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [specialFilter, setSpecialFilter] = useState<'all' | 'special' | 'normal'>('all');
  const [locationFilter, setLocationFilter] = useState('all');

  const parents = Array.from(new Map(groups
    .filter(g => g.parentGroupId === null)
    .map(g => [g.groupId, g])).values()).sort((a, b) => a.name.localeCompare(b.name));
  const levels = Array.from(new Set(groups.map(g => g.groupLevelTypeName).filter(Boolean) as string[])).sort();
  const locations = Array.from(new Set(groups.map(g => getLocationKey(g.groupCode)))).sort();

  const term = search.trim().toLowerCase();
  const filtered = groups.filter(g => {
    if (statusFilter !== 'all' && g.isActive !== (statusFilter === 'active')) return false;
    if (parentFilter === 'root' && g.parentGroupId !== null) return false;
    if (parentFilter === 'children' && g.parentGroupId === null) return false;
    if (parentFilter !== 'all' && parentFilter !== 'root' && parentFilter !== 'children' && g.parentGroupId !== Number(parentFilter)) return false;
    if (levelFilter !== 'all' && (g.groupLevelTypeName ?? '') !== levelFilter) return false;
    if (specialFilter !== 'all' && g.isSpecial !== (specialFilter === 'special')) return false;
    if (locationFilter !== 'all' && getLocationKey(g.groupCode) !== locationFilter) return false;
    if (!term) return true;
    return g.name.toLowerCase().includes(term)
      || (g.groupCode ?? '').toLowerCase().includes(term)
      || (g.parentGroupName ?? '').toLowerCase().includes(term)
      || (g.groupLevelTypeName ?? '').toLowerCase().includes(term);
  });

  const toEditMode = (g: GuardRotationGroupDto): FormMode => ({
    kind: 'edit',
    groupId: g.groupId,
    current: {
      name: g.name, groupCode: g.groupCode ?? '', description: g.description ?? '',
      colorCode: g.colorCode ?? '', parentGroupId: g.parentGroupId ?? '', parentGroupName: g.parentGroupName,
      groupLevelTypeId: g.groupLevelTypeId ?? '', isActive: g.isActive, isSpecial: g.isSpecial,
    },
  });

  if (isLoading) return (
    <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" /> Cargando grupos...
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="grid gap-2 lg:grid-cols-3 2xl:grid-cols-[minmax(220px,1fr)_repeat(5,minmax(140px,auto))]">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Buscar por nombre, codigo, padre o nivel..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={v => setStatusFilter(v as typeof statusFilter)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="active">Activos</SelectItem>
            <SelectItem value="inactive">Inactivos</SelectItem>
          </SelectContent>
        </Select>
        <Select value={parentFilter} onValueChange={setParentFilter}>
          <SelectTrigger><SelectValue placeholder="Padre" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los padres</SelectItem>
            <SelectItem value="root">Sin grupo padre</SelectItem>
            <SelectItem value="children">Solo subgrupos</SelectItem>
            {parents.map(g => <SelectItem key={g.groupId} value={String(g.groupId)}>{g.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={levelFilter} onValueChange={setLevelFilter}>
          <SelectTrigger><SelectValue placeholder="Nivel" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los niveles</SelectItem>
            {levels.map(level => <SelectItem key={level} value={level}>{levelLabel(level)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={specialFilter} onValueChange={v => setSpecialFilter(v as typeof specialFilter)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="special">Especiales</SelectItem>
            <SelectItem value="normal">Normales</SelectItem>
          </SelectContent>
        </Select>
        <Select value={locationFilter} onValueChange={setLocationFilter}>
          <SelectTrigger><SelectValue placeholder="Ubicacion" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las ubicaciones</SelectItem>
            {locations.map(loc => <SelectItem key={loc} value={loc}>{loc}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Mostrando {filtered.length} de {groups.length} grupos</span>
        
      </div>

      {filtered.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground py-8 border rounded-md">
          Sin resultados para los filtros actuales.
        </p>
      ) : (
        <>
          {/* Vista móvil: cards */}
          <div className="md:hidden space-y-3">
            {filtered.map(g => (
              <Card key={g.groupId} className={g.isActive ? '' : 'opacity-60'}>
                <CardContent className="p-3 space-y-2.5">
                  <div className="flex items-start gap-2">
                    <ColorDot color={g.colorCode} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm truncate">{g.name}</p>
                      <p className="text-xs text-muted-foreground font-mono">{g.groupCode ?? '-'}</p>
                    </div>
                    <Badge variant={g.isActive ? 'default' : 'secondary'} className="text-xs shrink-0">
                      {g.isActive ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {g.groupLevelTypeName && <Badge variant="outline" className="text-xs">{levelLabel(g.groupLevelTypeName)}</Badge>}
                    {g.isSpecial && <Badge variant="secondary" className="text-xs">Especial</Badge>}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-muted-foreground">Padre</p>
                      <p className="font-medium truncate">{g.parentGroupName ?? 'Sin padre'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Ubicación</p>
                      <p className="font-medium font-mono">{getLocationKey(g.groupCode)}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Patrón activo</p>
                      <GroupActivePattern groupId={g.groupId} onAssign={() => setPatternPanel(toLocationDetail(g))} />
                    </div>
                    <div>
                      <p className="text-muted-foreground">Guardias</p>
                      <button
                        onClick={() => setEmpPanel(toLocationDetail(g))}
                        className="hover:underline text-primary font-semibold text-sm focus:outline-none"
                        title="Ver listado de guardias"
                      >
                        {g.employeeCount}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setEmpPanel(toLocationDetail(g))}>
                      <Users className="h-3 w-3 mr-1" />Guardias
                    </Button>
                    <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setPatternPanel(toLocationDetail(g))}>
                      <RotateCw className="h-3 w-3 mr-1" />Patron
                    </Button>
                    <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setLocationPanel(toLocationDetail(g))}>
                      <MapPin className="h-3 w-3 mr-1" />Ubicación
                    </Button>
                    <RowAction action="edit" onClick={() => onOpenForm(toEditMode(g))} />
                    <RowAction action="duplicate" onClick={() => setDuplicateTarget(g)} />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Vista escritorio: tabla */}
          <div className="hidden md:block rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Grupo</TableHead>
                  <TableHead>Padre</TableHead>
                  <TableHead>Ubicacion</TableHead>
                  <TableHead>Patron activo</TableHead>
                  <TableHead className="text-center">Guardias</TableHead>
                  <TableHead className="text-center">Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(g => (
                  <TableRow key={g.groupId} className={g.isActive ? '' : 'opacity-60'}>
                    <TableCell>
                      <div className="flex items-center gap-2 min-w-0">
                        <ColorDot color={g.colorCode} />
                        <div className="min-w-0">
                          <p className="font-medium text-sm truncate">{g.name}</p>
                          <p className="text-xs text-muted-foreground font-mono">{g.groupCode ?? '-'}</p>
                        </div>
                        {g.groupLevelTypeName && <Badge variant="outline" className="text-xs">{levelLabel(g.groupLevelTypeName)}</Badge>}
                        {g.isSpecial && <Badge variant="secondary" className="text-xs">Especial</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{g.parentGroupName ?? 'Sin padre'}</TableCell>
                    <TableCell className="text-xs font-mono">{getLocationKey(g.groupCode)}</TableCell>
                    <TableCell>
                      <GroupActivePattern groupId={g.groupId} onAssign={() => setPatternPanel(toLocationDetail(g))} />
                    </TableCell>
                    <TableCell className="text-center">
                      <button
                        onClick={() => setEmpPanel(toLocationDetail(g))}
                        className="hover:underline text-primary font-semibold text-sm focus:outline-none"
                        title="Ver listado de guardias"
                      >
                        {g.employeeCount}
                      </button>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={g.isActive ? 'default' : 'secondary'} className="text-xs">
                        {g.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex gap-1 justify-end flex-wrap">
                        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setEmpPanel(toLocationDetail(g))}>
                          <Users className="h-3 w-3 mr-1" />Guardias
                        </Button>
                        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setPatternPanel(toLocationDetail(g))}>
                          <RotateCw className="h-3 w-3 mr-1" />Patron
                        </Button>
                        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setLocationPanel(toLocationDetail(g))}>
                          <MapPin className="h-3 w-3 mr-1" />Ubicación
                        </Button>
                        <RowAction action="edit" onClick={() => onOpenForm(toEditMode(g))} />
                        <RowAction action="duplicate" onClick={() => setDuplicateTarget(g)} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <GroupPatternAssignmentDialog open={!!patternPanel} group={patternPanel} onClose={() => setPatternPanel(null)} />
      <GroupLocationAssignmentDialog open={!!locationPanel} group={locationPanel} onClose={() => setLocationPanel(null)} />
      <DuplicateGroupDialog baseGroup={duplicateTarget} onClose={() => setDuplicateTarget(null)} />
      <Dialog open={!!empPanel} onOpenChange={v => { if (!v) setEmpPanel(null); }}>
        {/* max-w-md sin prefijo "sm:" a proposito: el DialogContent base ya trae
            "max-w-lg" (512px) sin prefijo, y Tailwind-merge no deduplica un override
            "sm:max-w-md" contra un base sin prefijo (son "slots" distintos) — max-w-lg
            terminaba ganando y el dialogo seguia midiendo ~512px pese al override
            (hallazgo real 2026-10-02, confirmado con scrollWidth/clientWidth en vivo). */}
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Users className="h-4 w-4" />Gestion de Guardias</DialogTitle>
          </DialogHeader>
          {empPanel && <GroupEmployeesPanel group={empPanel} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LocationGroupsView({
  location, onBack, onOpenForm,
}: {
  location: LocationSummaryDto;
  onBack: () => void;
  onOpenForm: (mode: FormMode) => void;
}) {
  const { data, isLoading } = useGroupsByLocation(location.locationKey);
  const groups: LocationGroupDetailDto[] = data?.status === 'success' ? (data.data ?? []) : [];

  // LocationGroupDetailDto es un resumen (no trae color/padre/nivel) — para editar sin
  // perder esos campos se cruza por groupId contra la lista completa de grupos, que ya
  // se carga en otras vistas de esta misma pantalla (hallazgo real 2026-09-29: editar
  // desde aquí borraba color/padre/nivel porque el formulario arrancaba con '' en vez
  // del valor real).
  const { data: allGroupsResp } = useGuardRotationGroups();
  const allGroups: GuardRotationGroupDto[] = allGroupsResp?.status === 'success' ? (allGroupsResp.data ?? []) : [];

  const [employeePanelGroup, setEmployeePanelGroup] = useState<LocationGroupDetailDto | null>(null);
  const [patternDialogGroup, setPatternDialogGroup] = useState<LocationGroupDetailDto | null>(null);
  const [locationDialogGroup, setLocationDialogGroup] = useState<LocationGroupDetailDto | null>(null);

  const openEdit = (g: LocationGroupDetailDto) => {
    const full = allGroups.find(x => x.groupId === g.groupId);
    onOpenForm({
      kind: 'edit',
      groupId: g.groupId,
      current: {
        name: g.groupName, groupCode: g.groupCode ?? '', description: g.description ?? '',
        colorCode: full?.colorCode ?? '', parentGroupId: full?.parentGroupId ?? '', parentGroupName: full?.parentGroupName,
        groupLevelTypeId: full?.groupLevelTypeId ?? '', isActive: g.isActive, isSpecial: g.isSpecial,
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" className="gap-1 pl-1" onClick={onBack}>
          <ChevronLeft className="h-4 w-4" />Ubicaciones
        </Button>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
        <span className="font-semibold text-sm">{location.locationName}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Badge variant="outline">{location.totalActiveGroups}/{location.totalGroups} activos</Badge>
          <Badge variant="secondary"><Users className="h-3 w-3 mr-1" />{location.totalEmployees} guardias</Badge>
          <Button size="sm" onClick={() => onOpenForm({ kind: 'create' })}>
            <Plus className="h-4 w-4 mr-1" />Nuevo grupo
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /><span>Cargando grupos…</span>
        </div>
      ) : groups.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-12">No hay grupos para esta ubicación.</p>
      ) : (
        <>
          {/* Vista móvil: cards */}
          <div className="md:hidden space-y-3">
            {groups.map(g => (
              <Card key={g.groupId} className={g.isActive ? '' : 'opacity-60'}>
                <CardContent className="p-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-sm">{g.groupName}</p>
                      <p className="text-xs font-mono text-muted-foreground">{g.groupCode ?? '—'}</p>
                      {g.description && (
                        <p className="text-xs text-muted-foreground truncate">{g.description}</p>
                      )}
                    </div>
                    <Badge variant={g.isActive ? 'default' : 'secondary'} className="shrink-0">
                      {g.isActive ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <GroupActivePattern
                      groupId={g.groupId}
                      onAssign={() => setPatternDialogGroup(g)}
                    />
                    <button
                      onClick={() => setEmployeePanelGroup(g)}
                      className="hover:underline text-primary font-semibold text-sm focus:outline-none shrink-0"
                      title="Ver listado de guardias"
                    >
                      <Users className="h-3 w-3 inline mr-1" />{g.assignedEmployees}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button variant="outline" size="sm" onClick={() => setEmployeePanelGroup(g)}>
                      <Users className="h-3.5 w-3.5 mr-1" />Guardias
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setPatternDialogGroup(g)}>
                      <RotateCw className="h-3.5 w-3.5 mr-1" />Patrón
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLocationDialogGroup(g)}>
                      <MapPin className="h-3.5 w-3.5 mr-1" />Ubicación
                    </Button>
                    <RowAction action="edit" onClick={() => openEdit(g)} />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Vista escritorio: tabla */}
          <div className="hidden md:block rounded-lg border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Patrón</TableHead>
                  <TableHead className="text-center">Guardias</TableHead>
                  <TableHead className="text-center">Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map(g => (
                  <TableRow key={g.groupId}>
                    <TableCell className="font-mono text-xs whitespace-nowrap">{g.groupCode ?? '—'}</TableCell>
                    <TableCell>
                      <p className="font-medium text-sm">{g.groupName}</p>
                      {g.description && (
                        <p className="text-xs text-muted-foreground truncate max-w-[160px]">{g.description}</p>
                      )}
                    </TableCell>
                    <TableCell>
                      <GroupActivePattern
                        groupId={g.groupId}
                        onAssign={() => setPatternDialogGroup(g)}
                      />
                    </TableCell>
                    <TableCell className="text-center">
                      <button
                        onClick={() => setEmployeePanelGroup(g)}
                        className="hover:underline text-primary font-semibold text-sm focus:outline-none"
                        title="Ver listado de guardias"
                      >
                        {g.assignedEmployees}
                      </button>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={g.isActive ? 'default' : 'secondary'}>{g.isActive ? 'Activo' : 'Inactivo'}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex gap-1 justify-end flex-wrap">
                        <Button variant="outline" size="sm" onClick={() => setEmployeePanelGroup(g)}>
                          <Users className="h-3.5 w-3.5 mr-1" />Guardias
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setPatternDialogGroup(g)}>
                          <RotateCw className="h-3.5 w-3.5 mr-1" />Patrón
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setLocationDialogGroup(g)}>
                          <MapPin className="h-3.5 w-3.5 mr-1" />Ubicación
                        </Button>
                        <RowAction action="edit" onClick={() => openEdit(g)} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      <GroupPatternAssignmentDialog open={!!patternDialogGroup} group={patternDialogGroup} onClose={() => setPatternDialogGroup(null)} />
      <GroupLocationAssignmentDialog open={!!locationDialogGroup} group={locationDialogGroup} onClose={() => setLocationDialogGroup(null)} />

      <Dialog open={!!employeePanelGroup} onOpenChange={v => { if (!v) setEmployeePanelGroup(null); }}>
        {/* max-w-md sin prefijo "sm:" a proposito: el DialogContent base ya trae
            "max-w-lg" (512px) sin prefijo, y Tailwind-merge no deduplica un override
            "sm:max-w-md" contra un base sin prefijo (son "slots" distintos) — max-w-lg
            terminaba ganando y el dialogo seguia midiendo ~512px pese al override
            (hallazgo real 2026-10-02, confirmado con scrollWidth/clientWidth en vivo). */}
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Users className="h-4 w-4" />Gestión de Guardias</DialogTitle>
          </DialogHeader>
          {employeePanelGroup && <GroupEmployeesPanel group={employeePanelGroup} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── LocationCard ─────────────────────────────────────────────────────────────

function LocationCard({ loc, onClick }: { loc: LocationSummaryDto; onClick: () => void }) {
  return (
    <Card className="cursor-pointer hover:shadow-md transition-shadow hover:border-primary/50" onClick={onClick}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Building2 className="h-5 w-5 text-primary shrink-0" />
            <CardTitle className="text-base truncate">{loc.locationName}</CardTitle>
          </div>
          <Badge variant={loc.totalActiveGroups > 0 ? 'default' : 'secondary'} className="shrink-0">
            {loc.totalActiveGroups}/{loc.totalGroups}
          </Badge>
        </div>
        <p className="text-xs font-mono text-muted-foreground">{loc.locationKey}</p>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-md bg-muted/50 py-2">
            <p className="text-lg font-bold">{loc.totalEmployees}</p>
            <p className="text-xs text-muted-foreground">Guardias</p>
          </div>
          <div className="rounded-md bg-muted/50 py-2">
            <p className="text-lg font-bold">{loc.totalGroups}</p>
            <p className="text-xs text-muted-foreground">Grupos</p>
          </div>
          <div className="rounded-md bg-muted/50 py-2">
            <p className="text-lg font-bold">{loc.totalPatterns}</p>
            <p className="text-xs text-muted-foreground">Patrones</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-end text-xs text-muted-foreground gap-1">
          Ver grupos <ChevronRight className="h-3 w-3" />
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function GuardRotationGroupsPage() {
  const { data: locData, isLoading: locLoading } = useLocationSummary();
  const { data: generalData } = useGeneralGroups();
  const locations: LocationSummaryDto[] = locData?.status === 'success' ? (locData.data ?? []) : [];
  const generalGroups: GuardRotationGroupDto[] = generalData?.status === 'success' ? (generalData.data ?? []) : [];

  const [selectedLocation, setSelectedLocation] = useState<LocationSummaryDto | null>(null);
  const [formMode, setFormMode] = useState<FormMode | null>(null);

  const totalGroups = locations.reduce((s, l) => s + l.totalGroups, 0);
  const totalEmployees = locations.reduce((s, l) => s + l.totalEmployees, 0);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <Shield className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Grupos de Rotación</h1>
        </div>
        <Button size="sm" onClick={() => setFormMode({ kind: 'create' })}>
          <Plus className="h-4 w-4 mr-1" />Nuevo grupo
        </Button>
      </div>

      {/* Stats */}
      {!locLoading && locations.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {([
            { label: 'Ubicaciones', value: locations.length, Icon: Building2 },
            { label: 'Total grupos', value: totalGroups, Icon: RotateCw },
            { label: 'Grupos activos', value: locations.reduce((s, l) => s + l.totalActiveGroups, 0), Icon: Shield },
            { label: 'Total guardias', value: totalEmployees, Icon: Users },
          ] as const).map(({ label, value, Icon }) => (
            <div key={label} className="rounded-lg border bg-card p-3 flex items-center gap-3">
              <Icon className="h-5 w-5 text-primary shrink-0" />
              <div><p className="text-xl font-bold">{value}</p><p className="text-xs text-muted-foreground">{label}</p></div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <Tabs defaultValue="todos">
        <TabsList>
          <TabsTrigger value="todos">
            <ListFilter className="h-3.5 w-3.5 mr-1.5" />Todos los grupos
          </TabsTrigger>
          <TabsTrigger value="jerarquia">
            <Layers className="h-3.5 w-3.5 mr-1.5" />Jerarquía
          </TabsTrigger>          
          <TabsTrigger value="ubicacion">
            <MapPin className="h-3.5 w-3.5 mr-1.5" />Por ubicación
          </TabsTrigger>
        </TabsList>

        <TabsContent value="jerarquia" className="mt-4">
          <HierarchyView onOpenForm={setFormMode} />
        </TabsContent>

        <TabsContent value="todos" className="mt-4">
          <AllGroupsView onOpenForm={setFormMode} />
        </TabsContent>

        <TabsContent value="ubicacion" className="mt-4">
          {selectedLocation ? (
            <LocationGroupsView
              location={selectedLocation}
              onBack={() => setSelectedLocation(null)}
              onOpenForm={setFormMode}
            />
          ) : locLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" /><span>Cargando ubicaciones…</span>
            </div>
          ) : locations.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-16">No hay grupos registrados.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {locations.map(loc => (
                <LocationCard key={loc.locationKey} loc={loc} onClick={() => setSelectedLocation(loc)} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Shared form dialog */}
      <GroupFormDialog
        key={formMode ? JSON.stringify(formMode) : 'closed'}
        mode={formMode}
        onClose={() => setFormMode(null)}
        generalGroups={generalGroups}
      />
    </div>
  );
}
