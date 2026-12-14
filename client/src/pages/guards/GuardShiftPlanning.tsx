//src/pages/guards/GuardShiftPlanning.tsx
import { RowAction } from "@/components/ui/row-action";
import { useDirtyCloseGuard } from '@/hooks/useDirtyCloseGuard';
import { UnsavedChangesDialog } from '@/components/ui/UnsavedChangesDialog';
import { useLocation } from 'wouter';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useState, useEffect, Fragment } from 'react';
import {
  Calendar, RefreshCw, Zap, AlertTriangle, CheckCircle2, X,
  MapPin, Users, ChevronDown, ChevronRight, ChevronLeft, Info, ArrowLeftRight, Building2, UserPlus,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  useGuardCalendar, usePlanningMutations,
  useGuardRotationGroups, useGuardLocationsAssignable,
  useScheduleBoard, usePlanningDetail, useShiftChangeMutations,
} from '@/hooks/guards/useGuards';
import { ShiftReplacementDialog } from '@/components/guards/ShiftReplacementDialog';
import { ShiftReassignDialog } from '@/components/guards/ShiftReassignDialog';
import { ManualShiftAssignDialog } from '@/components/guards/ManualShiftAssignDialog';
import { GuardReadinessPanel } from '@/components/guards/GuardReadinessPanel';
import { dayOrderLabel } from '@/lib/guardRotationPattern';
import type {
  ScheduleBoardFilterDto, GeneratePreviewRequestDto,
  GeneratePreviewResponseDto,
} from '@/types/guards';
import { addDays, formatDate, sundayOnOrBefore, todayEcuador } from "@/lib/clock";
import { dateRangeError } from '@/lib/dateRangeValidation';

// ─── Constantes de colores y etiquetas ───────────────────────────────────────

const CELL_COLORS: Record<string, string> = {
  PLANNED:   'bg-primary/10 text-primary border-primary/30',
  CONFIRMED: 'bg-success/10 text-success border-success/30',
  REPLACED:  'bg-cat-3/10 text-cat-3 border-cat-3/30',
  CANCELLED: 'bg-muted text-muted-foreground border-border',
  UNCOVERED: 'bg-destructive/10 text-destructive border-destructive/30',
  COMPLETED: 'bg-success/10 text-success border-success/30',
  ABSENT:    'bg-warning/10 text-warning border-warning/30',
  COVERED_BY_LEAVE: 'bg-info/10 text-info border-info/30',
};

// Fallback palette cuando un grupo no tiene colorCode definido
const FALLBACK_COLORS = [
  '#6366f1', '#10b981', '#f59e0b', '#f43f5e',
  '#0ea5e9', '#8b5cf6', '#f97316', '#14b8a6',
];

function hexToGroupStyle(hex: string) {
  // Genera bg claro + texto legible + borde a partir del hex del grupo
  // El texto mezcla el color del grupo con el color de texto del tema: legible en modo claro y oscuro.
  return { backgroundColor: hex + '22', color: `color-mix(in srgb, ${hex} 40%, var(--foreground))`, borderColor: hex + '88' };
}

// Construye mapa groupId → { hex, name }. El color mostrado es siempre el configurado en el
// grupo (HR.tbl_GuardRotationGroups.ColorCode) — la creación/edición de grupo ya advierte y
// exige confirmación explícita si el color coincide con el de otro grupo activo, así que si
// el usuario decidió mantenerlo igual de todas formas, el cronograma debe respetarlo tal cual
// y no sustituirlo en silencio (antes lo hacía, ver hallazgo real 2026-09-07). El fallback solo
// aplica a grupos sin color configurado.
function buildGroupMeta(rows: import('@/types/guards').ScheduleBoardRowDto[]) {
  const map = new Map<number, { name: string; hex: string }>();
  let fallbackIdx = 0;

  for (const row of rows) {
    for (const cell of row.cells) {
      for (const emp of cell.employees) {
        if (emp.groupId == null || map.has(emp.groupId)) continue;
        const configured = emp.groupColorCode?.trim();
        const hex = configured || FALLBACK_COLORS[fallbackIdx % FALLBACK_COLORS.length];
        if (!configured) fallbackIdx++;
        map.set(emp.groupId, { name: emp.groupName ?? `Grupo ${emp.groupId}`, hex });
      }
    }
  }
  return map;
}

const SHIFT_ORDER = ['M', 'T', 'N'];
const SHIFT_LABEL: Record<string, string> = { M: 'Mañana', T: 'Tarde', N: 'Noche' };
const SHIFT_HEADER_COLOR: Record<string, string> = {
  M: 'bg-warning/20 text-warning',
  T: 'bg-warning/20 text-warning',
  N: 'bg-primary/20 text-primary',
};

const STATUS_BADGE_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  PLANNED:   'default',
  CONFIRMED: 'default',
  REPLACED:  'secondary',
  CANCELLED: 'outline',
  UNCOVERED: 'destructive',
  COMPLETED: 'default',
  ABSENT:    'destructive',
  COVERED_BY_LEAVE: 'secondary',
};

const STATUS_LABEL: Record<string, string> = {
  PLANNED:   'Planificado',
  CONFIRMED: 'Confirmado',
  REPLACED:  'Reemplazado',
  CANCELLED: 'Cancelado',
  UNCOVERED: 'Sin cobertura',
  COMPLETED: 'Completado',
  ABSENT:    'Ausente',
  COVERED_BY_LEAVE: 'Cubierto por novedad',
};

const SCHEDULE_LABEL: Record<string, string> = {
  M: 'Mañana',
  T: 'Tarde',
  N: 'Noche',
};

// ─── Utilidades ───────────────────────────────────────────────────────────────

// Nombre completo si entra en el espacio disponible; si no, "un apellido + un nombre"
// (no los dos apellidos) — varios guardias comparten ambos apellidos y "Apellido Apellido"
// no alcanza a distinguirlos. maxChars es una aproximación por longitud de texto, no una
// medición real de layout, calibrada al ancho de columna de cada vista.
function displayGuardName(fullName: string, shortName: string, maxChars: number) {
  return fullName.length <= maxChars ? fullName : (shortName || fullName);
}

function todayStr() { return todayEcuador(); }
// Domingo de la semana que contiene `d` (0 = domingo en JS Date#getDay).
function startOfWeek(d: string) {
  return sundayOnOrBefore(d);
}
function fmtWeekLabel(startDate: string, endDate: string) {
  const opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' };
  const startLabel = formatDate(startDate, 'es-EC', opts);
  const endLabel = formatDate(endDate, 'es-EC', { ...opts, year: 'numeric' });
  return `${startLabel} – ${endLabel}`;
}
function fmtDate(d: string) {
  return formatDate(d + 'T00:00:00', 'es-EC', { day: '2-digit', month: 'short' });
}
function fmtDayName(d: string) {
  const name = formatDate(d + 'T00:00:00', 'es-EC', { weekday: 'short' });
  return name.charAt(0).toUpperCase() + name.slice(1).replace('.', '');
}
function fmtDateFull(d: string) {
  return formatDate(d + 'T00:00:00', 'es-EC', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' });
}

// ─── Utilidades de jerarquía de ubicaciones ──────────────────────────────────

type BoardRow = import('@/types/guards').ScheduleBoardRowDto;

// Comparador natural de códigos de ubicación (ej. "90.2" antes de "92.1", no como texto).
// Compara segmento a segmento separados por "." tratando cada uno como número; si algún
// código falta, cae a comparar por nombre.
function compareLocationCodes(
  aCode: string | null | undefined, bCode: string | null | undefined,
  aName: string, bName: string,
): number {
  if (!aCode && !bCode) return aName.localeCompare(bName);
  if (!aCode) return 1;
  if (!bCode) return -1;

  const aParts = aCode.split('.');
  const bParts = bCode.split('.');
  const len = Math.max(aParts.length, bParts.length);
  for (let i = 0; i < len; i++) {
    const aNum = Number(aParts[i]);
    const bNum = Number(bParts[i]);
    if (!Number.isNaN(aNum) && !Number.isNaN(bNum)) {
      if (aNum !== bNum) return aNum - bNum;
      continue;
    }
    const cmp = (aParts[i] ?? '').localeCompare(bParts[i] ?? '');
    if (cmp !== 0) return cmp;
  }
  return aCode.localeCompare(bCode);
}

type LocationHierarchyGroup = {
  parentRow: BoardRow | null;     // null = padre virtual (sin guardias propios en el tablero)
  parentId: number;
  parentCode: string | null;
  parentName: string;
  children: BoardRow[];
};

/**
 * Construye grupos jerárquicos a partir de las filas de un turno.
 * Conecta la fila-padre con sus filas-hija en un mismo grupo visual.
 */
function buildLocationHierarchy(rows: BoardRow[]): {
  groups: LocationHierarchyGroup[];
  standaloneRows: BoardRow[];
} {
  // Índice rápido por locationId
  const rowById = new Map<number, BoardRow>();
  for (const r of rows) rowById.set(r.locationId, r);

  // Agrupar hijos por su parentLocationId
  const childrenByParent = new Map<number, BoardRow[]>();
  for (const r of rows) {
    if (r.parentLocationId != null) {
      if (!childrenByParent.has(r.parentLocationId))
        childrenByParent.set(r.parentLocationId, []);
      childrenByParent.get(r.parentLocationId)!.push(r);
    }
  }

  // locationIds que son referenciados como padre por alguna fila
  const referencedParentIds = new Set(childrenByParent.keys());

  // Construir grupos: un grupo por cada padre referenciado
  const groups: LocationHierarchyGroup[] = Array.from(childrenByParent.entries())
    .map(([parentId, children]) => {
      const parentRow = rowById.get(parentId) ?? null;
      return {
        parentRow,
        parentId,
        parentCode: parentRow?.locationCode ?? null,
        parentName: parentRow?.locationName ?? children[0]?.parentLocationName ?? '',
        children: [...children].sort((a, b) =>
          compareLocationCodes(a.locationCode, b.locationCode, a.locationName, b.locationName)),
      };
    })
    .sort((a, b) => compareLocationCodes(a.parentCode, b.parentCode, a.parentName, b.parentName));

  // Filas independientes: sin padre Y no referenciadas como padre por nadie
  const standaloneRows = rows
    .filter(r => r.parentLocationId == null && !referencedParentIds.has(r.locationId))
    .sort((a, b) => compareLocationCodes(a.locationCode, b.locationCode, a.locationName, b.locationName));

  return { groups, standaloneRows };
}

/**
 * Renderiza las celdas de fecha de una fila del tablero.
 */
function BoardCells({
  cells,
  groupMeta,
  onCellClick,
}: {
  cells: import('@/types/guards').ScheduleBoardCellDto[];
  groupMeta: Map<number, { name: string; hex: string }>;
  onCellClick: (planningId: number) => void;
}) {
  return (
    <>
      {cells.map(cell => {
        const isEmpty = cell.employees.length === 0;
        // Badge de estado post-proceso solo cuando el job ya corrió — Ausente se excluye
        // porque ya se muestra pegado al nombre ("Nombre - Ausente"), un badge aparte
        // arriba quedaría duplicado.
        const postStatus = (cell.status === 'COMPLETED' || cell.status === 'CANCELLED')
          ? cell.status : null;
        return (
          <td
            key={cell.date}
            className={`border px-1 py-1 align-top min-w-[90px] max-w-[130px] ${isEmpty ? 'bg-destructive/10 dark:bg-transparent' : ''}`}
          >
            {isEmpty ? (
              <span className="text-destructive font-medium text-xs">Sin cobertura</span>
            ) : (
              <div className="flex flex-col gap-0.5">
                {/* Badge de estado post-proceso */}
                {postStatus && (
                  <span className={`self-start px-1 py-0 rounded text-xs font-bold border mb-0.5 ${CELL_COLORS[postStatus] ?? ''}`}>
                    {STATUS_LABEL[postStatus] ?? postStatus}
                  </span>
                )}
                {cell.employees.map(emp => {
                  const meta = emp.groupId != null ? groupMeta.get(emp.groupId) : null;
                  const empStatus = emp.status ?? cell.status;
                  return (
                    <button
                      key={emp.planningId}
                      onClick={() => onCellClick(emp.planningId)}
                      className={`w-full text-left px-1.5 py-0.5 rounded border text-xs font-medium truncate transition-opacity hover:opacity-75 ${emp.isReplacement ? 'ring-1 ring-cat-3/50' : emp.isReassigned ? 'ring-1 ring-primary/50' : ''}`}
                      style={meta ? hexToGroupStyle(meta.hex) : { backgroundColor: 'var(--muted)', color: 'var(--foreground)', borderColor: 'var(--border)' }}
                      title={`${emp.fullName}${emp.groupName ? ` — ${emp.groupName}` : ''} · ${STATUS_LABEL[empStatus] ?? empStatus}`}
                    >
                      {emp.isReplacement && <span className="font-bold mr-0.5 text-cat-3">R</span>}
                      {emp.isReassigned && <span className="font-bold mr-0.5 text-primary">M</span>}
                      {displayGuardName(emp.fullName, emp.shortName, 16)}
                      {empStatus === 'ABSENT' && ' - Ausente'}
                    </button>
                  );
                })}
              </div>
            )}
          </td>
        );
      })}
    </>
  );
}

// ─── Navegador de semana (domingo-sábado) — patrón estándar tipo calendario:
// botón "Hoy" + flechas conectadas alrededor del rango + salto directo a fecha. ──────
function WeekNavigator({
  startDate, endDate, isCurrentWeek, onPrev, onNext, onToday, onPickDate,
}: {
  startDate: string;
  endDate: string;
  isCurrentWeek: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onPickDate: (date: string) => void;
}) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Button variant="outline" size="sm" className="h-8" onClick={onToday} disabled={isCurrentWeek}>
        Hoy
      </Button>
      <div className="flex items-center border rounded-md h-8">
        <button
          type="button"
          className="h-full w-8 flex items-center justify-center hover:bg-muted rounded-l-md transition-colors"
          onClick={onPrev}
          title="Semana anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="px-3 text-sm font-medium min-w-[170px] text-center border-x h-full flex items-center justify-center">
          {fmtWeekLabel(startDate, endDate)}
        </span>
        <button
          type="button"
          className="h-full w-8 flex items-center justify-center hover:bg-muted rounded-r-md transition-colors"
          onClick={onNext}
          title="Semana siguiente"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <Input
        type="date"
        className="w-36 h-8"
        value={startDate}
        onChange={e => e.target.value && onPickDate(e.target.value)}
        title="Ir a la semana que contiene esta fecha"
      />
    </div>
  );
}

// ─── Componente: board agrupado por turno → ubicación ────────────────────────

function ShiftBoard({
  board,
  onCellClick,
}: {
  board: import('@/types/guards').ScheduleBoardResponseDto;
  onCellClick: (planningId: number) => void;
}) {
  const groupMeta = buildGroupMeta(board.rows);

  // Agrupa filas por scheduleCode, luego ordena shifts M → T → N
  const byShift = new Map<string, BoardRow[]>();
  for (const row of board.rows) {
    const code = row.scheduleCode || 'X';
    if (!byShift.has(code)) byShift.set(code, []);
    byShift.get(code)!.push(row);
  }

  const shiftCodes = [
    ...SHIFT_ORDER.filter(s => byShift.has(s)),
    ...[...byShift.keys()].filter(s => !SHIFT_ORDER.includes(s)),
  ];

  return (
    <div className="space-y-1">
      {/* Leyenda de grupos */}
      {groupMeta.size > 0 && (
        <div className="flex flex-wrap gap-2 px-3 py-2 border-b text-xs">
          {[...groupMeta.entries()].map(([groupId, { name, hex }]) => (
            <span
              key={groupId}
              className="flex items-center gap-1 px-2 py-0.5 rounded-full border font-medium text-xs"
              style={hexToGroupStyle(hex)}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: hex }} />
              {name}
            </span>
          ))}
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full border text-cat-3 bg-cat-3/10 border-cat-3/40 font-medium text-xs">
            <span className="w-2 h-2 rounded-full bg-cat-3" />R Reemplazo
          </span>
        </div>
      )}

      <div className="overflow-x-auto">
        <table data-mobile="scroll" className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-muted/60">
              <th className="border px-3 py-2 text-left sticky left-0 bg-muted z-10 min-w-[180px]">Turno / Ubicación</th>
              {board.dates.map(d => (
                <th key={d} className="border px-1 py-2 text-center min-w-[90px] font-medium whitespace-nowrap">
                  <div>{fmtDayName(d)}</div>
                  <div className="font-normal text-muted-foreground">{fmtDate(d)}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shiftCodes.map(shiftCode => {
              const rows = byShift.get(shiftCode)!;
              const headerColor = SHIFT_HEADER_COLOR[shiftCode] ?? 'bg-muted text-foreground';
              const { groups, standaloneRows } = buildLocationHierarchy(rows);

              return (
                <Fragment key={shiftCode}>
                  {/* Encabezado de turno (Mañana / Tarde / Noche) */}
                  <tr>
                    <td
                      colSpan={board.dates.length + 1}
                      className={`px-3 py-1.5 font-bold text-xs uppercase tracking-wider ${headerColor}`}
                    >
                      {SHIFT_LABEL[shiftCode] ?? shiftCode}
                    </td>
                  </tr>

                  {/* Grupos jerárquicos: fila padre + hijos indentados */}
                  {groups.map(group => (
                    <Fragment key={`grp-${group.parentId}`}>

                      {/* Fila de la ubicación padre (con sus propios guardias) */}
                      {group.parentRow ? (
                        <tr className="hover:bg-muted/20 bg-muted/10">
                          <td className="border px-3 py-2 sticky left-0 bg-muted/10 dark:bg-muted/20 z-10 font-semibold">
                            <div className="flex items-center gap-1.5">
                              <Building2 className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                              <span className="truncate max-w-[130px]">
                                {group.parentCode ? `[${group.parentCode}] ` : ''}{group.parentName}
                              </span>
                            </div>
                          </td>
                          <BoardCells cells={group.parentRow.cells} groupMeta={groupMeta} onCellClick={onCellClick} />
                        </tr>
                      ) : (
                        /* Header virtual: padre sin guardias propios en el tablero */
                        <tr>
                          <td
                            colSpan={board.dates.length + 1}
                            className="px-3 py-1.5 bg-muted/20 dark:bg-muted/10 border-l-[3px] border-l-primary/40"
                          >
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground/80">
                              <Building2 className="h-3 w-3 shrink-0" />
                              {group.parentCode ? `[${group.parentCode}] ` : ''}{group.parentName}
                            </div>
                          </td>
                        </tr>
                      )}

                      {/* Ubicaciones hijas — indentadas con indicador ↳ */}
                      {group.children.map(child => (
                        <tr key={child.rowKey} className="hover:bg-muted/20">
                          <td className="border px-3 py-2 sticky left-0 bg-background z-10 font-medium">
                            <div className="flex items-center gap-1 pl-3">
                              <span className="text-muted-foreground/60 text-xs shrink-0 select-none">↳</span>
                              <MapPin className="h-3 w-3 text-muted-foreground shrink-0" />
                              <span className="truncate max-w-[110px]">
                                {child.locationCode ? `[${child.locationCode}] ` : ''}{child.locationName}
                              </span>
                            </div>
                          </td>
                          <BoardCells cells={child.cells} groupMeta={groupMeta} onCellClick={onCellClick} />
                        </tr>
                      ))}
                    </Fragment>
                  ))}

                  {/* Filas independientes: sin padre y sin hijos en el tablero */}
                  {standaloneRows.map(row => (
                    <tr key={row.rowKey} className="hover:bg-muted/20">
                      <td className="border px-3 py-2 sticky left-0 bg-background z-10 font-medium">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3 w-3 text-muted-foreground shrink-0" />
                          <span className="truncate max-w-[130px]">
                            {row.locationCode ? `[${row.locationCode}] ` : ''}{row.locationName}
                          </span>
                        </div>
                      </td>
                      <BoardCells cells={row.cells} groupMeta={groupMeta} onCellClick={onCellClick} />
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── Componente: panel de detalle ─────────────────────────────────────────────

function PlanningDetailPanel({ planningId, onClose }: { planningId: number | null; onClose: () => void }) {
  const { data, isLoading } = usePlanningDetail(planningId);
  const detail = data?.status === 'success' ? data.data : null;
  const [showReplacement, setShowReplacement] = useState(false);
  const [showReassign, setShowReassign] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const { cancel } = usePlanningMutations(() => { setConfirmingCancel(false); onClose(); });
  const { revertReassignment } = useShiftChangeMutations();
  const activeReassignment = detail?.changes.find(c => c.changeType === 'REASSIGNMENT' && c.isActiveForAttendance);

  useEffect(() => { setConfirmingCancel(false); setShowReplacement(false); setShowReassign(false); }, [planningId]);

  return (
    <>
      <Sheet open={planningId !== null} onOpenChange={open => !open && onClose()}>
        <SheetContent className="w-full sm:w-[420px] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Detalle del turno</SheetTitle>
          </SheetHeader>

          {isLoading && <p className="text-sm text-muted-foreground mt-4">Cargando…</p>}

          {detail && (
            <div className="mt-4 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <InfoRow label="Fecha" value={fmtDateFull(detail.workDate)} />
                <InfoRow label="Turno" value={`${detail.scheduleCode ?? ''} — ${detail.scheduleName}`} />
                <InfoRow label="Guardia" value={detail.employeeFullName} />
                <InfoRow label="Estado" value={STATUS_LABEL[detail.status] ?? detail.status} />
                <InfoRow label="Ubicación" value={`${detail.locationCode ? `[${detail.locationCode}] ` : ''}${detail.locationName}`} />
                <InfoRow label="Grupo" value={detail.groupName ?? '—'} />
              </div>

              {detail.patternSequence && (
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Patrón</p>
                  <div className="flex gap-0.5">
                    {detail.patternSequence.split('').map((ch, i) => (
                      <span
                        key={i}
                        className={`w-6 h-6 flex items-center justify-center text-xs font-bold rounded border
                          ${i + 1 === (detail.cycleDay ?? -1) ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted border-muted-foreground/20'}`}
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Día del ciclo: {detail.cycleDay != null ? `${dayOrderLabel(detail.cycleDay)} (${detail.cycleDay})` : '—'}
                  </p>
                </div>
              )}

              {detail.hasActiveReplacement && (
                <div className="rounded border border-cat-3/30 bg-cat-3/10 p-2">
                  <p className="text-xs font-semibold text-cat-3">Reemplazante activo</p>
                  <p className="text-xs text-cat-3">{detail.activeReplacementEmployeeName}</p>
                </div>
              )}

              {detail.validations.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Validaciones</p>
                  <div className="space-y-1">
                    {detail.validations.map((v, i) => (
                      <div key={i} className={`rounded p-1.5 text-xs border
                        ${v.severity === 'BLOCKING' ? 'bg-destructive/10 border-destructive/30 text-destructive' : 'bg-warning/10 border-warning/30 text-warning'}`}>
                        <span className="font-medium">[{CONFLICT_TYPE_LABELS[v.validationType] ?? v.validationType}]</span> {v.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {detail.notes && (
                <InfoRow label="Notas" value={detail.notes} />
              )}

              <div className="flex flex-col gap-2 pt-2">
                <div className="flex gap-2 flex-wrap">
                  {detail.status !== 'CANCELLED' && detail.status !== 'REPLACED' && (
                    <Button
                      size="sm" variant="secondary" className="flex-1"
                      onClick={() => setShowReplacement(true)}
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5 mr-1.5" />
                      Solicitar reemplazo
                    </Button>
                  )}
                  <Button size="sm" variant="outline" className="flex-1" onClick={onClose}>Cerrar</Button>
                </div>
                {detail.status !== 'CANCELLED' && detail.status !== 'REPLACED' && (
                  <Button
                    size="sm" variant="secondary"
                    onClick={() => setShowReassign(true)}
                  >
                    <Calendar className="h-3.5 w-3.5 mr-1.5" />
                    Reasignar
                  </Button>
                )}
                {activeReassignment && (
                  <Button
                    size="sm" variant="outline"
                    disabled={revertReassignment.isPending}
                    onClick={() => revertReassignment.mutate(activeReassignment.shiftChangeId)}
                  >
                    <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                    {revertReassignment.isPending ? 'Deshaciendo…' : 'Deshacer reasignación'}
                  </Button>
                )}
                {detail.status !== 'CANCELLED' && (
                  confirmingCancel ? (
                    <div className="flex gap-2 flex-wrap">
                      <Button
                        size="sm" variant="destructive" className="flex-1"
                        disabled={cancel.isPending}
                        onClick={() => cancel.mutate({ id: detail.planningId, dto: {} })}
                      >
                        {cancel.isPending ? 'Cancelando…' : 'Confirmar cancelación'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirmingCancel(false)}>Volver</Button>
                    </div>
                  ) : (
                    <Button
                      size="sm" variant="ghost" className="text-destructive hover:text-destructive"
                      onClick={() => setConfirmingCancel(true)}
                    >
                      <X className="h-3.5 w-3.5 mr-1.5" />
                      Cancelar turno
                    </Button>
                  )
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ShiftReplacementDialog
        open={showReplacement}
        detail={detail}
        onClose={() => setShowReplacement(false)}
      />

      <ShiftReassignDialog
        open={showReassign}
        detail={detail}
        onClose={() => setShowReassign(false)}
      />
    </>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground uppercase font-semibold">{label}</p>
      <p className="text-xs">{value}</p>
    </div>
  );
}

// ─── Componente: dialog de generación preview/confirm ────────────────────────

type GenStep = 'form' | 'preview' | 'done';

function GenerateDialog({
  open, onClose,
  groups, locations,
}: {
  open: boolean;
  onClose: () => void;
  groups: { groupId: number; name: string; isActive: boolean }[];
  locations: { locationId: number; locationCode: string | null; locationName: string }[];
}) {
  const today = todayStr();
  const [step, setStep] = useState<GenStep>('form');
  const [previewData, setPreviewData] = useState<GeneratePreviewResponseDto | null>(null);
  const [blockMessage, setBlockMessage] = useState<string | null>(null);
  const [, navigate] = useLocation();
  const [form, setForm] = useState<GeneratePreviewRequestDto>({
    startDate: today,
    endDate: addDays(today, 29),
    locationId: undefined,
    groupId: undefined,
    mode: 'ALL_GROUPS',
    includeRestDays: false,
    regenerateMode: 'SKIP_EXISTING',
  });

  const { preview, confirm } = usePlanningMutations(() => { setStep('done'); });

  // Filtros del detalle de conflictos: por grupo (clic en la tabla de desglose) y por
  // tipo (chips). Se combinan (AND) cuando ambos están activos.
  const [conflictGroupFilter, setConflictGroupFilter] = useState<number | null>(null);
  const [conflictTypeFilter, setConflictTypeFilter] = useState<string | null>(null);

  const isStartDateInvalid = !form.startDate || form.startDate < today;
  const isEndDateInvalid = !form.endDate || (form.startDate && form.endDate < form.startDate);
  const isFormInvalid = isStartDateInvalid || isEndDateInvalid
    || (form.mode === 'BY_GROUP' && !form.groupId)
    || (form.mode === 'BY_LOCATION' && !form.locationId);

  const handlePreview = () => {
    setConflictGroupFilter(null);
    setConflictTypeFilter(null);
    preview.mutate(form, {
      onSuccess: (r) => {
        if (r.status === 'success') { setPreviewData(r.data); setStep('preview'); }
        // apiFetch no rechaza la promesa en un error HTTP: sin esto la vista previa fallaba sin avisar.
        else setBlockMessage(r.error.message);
      },
    });
  };

  const handleConfirm = () => {
    confirm.mutate(form);
  };

  const handleClose = () => {
    setStep('form');
    setPreviewData(null);
    setConflictGroupFilter(null);
    setConflictTypeFilter(null);
    onClose();
  };

  const isBusy = preview.isPending || confirm.isPending;

  const guard = useDirtyCloseGuard(open, handleClose);
  return (
    <>
    <Dialog open={open} onOpenChange={v => !v && !isBusy && guard.requestClose()}>
      <DialogContent {...guard.dirtyProps}
        className="max-w-lg"
        onEscapeKeyDown={e => isBusy && e.preventDefault()}
        onInteractOutside={e => isBusy && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Generar planificación automática</DialogTitle>
          <DialogDescription>Genera la planificación de turnos de guardias de forma automática.</DialogDescription>
        </DialogHeader>

        {/* Paso 1: formulario */}
        {step === 'form' && (
          <div className="space-y-4 py-2">
            <GuardReadinessPanel targetDate={form.startDate} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Modo</Label>
                <select
                  className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
                  value={form.mode}
                  onChange={e => {
                    const mode = e.target.value as GeneratePreviewRequestDto['mode'];
                    setForm(f => ({
                      ...f,
                      mode,
                      groupId: mode !== 'BY_GROUP' ? undefined : f.groupId,
                      locationId: mode !== 'BY_LOCATION' ? undefined : f.locationId,
                    }));
                  }}
                >
                  <option value="BY_GROUP">Por grupo</option>
                  <option value="ALL_GROUPS">Todos los grupos</option>
                  <option value="BY_LOCATION">Por ubicación</option>
                </select>
              </div>
              <div>
                <Label className="text-xs">Regenerar</Label>
                <select
                  className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
                  value={form.regenerateMode}
                  onChange={e => setForm(f => ({ ...f, regenerateMode: e.target.value as GeneratePreviewRequestDto['regenerateMode'] }))}
                >
                  <option value="SKIP_EXISTING">Omitir existentes</option>
                  <option value="CANCEL_AND_RECREATE">Cancelar y recrear</option>
                </select>
              </div>
            </div>

            {(form.mode === 'BY_GROUP') && (
              <div>
                <Label className="text-xs">Grupo *</Label>
                <select
                  className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
                  value={form.groupId ?? ''}
                  onChange={e => setForm(f => ({ ...f, groupId: Number(e.target.value) || undefined }))}
                >
                  <option value="">Seleccionar grupo…</option>
                  {/* Solo grupos activos: generar turnos para un grupo inactivo no tiene sentido
                      (a diferencia del filtro "Por ubicación" más abajo, que sí debe poder
                      mostrar grupos inactivos para revisar turnos históricos). */}
                  {groups.filter(g => g.isActive).map(g => <option key={g.groupId} value={g.groupId}>{g.name}</option>)}
                </select>
              </div>
            )}

            {form.mode === 'BY_LOCATION' && (
              <div>
                <Label className="text-xs">Ubicación *</Label>
                <select
                  className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
                  value={form.locationId ?? ''}
                  onChange={e => setForm(f => ({ ...f, locationId: Number(e.target.value) || undefined }))}
                >
                  <option value="">Seleccionar ubicación…</option>
                  {locations.map(l => (
                    <option key={l.locationId} value={l.locationId}>
                      {l.locationCode ? `${l.locationCode} — ` : ''}{l.locationName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Desde *</Label>
                <Input
                  type="date"
                  min={today}
                  value={form.startDate}
                  onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))}
                />
                {isStartDateInvalid && form.startDate && (
                  <p className="text-xs text-destructive mt-1">La fecha no puede ser anterior a hoy.</p>
                )}
              </div>
              <div>
                <Label className="text-xs">Hasta *</Label>
                <Input
                  type="date"
                  min={form.startDate || today}
                  value={form.endDate}
                  onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))}
                />
                {isEndDateInvalid && form.endDate && (
                  <p className="text-xs text-destructive mt-1">No puede ser anterior a la fecha de inicio.</p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <Label className="text-xs">Incluir días libres en vista previa</Label>
              <Switch
                checked={form.includeRestDays}
                onCheckedChange={v => setForm(f => ({ ...f, includeRestDays: v }))}
              />
            </div>
          </div>
        )}

        {/* Paso 2: preview */}
        {step === 'preview' && previewData && (
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <Stat label="A generar" value={previewData.totalToGenerate} color="blue" />
              <Stat label="Omitidos" value={previewData.willSkip} color="yellow" />
              <Stat label="Conflictos" value={previewData.conflicts} color="red" />
            </div>

            {/* Desglose por grupo: evita tener que revisar la lista completa a mano para
                saber qué grupo aportó cuántos turnos, sobre todo en modo "Todos los grupos".
                Clic en una fila filtra el detalle de conflictos a ese grupo. */}
            <GroupBreakdownTable
              items={previewData.items}
              selectedGroupId={conflictGroupFilter}
              onSelectGroup={id => setConflictGroupFilter(prev => prev === id ? null : id)}
            />

            {previewData.conflicts > 0 && (() => {
              const allConflicts = previewData.items.filter(i => i.hasConflict);
              const typeCounts = new Map<string, number>();
              for (const c of allConflicts) {
                const key = MAIN_CONFLICT_TYPES.includes(c.conflictType ?? '') ? c.conflictType! : 'OTHER';
                typeCounts.set(key, (typeCounts.get(key) ?? 0) + 1);
              }
              const filtered = allConflicts.filter(i =>
                (!conflictGroupFilter || i.groupId === conflictGroupFilter) &&
                (!conflictTypeFilter || (conflictTypeFilter === 'OTHER'
                  ? !MAIN_CONFLICT_TYPES.includes(i.conflictType ?? '')
                  : i.conflictType === conflictTypeFilter))
              );
              const hasActiveFilter = conflictGroupFilter !== null || conflictTypeFilter !== null;

              return (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from(typeCounts.entries()).map(([type, count]) => (
                      <button
                        key={type}
                        onClick={() => setConflictTypeFilter(prev => prev === type ? null : type)}
                        className={`text-xs px-2 py-1 rounded-full border transition-colors ${
                          conflictTypeFilter === type
                            ? 'bg-destructive text-destructive-foreground border-destructive'
                            : 'bg-background text-muted-foreground border-border hover:border-destructive/40'
                        }`}
                      >
                        {CONFLICT_TYPE_LABELS[type] ?? 'Otros'} ({count})
                      </button>
                    ))}
                  </div>

                  <div className="scrollbar-subtle space-y-1 text-xs max-h-[min(12rem,60dvh)] overflow-y-auto border rounded p-2 bg-muted/30">
                    <div className="flex items-center justify-between mb-1">
                      <p className="font-semibold text-muted-foreground">
                        Detalle de conflictos {hasActiveFilter && `(${filtered.length} de ${allConflicts.length})`}
                      </p>
                      {hasActiveFilter && (
                        <button
                          className="text-xs text-primary hover:underline"
                          onClick={() => { setConflictGroupFilter(null); setConflictTypeFilter(null); }}
                        >
                          Ver todos ✕
                        </button>
                      )}
                    </div>
                    {filtered.slice(0, 30).map((item, idx) => (
                      <div key={idx} className="text-destructive">
                        <span className="font-medium">{item.workDate}</span> — {item.employeeFullName} [{item.groupName}]: [{CONFLICT_TYPE_LABELS[item.conflictType ?? ''] ?? item.conflictType}] {item.conflictMessage}
                      </div>
                    ))}
                    {filtered.length > 30 && (
                      <p className="text-muted-foreground">…y {filtered.length - 30} más</p>
                    )}
                  </div>
                </div>
              );
            })()}

            <p className="text-xs text-muted-foreground">
              Se guardarán <strong>{previewData.totalToGenerate}</strong> turnos válidos.
              {previewData.willSkip > 0 && ` Se omitirán ${previewData.willSkip} ya existentes.`}
            </p>
          </div>
        )}

        {/* Paso 3: done */}
        {step === 'done' && (
          <div className="py-4 text-center">
            <CheckCircle2 className="h-10 w-10 text-success mx-auto mb-2" />
            <p className="font-medium">Generación confirmada</p>
            <p className="text-sm text-muted-foreground">El cronograma ha sido actualizado.</p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isBusy}>
            {step === 'done' ? 'Cerrar' : 'Cancelar'}
          </Button>
          {step === 'form' && (
            <Button
              onClick={handlePreview}
              disabled={preview.isPending || isFormInvalid}
            >
              {preview.isPending && <RefreshCw className="h-4 w-4 mr-2 animate-spin" />}
              {preview.isPending ? 'Calculando…' : 'Vista previa'}
            </Button>
          )}
          {step === 'preview' && (
            <Button
              onClick={handleConfirm}
              disabled={confirm.isPending || previewData?.totalToGenerate === 0}
            >
              {confirm.isPending && <RefreshCw className="h-4 w-4 mr-2 animate-spin" />}
              {confirm.isPending ? 'Guardando…' : `Confirmar ${previewData?.totalToGenerate ?? 0} turnos`}
            </Button>
          )}
        </DialogFooter>
      <AlertDialog open={blockMessage !== null} onOpenChange={v => { if (!v) setBlockMessage(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>No se puede generar la planificación</AlertDialogTitle>
            <AlertDialogDescription>{blockMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cerrar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setBlockMessage(null); handleClose(); navigate('/guards/location-rotation'); }}>
              Ir a Periodos y Asignación de Ubicaciones
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      </DialogContent>
    </Dialog>
    <UnsavedChangesDialog open={guard.confirmOpen} onClose={guard.closeConfirm} onConfirmExit={guard.confirmExit} />
    </>
  );
}

// ─── Componente: dialog de cancelación masiva por grupo + rango ──────────────

function CancelRangeDialog({
  open, onClose, groups,
}: {
  open: boolean;
  onClose: () => void;
  groups: { groupId: number; name: string }[];
}) {
  const today = todayStr();
  const [groupId, setGroupId] = useState<number | 'ALL' | ''>('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(addDays(today, 6));
  const [notes, setNotes] = useState('');
  const [confirming, setConfirming] = useState(false);

  const { cancelRange } = usePlanningMutations(() => {
    setConfirming(false);
    setGroupId('');
    setNotes('');
    onClose();
  });

  const cancelRangeError = dateRangeError(startDate, endDate);
  const isInvalid = groupId === '' || !startDate || !endDate || !!cancelRangeError;
  const isAllGroups = groupId === 'ALL';

  const handleClose = () => {
    setConfirming(false);
    onClose();
  };

  const guard2 = useDirtyCloseGuard(open, handleClose);
  return (
    <>
    <Dialog open={open} onOpenChange={v => !v && guard2.requestClose()}>
      <DialogContent {...guard2.dirtyProps} className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Cancelar planificación</DialogTitle>
          <DialogDescription>Confirma la cancelación de esta planificación de turnos.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <p className="text-xs text-muted-foreground">
            Cancela (no borra) todos los turnos activos del grupo en el rango de fechas indicado.
            Las fechas canceladas quedan libres para volver a planificarse.
          </p>
          <div>
            <Label className="text-xs">Grupo *</Label>
            <select
              className="w-full h-9 border rounded-md px-3 text-sm bg-card mt-1"
              value={groupId}
              onChange={e => setGroupId(
                e.target.value === '' ? '' : e.target.value === 'ALL' ? 'ALL' : Number(e.target.value)
              )}
            >
              <option value="">Seleccione un grupo…</option>
              <option value="ALL">Todos los grupos</option>
              {groups.map(g => (
                <option key={g.groupId} value={g.groupId}>{g.name}</option>
              ))}
            </select>
          </div>
          {isAllGroups && (
            <p className="text-xs text-destructive font-medium">
              Se cancelarán los turnos activos de TODOS los grupos en el rango indicado, no solo uno.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-xs">Desde *</Label>
              <Input type="date" className="mt-1" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs">Hasta *</Label>
              <Input type="date" className="mt-1" value={endDate} min={startDate || undefined} onChange={e => setEndDate(e.target.value)} />
            </div>
          </div>
          {cancelRangeError && <p className="text-xs text-destructive">{cancelRangeError}</p>}
          <div>
            <Label className="text-xs">Motivo (opcional)</Label>
            <Input className="mt-1" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Ej: cambio de cobertura" />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={cancelRange.isPending}>Cancelar</Button>
          {confirming ? (
            <Button
              variant="destructive"
              disabled={cancelRange.isPending}
              onClick={() => groupId !== '' && cancelRange.mutate({
                groupId: groupId === 'ALL' ? null : groupId,
                startDate, endDate, notes: notes || undefined,
              })}
            >
              {cancelRange.isPending ? 'Cancelando…' : 'Confirmar cancelación'}
            </Button>
          ) : (
            <Button variant="destructive" disabled={isInvalid} onClick={() => setConfirming(true)}>
              Continuar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <UnsavedChangesDialog open={guard2.confirmOpen} onClose={guard2.closeConfirm} onConfirmExit={guard2.confirmExit} />
    </>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: 'blue' | 'yellow' | 'red' | 'green' }) {
  const colors = {
    blue: 'bg-primary/10 text-primary',
    yellow: 'bg-warning/10 text-warning',
    red: 'bg-destructive/10 text-destructive',
    green: 'bg-success/10 text-success',
  };
  return (
    <div className={`rounded p-2 ${colors[color]}`}>
      <div className="text-xl font-bold">{value}</div>
      <div className="text-muted-foreground">{label}</div>
    </div>
  );
}

// Conflictos "principales" con su propio filtro; el resto (ej. reglas especiales) se
// agrupa bajo "Otros" para no saturar la barra de chips con tipos poco frecuentes.
const MAIN_CONFLICT_TYPES = ['GROUP_OVERLAP', 'DOUBLE_SHIFT', 'MISSING_LOCATION', 'PERMISSION_CONFLICT', 'VACATION_CONFLICT', 'OVERLAP'];
const CONFLICT_TYPE_LABELS: Record<string, string> = {
  GROUP_OVERLAP: 'Grupos cruzados',
  DOUBLE_SHIFT: 'Doble turno',
  MISSING_LOCATION: 'Sin ubicación',
  PERMISSION_CONFLICT: 'Permisos',
  VACATION_CONFLICT: 'Vacaciones',
  OVERLAP: 'Solapamiento',
  SPECIAL_RULE_OVERRIDE: 'Regla especial',
  INACTIVE_EMPLOYEE: 'Empleado inactivo',
  REST_HOURS: 'Descanso insuficiente',
  OTHER: 'Otros',
};

// Agrupa los items de la vista previa por grupo para mostrar cuántos turnos se generan,
// omiten o tienen conflicto por cada uno — sin esto había que revisar la lista completa a
// mano para saber si un grupo en particular quedó cubierto (sobre todo en "Todos los grupos").
// Las filas son clickeables para filtrar el detalle de conflictos a un grupo específico.
function GroupBreakdownTable({
  items, selectedGroupId, onSelectGroup,
}: {
  items: GeneratePreviewResponseDto['items'];
  selectedGroupId: number | null;
  onSelectGroup: (groupId: number) => void;
}) {
  const byGroup = new Map<number, { groupId: number; groupName: string; generar: number; omitidos: number; conflictos: number }>();
  for (const item of items) {
    if (!byGroup.has(item.groupId)) {
      byGroup.set(item.groupId, { groupId: item.groupId, groupName: item.groupName, generar: 0, omitidos: 0, conflictos: 0 });
    }
    const row = byGroup.get(item.groupId)!;
    if (item.hasConflict) row.conflictos++;
    else if (item.willSkip) row.omitidos++;
    else if (item.isValid && !item.isRestDay) row.generar++;
  }

  const rows = Array.from(byGroup.values()).sort((a, b) => a.groupName.localeCompare(b.groupName));
  if (rows.length <= 1) return null;

  return (
    <div className="rounded-md border overflow-hidden">
      <table data-mobile="scroll" className="w-full text-xs">
        <thead className="bg-muted/50">
          <tr>
            <th className="text-left px-2 py-1 font-medium">Grupo</th>
            <th className="text-right px-2 py-1 font-medium">Se generan</th>
            <th className="text-right px-2 py-1 font-medium">Omitidos</th>
            <th className="text-right px-2 py-1 font-medium">Conflictos</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr
              key={r.groupName}
              onClick={() => r.conflictos > 0 && onSelectGroup(r.groupId)}
              className={`border-t ${r.conflictos > 0 ? 'cursor-pointer hover:bg-muted/50' : ''} ${
                selectedGroupId === r.groupId ? 'bg-destructive/10' : ''
              }`}
            >
              <td className="px-2 py-1">{r.groupName}</td>
              <td className="text-right px-2 py-1 text-primary font-medium">{r.generar}</td>
              <td className="text-right px-2 py-1 text-warning">{r.omitidos}</td>
              <td className="text-right px-2 py-1 text-destructive">{r.conflictos}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function GuardShiftPlanningPage() {
  const today = todayStr();
  const currentWeekStart = startOfWeek(today);

  // Una semana ya pasada nunca queda con turnos en estado "Planificado" (el cruce de
  // asistencia los mueve a Completado/Ausente) — filtrar por Planificado por defecto en
  // una semana pasada mostraba el tablero vacío aunque sí hubiera datos. Semana actual o
  // futura sigue arrancando en Planificado, que es lo operativamente relevante.
  const defaultStatusForRange = (endDate: string) => (endDate < today ? undefined : 'PLANNED');

  const [boardFilter, setBoardFilter] = useState<ScheduleBoardFilterDto>({
    startDate: currentWeekStart,
    endDate: addDays(currentWeekStart, 6),
    viewMode: 'BY_LOCATION',
    status: defaultStatusForRange(addDays(currentWeekStart, 6)),
  });

  // Navegación semanal (domingo a sábado) — solo para "Por ubicación", que muestra siempre
  // 7 columnas fijas sin scroll horizontal.
  const goToWeek = (offsetWeeks: number) => {
    setBoardFilter(f => {
      const newStart = addDays(f.startDate, 7 * offsetWeeks);
      const newEnd = addDays(newStart, 6);
      return { ...f, startDate: newStart, endDate: newEnd, status: defaultStatusForRange(newEnd) };
    });
  };
  const goToWeekOf = (dateStr: string) => {
    const weekStart = startOfWeek(dateStr);
    const weekEnd = addDays(weekStart, 6);
    setBoardFilter(f => ({ ...f, startDate: weekStart, endDate: weekEnd, status: defaultStatusForRange(weekEnd) }));
  };

  // "Por guardia" usa su propio rango de fechas libre (independiente de la semana de "Por
  // ubicación") — un guardia se suele revisar en un rango más largo, no solo una semana.
  const [guardDateRange, setGuardDateRange] = useState({
    startDate: currentWeekStart,
    endDate: addDays(currentWeekStart, 13),
  });

  const [showGenDialog,    setShowGenDialog]    = useState(false);
  const [showManualDialog, setShowManualDialog] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [selectedPlanningId, setSelectedPlanningId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState('cronograma');

  const guardRangeError = dateRangeError(guardDateRange.startDate, guardDateRange.endDate);

  const { data: boardResp, isLoading: boardLoading, isFetching: boardFetching, refetch } = useScheduleBoard(boardFilter);
  // Grupo/Ubicación/Estado/Turno se comparten con "Por ubicación" (boardFilter) para que
  // "Por guardia" y "Conflictos" no muestren datos fuera de lo que el usuario filtró — pero
  // el rango de fechas es propio de esta pestaña (guardDateRange), no la semana de boardFilter.
  const { data: calendarResp, isLoading: calLoading, isFetching: calFetching, refetch: refetchCalendar } = useGuardCalendar(
    {
      startDate: guardDateRange.startDate,
      endDate: guardDateRange.endDate,
      groupId: boardFilter.groupId,
      locationId: boardFilter.locationId,
      status: boardFilter.status,
    },
    !guardRangeError
  );
  const { data: groupsResp } = useGuardRotationGroups();
  const { data: locationsResp } = useGuardLocationsAssignable();

  const board = boardResp?.status === 'success' ? boardResp.data : null;
  // El backend de /calendar incluye canceladas (necesarias en algún momento para depurar
  // datos) y no filtra por scheduleCode — ambos se resuelven aquí en cliente.
  const calendarItems = calendarResp?.status === 'success' ? calendarResp.data : [];
  // "Por guardia" debe alinearse con "Por ubicación": esa vista nunca muestra turnos
  // cancelados, así que el cronograma por guardia tampoco.
  const items = calendarItems
    .filter(i => i.status !== 'CANCELLED')
    .filter(i => !boardFilter.scheduleCode || i.scheduleCode === boardFilter.scheduleCode);
  const groups = groupsResp?.status === 'success' ? groupsResp.data : [];
  const locations = locationsResp?.status === 'success' ? locationsResp.data : [];

  // Un turno cancelado ya está resuelto — no es un conflicto que requiera atención, así que
  // no cuenta aquí (antes se incluía por error).
  const conflicts = calendarItems.filter(
    i => i.status !== 'CANCELLED' && (i.hasPermissionConflict || i.hasVacationConflict || i.hasValidationWarning)
  );
  const isLoading = boardLoading || calLoading;
  const isRefreshing = boardFetching || calFetching;

  return (
    <div className="p-6 space-y-4">

      {/* Pre-requisitos de configuración: se revisan al abrir "Generar turnos", no aquí
          (ocupaba espacio permanente en la pantalla incluso cuando ya no hacía falta). */}

      {/* Cabecera */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-3">
          <Calendar className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Planificación de Turnos</h1>
        </div>
        <div className="flex gap-2 flex-wrap">
          <RowAction action="refresh" spinning={isRefreshing} onClick={() => { refetch(); refetchCalendar(); }} disabled={isRefreshing} />
          <Button variant="outline" size="sm" onClick={() => setShowManualDialog(true)}>
            <UserPlus className="h-4 w-4 mr-2" />
            Asignar guardia
          </Button>
          <Button size="sm" onClick={() => setShowGenDialog(true)}>
            <Zap className="h-4 w-4 mr-2" />
            Generar turnos
          </Button>
          <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setShowCancelDialog(true)}>
            <X className="h-4 w-4 mr-2" />
            Cancelar planificación
          </Button>
        </div>
      </div>

      {/* Filtros */}
      <Card>
        <CardContent className="pt-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div>
              <Label className="text-xs">Ubicación</Label>
              <select
                className="h-9 border rounded-md px-3 text-sm bg-card"
                value={boardFilter.locationId ?? ''}
                onChange={e => setBoardFilter(f => ({ ...f, locationId: Number(e.target.value) || undefined }))}
              >
                <option value="">Todas</option>
                {locations.map(l => <option key={l.locationId} value={l.locationId}>{l.locationName}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs">Grupo</Label>
              <select
                className="h-9 border rounded-md px-3 text-sm bg-card"
                value={boardFilter.groupId ?? ''}
                onChange={e => setBoardFilter(f => ({ ...f, groupId: Number(e.target.value) || undefined }))}
              >
                <option value="">Todos</option>
                {groups.map(g => <option key={g.groupId} value={g.groupId}>{g.name}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs">Turno</Label>
              <select
                className="h-9 border rounded-md px-3 text-sm bg-card"
                value={boardFilter.scheduleCode ?? ''}
                onChange={e => setBoardFilter(f => ({ ...f, scheduleCode: e.target.value || undefined }))}
              >
                <option value="">Todos</option>
                <option value="M">Mañana</option>
                <option value="T">Tarde</option>
                <option value="N">Noche</option>
              </select>
            </div>
            <div>
              <Label className="text-xs">Estado</Label>
              <select
                className="h-9 border rounded-md px-3 text-sm bg-card"
                value={boardFilter.status ?? ''}
                onChange={e => setBoardFilter(f => ({ ...f, status: e.target.value || undefined }))}
              >
                <option value="">Todos</option>
                <option value="PLANNED">Planificado</option>
                <option value="COMPLETED">Completado</option>
                <option value="ABSENT">Ausente</option>
                <option value="COVERED_BY_LEAVE">Cubierto por novedad</option>
                <option value="REPLACED">Reemplazado</option>
                <option value="CANCELLED">Cancelado</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="cronograma">
            <MapPin className="h-3.5 w-3.5 mr-1.5" />
            Por ubicación
          </TabsTrigger>
          <TabsTrigger value="guardias">
            <Users className="h-3.5 w-3.5 mr-1.5" />
            Por guardia
          </TabsTrigger>
          <TabsTrigger value="conflictos">
            <AlertTriangle className="h-3.5 w-3.5 mr-1.5" />
            Conflictos
            {conflicts.length > 0 && (
              <Badge variant="destructive" className="ml-1.5 text-xs px-1">{conflicts.length}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* ── Cronograma por turno / ubicación ── */}
        <TabsContent value="cronograma">
          <Card>
            <CardHeader className="pb-2 space-y-3">
              <CardTitle className="text-base flex items-center gap-2">
                Cronograma por turno y ubicación
                {isLoading && <RefreshCw className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
              </CardTitle>
              <WeekNavigator
                startDate={boardFilter.startDate}
                endDate={boardFilter.endDate}
                isCurrentWeek={boardFilter.startDate === currentWeekStart}
                onPrev={() => goToWeek(-1)}
                onNext={() => goToWeek(1)}
                onToday={() => goToWeekOf(today)}
                onPickDate={goToWeekOf}
              />
            </CardHeader>
            <CardContent className="p-0">
              {!board || board.rows.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  {isLoading ? 'Cargando cronograma…' : 'No hay planificaciones en el rango seleccionado.'}
                </p>
              ) : (
                <ShiftBoard board={board} onCellClick={setSelectedPlanningId} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Cronograma por guardia ── */}
        <TabsContent value="guardias">
          <Card>
            <CardHeader className="space-y-3">
              <CardTitle className="text-base flex items-center gap-2">
                Cronograma por guardia
                {calLoading && <RefreshCw className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
              </CardTitle>
              <div className="flex items-end gap-3 flex-wrap">
                <div>
                  <Label className="text-xs">Desde</Label>
                  <Input
                    type="date" className="w-36 h-8 mt-1"
                    max={guardDateRange.endDate || undefined}
                    value={guardDateRange.startDate}
                    onChange={e => setGuardDateRange(r => ({ ...r, startDate: e.target.value }))}
                  />
                </div>
                <div>
                  <Label className="text-xs">Hasta</Label>
                  <Input
                    type="date" className="w-36 h-8 mt-1"
                    value={guardDateRange.endDate}
                    min={guardDateRange.startDate}
                    onChange={e => {
                      const newEnd = e.target.value;
                      setGuardDateRange(r => ({ ...r, endDate: newEnd }));
                      // "Por guardia" tiene su propio rango de fechas, independiente de la
                      // navegación semanal de "Por ubicación" — sin esto, el filtro de Estado
                      // se quedaba en "Planificado" al elegir un rango pasado aquí, y solo se
                      // veían los turnos viejos si el usuario cambiaba el filtro a mano.
                      setBoardFilter(f => ({ ...f, status: defaultStatusForRange(newEnd) }));
                    }}
                  />
                  {guardRangeError && (
                    <p role="alert" className="text-xs text-destructive mt-1">{guardRangeError}</p>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              {items.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  {calLoading ? 'Cargando…' : 'No hay turnos en el rango seleccionado.'}
                </p>
              ) : (
                <GuardCronograma items={items} onCellClick={setSelectedPlanningId} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Conflictos ── */}
        <TabsContent value="conflictos">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Registros con conflicto o cancelados</CardTitle>
            </CardHeader>
            <CardContent>
              {conflicts.length === 0 ? (
                <div className="flex items-center gap-2 py-6 justify-center text-muted-foreground text-sm">
                  <CheckCircle2 className="h-5 w-5 text-success" />
                  Sin conflictos en el rango seleccionado.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Guardia</TableHead>
                      <TableHead>Ubicación</TableHead>
                      <TableHead>Turno</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Alertas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {conflicts.map(item => (
                      <TableRow
                        key={item.planningId}
                        className="cursor-pointer hover:bg-muted/40"
                        onClick={() => setSelectedPlanningId(item.planningId)}
                      >
                        <TableCell className="font-mono text-xs">{item.workDate}</TableCell>
                        <TableCell className="text-sm">{item.employeeFullName}</TableCell>
                        <TableCell className="text-xs">{item.locationName}</TableCell>
                        <TableCell className="text-xs">{item.scheduleDescription}</TableCell>
                        <TableCell>
                          <Badge variant={STATUS_BADGE_VARIANT[item.status] ?? 'outline'}>
                            {STATUS_LABEL[item.status] ?? item.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1 flex-wrap">
                            {item.hasPermissionConflict && <Badge variant="destructive" className="text-xs px-1">Permiso</Badge>}
                            {item.hasVacationConflict && <Badge variant="destructive" className="text-xs px-1">Vacación</Badge>}
                            {item.hasValidationWarning && <Badge variant="outline" className="text-xs px-1 border-warning/50 text-warning">Alerta</Badge>}
                            {item.hasReplacement && <Badge variant="secondary" className="text-xs px-1">Reemplazo</Badge>}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog generación */}
      <GenerateDialog
        open={showGenDialog}
        onClose={() => setShowGenDialog(false)}
        groups={groups}
        locations={locations}
      />

      {/* Dialog cancelación masiva */}
      <CancelRangeDialog
        open={showCancelDialog}
        onClose={() => setShowCancelDialog(false)}
        groups={groups}
      />

      <ManualShiftAssignDialog
        open={showManualDialog}
        onClose={() => setShowManualDialog(false)}
        preselectedDate={boardFilter.startDate}
      />

      {/* Panel de detalle */}
      <PlanningDetailPanel
        planningId={selectedPlanningId}
        onClose={() => setSelectedPlanningId(null)}
      />
    </div>
  );
}

// ─── Subcomponente: cronograma por guardia ────────────────────────────────────

const GUARD_SHIFT_CHIP: Record<string, { label: string; title: string; cls: string }> = {
  M: { label: 'M', title: 'Mañana',  cls: 'bg-warning/10 text-warning border-warning/40' },
  T: { label: 'T', title: 'Tarde',   cls: 'bg-warning/10 text-warning border-warning/40' },
  N: { label: 'N', title: 'Noche',   cls: 'bg-primary/10 text-primary border-primary/40' },
};
const GUARD_LIBRE_CHIP = { label: 'L', title: 'Libre', cls: 'bg-muted text-muted-foreground border-border' };

function ShiftChip({ code }: { code: string | null | undefined }) {
  const chip = code ? (GUARD_SHIFT_CHIP[code] ?? { label: code.substring(0, 1), title: code, cls: 'bg-muted text-foreground border-border' }) : GUARD_LIBRE_CHIP;
  return (
    <span
      title={chip.title}
      className={`inline-flex items-center justify-center w-5 h-5 rounded text-xs font-bold border ${chip.cls}`}
    >
      {chip.label}
    </span>
  );
}

function GuardCronograma({
  items,
  onCellClick,
}: {
  items: import('@/types/guards').GuardShiftCalendarItemDto[];
  onCellClick: (planningId: number) => void;
}) {
  const empMap = new Map<number, { fullName: string; shortName: string; shifts: Map<string, import('@/types/guards').GuardShiftCalendarItemDto> }>();

  for (const item of items) {
    if (!empMap.has(item.employeeId)) {
      empMap.set(item.employeeId, { fullName: item.employeeFullName, shortName: item.employeeShortName, shifts: new Map() });
    }
    empMap.get(item.employeeId)!.shifts.set(item.workDate, item);
  }

  const datesSet: Record<string, true> = {};
  for (const i of items) datesSet[i.workDate] = true;
  const dates = Object.keys(datesSet).sort();

  return (
    <div>
      {/* Leyenda */}
      <div className="flex items-center gap-3 px-3 py-2 border-b text-xs text-muted-foreground">
        <span className="font-semibold text-foreground/70">Leyenda:</span>
        {Object.entries(GUARD_SHIFT_CHIP).map(([, chip]) => (
          <span key={chip.title} className="flex items-center gap-1">
            <span className={`inline-flex items-center justify-center w-4 h-4 rounded text-xs font-bold border ${chip.cls}`}>{chip.label}</span>
            {chip.title}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span className={`inline-flex items-center justify-center w-4 h-4 rounded text-xs font-bold border ${GUARD_LIBRE_CHIP.cls}`}>{GUARD_LIBRE_CHIP.label}</span>
          Libre / sin turno
        </span>
      </div>

      <table data-mobile="scroll" className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-muted/60">
            <th className="border px-3 py-2 text-left sticky left-0 bg-muted z-10 min-w-[190px]">Guardia</th>
            {dates.map(d => (
              <th key={d} className="border px-1 py-2 text-center min-w-[44px] font-medium whitespace-nowrap">
                <div>{fmtDayName(d)}</div>
                <div className="font-normal text-muted-foreground">{fmtDate(d)}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from(empMap.entries()).map(([empId, { fullName, shortName, shifts }]) => (
            <tr key={empId} className="hover:bg-muted/20">
              <td
                className="border px-3 py-1.5 sticky left-0 bg-background z-10 font-medium text-xs truncate max-w-[190px]"
                title={fullName}
              >
                {displayGuardName(fullName, shortName, 24)}
              </td>
              {dates.map(d => {
                const shift = shifts.get(d);
                return (
                  <td
                    key={d}
                    className="border px-1 py-1.5 text-center cursor-pointer hover:bg-muted/30 transition-colors"
                    onClick={() => shift && onCellClick(shift.planningId)}
                    title={shift ? `${shift.employeeFullName} — ${shift.scheduleDescription} — ${shift.locationName}` : 'Sin turno'}
                  >
                    <ShiftChip code={shift?.scheduleCode} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
