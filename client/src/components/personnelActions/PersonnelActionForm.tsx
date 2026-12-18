// src/components/personnelActions/PersonnelActionForm.tsx
import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { DB_FIELD_LIMITS } from '@/features/dbFieldLimits';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { EmployeeCombobox } from '@/components/ui/EmployeeCombobox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Loader2, Save, FileText, Eye, Download, AlertCircle, CheckCircle2, ArrowLeft, ArrowRight, CornerDownRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { dateRangeError } from '@/lib/dateRangeValidation';
import { usePersonnelActionLookups } from '@/hooks/personnelActions/usePersonnelActionLookups';
import { EmpleadosAPI, SalaryHistoryAPI /*, DepartmentAuthoritiesAPI */ } from '@/lib/api';
import { useRefTypesByCategory } from '@/hooks/useRefTypes';
import { useEmployeeActiveRegimes } from '@/hooks/personnelActions/useEmployeeActiveRegimes';
import { REF_TYPE_CATEGORIES } from '@/features/refTypeCategories';
import { PersonSearchCombobox } from './PersonSearchCombobox';
import { AttendanceRangeFields } from './AttendanceRangeFields';
import { DEFAULT_WEEKDAYS } from '@/lib/attendanceControlFormat';
import { DepartmentSelect } from '@/components/departments/DepartmentSelect';
import { JobSelect } from '@/components/ui/JobSelect';
import { PersonnelActionsAPI } from '@/lib/api/services/contracts';
import type { PersonnelActionTypeDto } from '@/lib/api/services/contracts';
import type { PersonDto } from '@/lib/api';
// import type { DepartmentAuthorityDto } from '@/lib/api/services/departmentAuthorities';
import type {
  CreatePersonnelActionRequest,
  PersonnelActionDetail,
} from '@/types/personnel-actions';
import { todayEcuador } from "@/lib/clock";

function formatDateDisplay(isoDate: string): string {
  const d = isoDate.slice(0, 10);
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

function mapActionTypeToCheckbox(name?: string): string | null {
  if (!name) return null;
  const n = name.toUpperCase();
  if (n.includes('INGRESO') && !n.includes('REIN')) return 'CB_INGRESO';
  if (n.includes('REINGRESO'))  return 'CB_REINGRESO';
  if (n.includes('REINTEGRO'))  return 'CB_REINTEGRO';
  if (n.includes('RESTITU'))    return 'CB_RESTITUCION';
  if (n.includes('ASCENSO'))    return 'CB_ASCENSO';
  if (n.includes('TRASLADO'))   return 'CB_TRASLADO';
  if (n.includes('TRASPASO'))   return 'CB_TRASPASO';
  if (n.includes('CAMBIO'))     return 'CB_CAMBIO_ADMIN';
  if (n.includes('INTERCAMBIO'))return 'CB_INTERCAMBIO';
  if (n.includes('LICENCIA'))   return 'CB_LICENCIA';
  if (n.includes('COMISI'))     return 'CB_COMISION';
  if (n.includes('SANCI'))      return 'CB_SANCIONES';
  if (n.includes('INCREMENTO')) return 'CB_INCREMENTO_RMU';
  if (n.includes('RECATEGORI') || n.includes('REVISI')) return 'CB_REVISION_CLASI';
  if (n.includes('SUBROGACI'))  return 'CB_SUBROGACION';
  if (n.includes('ENCARGO'))    return 'CB_ENCARGO';
  if (n.includes('CESACI'))     return 'CB_CESACION';
  if (n.includes('DESTITUCI'))  return 'CB_DESTITUCION';
  if (n.includes('VACACI'))     return 'CB_VACACIONES';
  return 'CB_OTRO';
}

function base64ToBlob(base64: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: 'application/pdf' });
}

/** Valida el rango de horas de asistencia: ambas horas, hasta mayor que desde y al menos un día. */
function attendanceRangeError(values: {
  attendanceRangeEnabled?: boolean;
  attendanceTimeFrom?: string;
  attendanceTimeTo?: string;
  attendanceWeekdays?: string;
}): string {
  if (!values.attendanceRangeEnabled) return '';
  if (!values.attendanceTimeFrom || !values.attendanceTimeTo) return 'Indique la hora desde y la hora hasta.';
  if (values.attendanceTimeTo <= values.attendanceTimeFrom) return 'La hora hasta debe ser posterior a la hora desde.';
  if (!(values.attendanceWeekdays ?? '').includes('1')) return 'Seleccione al menos un día de la semana.';
  return '';
}

const schema = z.object({
  employeeId:   z.coerce.number().nonnegative(),
  actionTypeId: z.coerce.number().positive('Requerido'),
  actionNumber: z.string().max(50, 'No puede exceder 50 caracteres').optional(),
  actionDate:   z.string().min(1, 'La fecha de la acción es requerida'),
  effectiveDate: z.string().optional(),
  endDate:       z.string().optional(),
  originDepartmentId:   z.coerce.number().optional().nullable(),
  originJobId:          z.coerce.number().optional().nullable(),
  originBudgetCode:     z.string().max(50, 'No puede exceder 50 caracteres').optional(),
  originBudgetProgramCode: z.string().max(60, 'No puede exceder 60 caracteres').optional(),
  originInstitutionalProcess: z.coerce.number().optional().nullable(),
  originManagementLevel:      z.coerce.number().optional().nullable(),
  originWorkplace:            z.coerce.number().optional().nullable(),
  destinationDepartmentId: z.coerce.number().optional().nullable(),
  destinationJobId:        z.coerce.number().optional().nullable(),
  destinationBudgetCode:   z.string().max(50, 'No puede exceder 50 caracteres').optional(),
  destinationBudgetProgramCode: z.string().max(60, 'No puede exceder 60 caracteres').optional(),
  previousRmu: z.coerce.number().optional().nullable(),
  newRmu:      z.coerce.number().optional().nullable(),
  legalBasis:   z.string().max(500, 'No puede exceder 500 caracteres').optional(),
  reason:       z.string().max(2000, 'No puede exceder 2000 caracteres').optional(),
  observations: z.string().max(1000, 'No puede exceder 1000 caracteres').optional(),
  // Régimen laboral para nuevo ingreso
  employeeTypeId: z.coerce.number().optional().nullable(),
  // Régimen al que se aplica el movimiento o la salida (solo si la persona tiene más de un régimen activo)
  targetLaborRegimeRecordId: z.coerce.number().optional().nullable(),
  // Clasificación de la acción
  swornDeclaration:     z.boolean().default(false),
  possessionEnabled:    z.boolean().default(false),
  institutionalProcess: z.coerce.number().optional().nullable(),
  managementLevel:      z.coerce.number().optional().nullable(),
  workplace:            z.coerce.number().optional().nullable(),
  // Licencia: motivo (solo series que lo exigen) y bloque de comunicación electrónica / firma del servidor
  leaveReasonId:         z.coerce.number().optional().nullable(),
  notificationEnabled:   z.boolean().default(false),
  notificationDate:      z.string().optional(),
  notificationTime:      z.string().optional(),
  employeeSignatureDate: z.string().optional(),
  employeeSignatureTime: z.string().optional(),
  // Rango de horas y días de asistencia que cubre la acción (opcional)
  attendanceRangeEnabled: z.boolean().default(false),
  attendanceTimeFrom:     z.string().optional(),
  attendanceTimeTo:       z.string().optional(),
  attendanceWeekdays:     z.string().optional(),
  // Responsables del documento
  dthDirectorId:        z.coerce.number().optional().nullable(),
  authorityNominatorId: z.coerce.number().optional().nullable(),
  elaboratorId:         z.coerce.number().optional().nullable(),
  reviewerId:           z.coerce.number().optional().nullable(),
  registrarId:          z.coerce.number().optional().nullable(),
}).superRefine((values, ctx) => {
  if (!values.endDate?.startsWith('9999') && dateRangeError(values.effectiveDate, values.endDate)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endDate'],
      message: 'La fecha fin no puede ser anterior a la fecha de vigencia.',
    });
  }
  const rangeMessage = attendanceRangeError(values);
  if (rangeMessage) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['attendanceTimeTo'], message: rangeMessage });
  }
});

type FormValues = z.input<typeof schema>;

type Props = {
  defaultValues?: Partial<PersonnelActionDetail>;
  isEdit?: boolean;
  isBusy?: boolean;
  onSubmit: (data: CreatePersonnelActionRequest) => void;
  onCancel: () => void;
  onDirtyChange?: (isDirty: boolean) => void;
  /**
   * Fecha máxima permitida (YYYY-MM-DD) para actionDate/effectiveDate/endDate.
   * Usado únicamente por la pantalla de "Ingresar Histórico" para exigir que
   * las fechas sean anteriores a hoy — un registro histórico ya concluyó.
   * Sin este prop, el comportamiento de creación normal no cambia.
   */
  maxDate?: string;
  /**
   * Habilita editar "N° de Acción" (normalmente autogenerado/solo lectura). Usado
   * ÚNICAMENTE por la pantalla de corrección (PersonnelActionsCorrection.tsx) para
   * arreglar números de documento cargados mal — no afecta creación, histórico ni
   * edición normal, que siguen dejando el campo automático.
   */
  allowActionNumberEdit?: boolean;
  /**
   * Habilita reasignar el empleado principal y los Responsables del Documento, incluyendo
   * personas/empleados inactivos hoy. Usado ÚNICAMENTE por las pantallas de corrección de
   * datos históricos (PersonnelActionsCorrection.tsx, PersonnelActionsHistoricalEntry.tsx) —
   * no afecta creación normal ni edición normal (PersonnelActions.tsx, PersonnelActionDetail.tsx),
   * que siguen restringidas a empleados activos.
   */
  allowInactiveEmployees?: boolean;
  /**
   * Habilita editar a mano el "RMU" de Posición Origen (normalmente autocalculado y de solo
   * lectura). Usado ÚNICAMENTE por Corrección de Acción de Personal y por Ingresar Histórico:
   * el valor autocalculado sale del último sueldo ACTUAL del empleado y no necesariamente
   * coincide con el que regía en la fecha de la acción. En creación normal y edición normal
   * el campo sigue automático y de solo lectura. En modo edición (isEdit) además se desactiva
   * el autocompletado para no pisar el valor ya guardado.
   */
  allowOriginRmuEdit?: boolean;
};

function toDateInput(iso?: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

/** HH:mm:ss del servidor -> HH:mm para <input type="time">. */
function toTimeInput(t?: string | null): string {
  return t ? t.slice(0, 5) : '';
}

/** HH:mm del <input type="time"> -> HH:mm:ss que espera el backend (TimeOnly). */
function toTimeOnly(t?: string | null): string | null {
  if (!t) return null;
  return t.length === 5 ? `${t}:00` : t;
}

/** Valores iniciales de los campos de licencia (motivo) y del bloque de comunicación electrónica / firma. */
function leaveAndNotificationDefaults(src?: Partial<PersonnelActionDetail>) {
  return {
    leaveReasonId:         src?.leaveReasonId ?? null,
    notificationEnabled:   src?.notificationEnabled ?? false,
    notificationDate:      toDateInput(src?.notificationDate),
    notificationTime:      toTimeInput(src?.notificationTime),
    employeeSignatureDate: toDateInput(src?.employeeSignatureDate),
    employeeSignatureTime: toTimeInput(src?.employeeSignatureTime),
  };
}

/** Valores iniciales del rango de asistencia de la acción (por defecto lunes a viernes). */
function attendanceRangeDefaults(src?: Partial<PersonnelActionDetail>) {
  const enabled = !!src?.attendanceTimeFrom && !!src?.attendanceTimeTo;
  return {
    attendanceRangeEnabled: enabled,
    attendanceTimeFrom:     toTimeInput(src?.attendanceTimeFrom),
    attendanceTimeTo:       toTimeInput(src?.attendanceTimeTo),
    attendanceWeekdays:     src?.attendanceWeekdays || DEFAULT_WEEKDAYS,
  };
}

/**
 * Vista previa del número de documento, igual a la regla del backend (ConsumeNextNumberAsync): con formato del tipo
 * reemplaza {PREFIX}/{SEQ}/{YEAR}; sin formato usa "{prefijo}-{año}-{secuencia de 3 dígitos}". La secuencia se
 * reinicia al cambiar de año salvo en las series acumuladas. Es solo informativo: el número real lo reserva el servidor.
 */
function previewDocumentNumber(t: PersonnelActionTypeDto): string {
  const year = Number(todayEcuador().slice(0, 4));
  const resets = t.numberingResetsYearly ?? true;
  const seq = !resets || t.numberingYear === year ? t.numberingLastSequence + 1 : 1;
  if (t.numberingFormat?.trim()) {
    return t.numberingFormat
      .replace(/\{PREFIX\}/g, t.numberingPrefix)
      .replace(/\{SEQ\}/g, String(seq))
      .replace(/\{YEAR\}/g, String(year));
  }
  return `${t.numberingPrefix}-${year}-${String(seq).padStart(3, '0')}`;
}

/** Un motivo aplica a una serie si su Metadata JSON lista el prefijo en "types" (ej. {"types":["LCR","LCRA"]}). */
function reasonAppliesToSeries(metadata: string | null | undefined, seriesPrefix: string | undefined): boolean {
  if (!metadata || !seriesPrefix) return false;
  try {
    const parsed = JSON.parse(metadata) as { types?: unknown };
    return Array.isArray(parsed.types)
      && parsed.types.some((x) => typeof x === 'string' && x.toUpperCase() === seriesPrefix.toUpperCase());
  } catch {
    return false;
  }
}

function today(): string {
  return todayEcuador();
}

function getNumberId(item: any, keys: string[]): number | null {
  for (const key of keys) {
    const value = Number(item?.[key]);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return null;
}

function uniqueById<T>(
  items: T[] | undefined,
  getId: (item: T) => number | null
): Array<{ item: T; id: number }> {
  const seen = new Set<number>();
  return (items ?? []).reduce<Array<{ item: T; id: number }>>((acc, item) => {
    const id = getId(item);
    if (!id || seen.has(id)) return acc;
    seen.add(id);
    acc.push({ item, id });
    return acc;
  }, []);
}

// Shown when a person has multiple employee records and the user must pick one
function EmployeeSelectDialog({
  open,
  candidates,
  onSelect,
  onCancel,
}: {
  open: boolean;
  candidates: any[];
  onSelect: (emp: any) => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onCancel(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Seleccionar empleado</DialogTitle>
          <DialogDescription>
            Se encontraron varios registros de empleado para esta persona — elige el correcto.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground mb-2">
          Esta persona tiene múltiples registros de empleado activo.
          Selecciona al que aplica la acción:
        </p>
        <div className="scrollbar-subtle space-y-2 max-h-[min(16rem,60dvh)] overflow-y-auto pr-1">
          {candidates.map((emp) => {
            const empId = emp.employeeID ?? emp.employeeId ?? emp.EmployeeID;
            const dept = emp.department ?? emp.Department ?? emp.departmentName ?? '—';
            const job  = emp.jobName ?? emp.JobName ?? emp.description ?? emp.Description ?? '—';
            const hireDate = emp.hireDate ?? emp.HireDate;
            return (
              <button
                key={empId}
                type="button"
                onClick={() => onSelect(emp)}
                className="w-full text-left p-3 rounded-lg border hover:bg-muted transition-colors"
              >
                <p className="font-medium text-sm">Empleado #{empId}</p>
                <p className="text-xs text-muted-foreground">{dept} · {job}</p>
                {hireDate && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Contratado: {String(hireDate).slice(0, 10)}
                  </p>
                )}
              </button>
            );
          })}
        </div>
        <div className="flex justify-end pt-2">
          <Button variant="outline" type="button" onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PersonnelActionForm({
  defaultValues,
  isEdit,
  isBusy,
  onSubmit,
  onCancel,
  onDirtyChange,
  maxDate,
  allowActionNumberEdit,
  allowInactiveEmployees,
  allowOriginRmuEdit,
}: Props) {
  const { toast } = useToast();
  const { jobs, actionTypes, isLoading } = usePersonnelActionLookups(true);

  const { data: institutionalProcessOptions } = useRefTypesByCategory(REF_TYPE_CATEGORIES.AP_PROCESO_INSTITUCIONAL);
  const { data: managementLevelOptions } = useRefTypesByCategory(REF_TYPE_CATEGORIES.AP_NIVEL_GESTION);
  const { data: workplaceOptions } = useRefTypesByCategory(REF_TYPE_CATEGORIES.AP_LUGAR_TRABAJO);

  // Deshabilitado: los responsables ahora se seleccionan con EmployeeCombobox (búsqueda libre).
  // Descomentar si se requiere volver a poblar desde Autoridades de Departamento.
  // const { data: authoritiesResp } = useQuery({
  //   queryKey: ['department-authorities-active'],
  //   queryFn: () => DepartmentAuthoritiesAPI.listPaged({ page: 1, pageSize: 200, onlyActive: true }),
  //   staleTime: 5 * 60 * 1000,
  // });
  // const authorities: DepartmentAuthorityDto[] =
  //   authoritiesResp?.status === 'success' ? (authoritiesResp.data?.items ?? []) : [];

  // true solo cuando el usuario quiere una fecha fin específica (distinta de 9999-12-31)
  const [useEndDate, setUseEndDate] = useState(
    () => !!defaultValues?.endDate && !defaultValues.endDate.startsWith('9999')
  );

  // personId del combobox (solo para display del checkmark, no se envía al backend)
  const [selectedPersonId, setSelectedPersonId] = useState<number | null>(null);

  // Resolución de empleado cuando hay múltiples registros
  const [employeeCandidates, setEmployeeCandidates] = useState<any[]>([]);
  const [employeeSelectOpen, setEmployeeSelectOpen] = useState(false);
  const [resolvingEmployee, setResolvingEmployee] = useState(false);
  // true cuando la persona seleccionada no tiene registro de empleado activo
  const [personHasNoEmployee, setPersonHasNoEmployee] = useState(false);
  // true cuando el tipo de acción seleccionado requiere crear usuario (ingreso nuevo)
  const [actionRequiresUserCreation, setActionRequiresUserCreation] = useState(false);

  // paso actual del wizard (solo en modo creación)
  const [wizardStep, setWizardStep] = useState(1);

  // Controla si el submit debe incluir generateDocument: true
  const generateOnSaveRef = useRef(false);

  const actionTypeOptions = uniqueById(actionTypes, (t: any) =>
    getNumberId(t, ['personnelActionTypeId', 'typeID', 'typeId', 'typeid', 'id'])
  );

  const _onDirtyChangeRef = useRef(onDirtyChange);
  _onDirtyChangeRef.current = onDirtyChange;

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      employeeId:    defaultValues?.employeeId ?? undefined,
      actionTypeId: defaultValues?.actionTypeId ?? undefined,
      actionNumber:  defaultValues?.actionNumber ?? '',
      // Con maxDate (pantalla de histórico) no se precarga hoy — hoy mismo violaría
      // "debe ser anterior a hoy"; se deja vacío para forzar una elección explícita.
      actionDate:    toDateInput(defaultValues?.actionDate) || (maxDate ? '' : today()),
      effectiveDate: toDateInput(defaultValues?.effectiveDate) || (maxDate ? '' : today()),
      endDate:       toDateInput(defaultValues?.endDate),
      originDepartmentId:   defaultValues?.originDepartmentId ?? null,
      originJobId:          defaultValues?.originJobId ?? null,
      originBudgetCode:     defaultValues?.originBudgetCode ?? '',
      originBudgetProgramCode: defaultValues?.originBudgetProgramCode ?? '',
      originInstitutionalProcess: defaultValues?.originInstitutionalProcess ?? null,
      originManagementLevel:      defaultValues?.originManagementLevel ?? null,
      originWorkplace:            defaultValues?.originWorkplace ?? null,
      destinationDepartmentId: defaultValues?.destinationDepartmentId ?? null,
      destinationJobId:        defaultValues?.destinationJobId ?? null,
      destinationBudgetCode:   defaultValues?.destinationBudgetCode ?? '',
      destinationBudgetProgramCode: defaultValues?.destinationBudgetProgramCode ?? '',
      previousRmu: defaultValues?.previousRmu ?? null,
      newRmu:      defaultValues?.newRmu ?? null,
      legalBasis:   defaultValues?.legalBasis ?? '',
      reason:       defaultValues?.reason ?? '',
      observations: defaultValues?.observations ?? '',
      swornDeclaration:     defaultValues?.swornDeclaration ?? false,
      possessionEnabled:    defaultValues?.possessionEnabled ?? false,
      institutionalProcess: defaultValues?.institutionalProcess ?? null,
      managementLevel:      defaultValues?.managementLevel ?? null,
      workplace:            defaultValues?.workplace ?? null,
      employeeTypeId:       defaultValues?.employeeTypeId ?? null,
      targetLaborRegimeRecordId: defaultValues?.targetLaborRegimeRecordId ?? null,
      ...leaveAndNotificationDefaults(defaultValues),
      ...attendanceRangeDefaults(defaultValues),
      dthDirectorId:        defaultValues?.dthDirectorId ?? null,
      authorityNominatorId: defaultValues?.authorityNominatorId ?? null,
      elaboratorId:         defaultValues?.elaboratorId ?? null,
      reviewerId:           defaultValues?.reviewerId ?? null,
      registrarId:          defaultValues?.registrarId ?? null,
    },
  });

  const _isDirty = form.formState.isDirty;
  useEffect(() => {
    _onDirtyChangeRef.current?.(_isDirty);
  }, [_isDirty]);

  useEffect(() => {
    if (!defaultValues) return;
    setUseEndDate(!!defaultValues.endDate && !defaultValues.endDate.startsWith('9999'));
    setPickedGroupId(null);
    form.reset({
      employeeId:    defaultValues.employeeId ?? undefined,
      actionTypeId: defaultValues.actionTypeId ?? undefined,
      actionNumber:  defaultValues.actionNumber ?? '',
      actionDate:    toDateInput(defaultValues.actionDate) || today(),
      effectiveDate: toDateInput(defaultValues.effectiveDate) || today(),
      endDate:       toDateInput(defaultValues.endDate),
      originDepartmentId:   defaultValues.originDepartmentId ?? null,
      originJobId:          defaultValues.originJobId ?? null,
      originBudgetCode:     defaultValues.originBudgetCode ?? '',
      originBudgetProgramCode: defaultValues.originBudgetProgramCode ?? '',
      originInstitutionalProcess: defaultValues.originInstitutionalProcess ?? null,
      originManagementLevel:      defaultValues.originManagementLevel ?? null,
      originWorkplace:            defaultValues.originWorkplace ?? null,
      destinationDepartmentId: defaultValues.destinationDepartmentId ?? null,
      destinationJobId:        defaultValues.destinationJobId ?? null,
      destinationBudgetCode:   defaultValues.destinationBudgetCode ?? '',
      destinationBudgetProgramCode: defaultValues.destinationBudgetProgramCode ?? '',
      previousRmu: defaultValues.previousRmu ?? null,
      newRmu:      defaultValues.newRmu ?? null,
      legalBasis:   defaultValues.legalBasis ?? '',
      reason:       defaultValues.reason ?? '',
      observations: defaultValues.observations ?? '',
      swornDeclaration:     defaultValues.swornDeclaration ?? false,
      possessionEnabled:    defaultValues.possessionEnabled ?? false,
      institutionalProcess: defaultValues.institutionalProcess ?? null,
      managementLevel:      defaultValues.managementLevel ?? null,
      workplace:            defaultValues.workplace ?? null,
      employeeTypeId:       defaultValues.employeeTypeId ?? null,
      targetLaborRegimeRecordId: defaultValues.targetLaborRegimeRecordId ?? null,
      ...leaveAndNotificationDefaults(defaultValues),
      ...attendanceRangeDefaults(defaultValues),
      dthDirectorId:        defaultValues.dthDirectorId ?? null,
      authorityNominatorId: defaultValues.authorityNominatorId ?? null,
      elaboratorId:         defaultValues.elaboratorId ?? null,
      reviewerId:           defaultValues.reviewerId ?? null,
      registrarId:          defaultValues.registrarId ?? null,
    });
  }, [defaultValues, form]);

  // Valores reactivos para validación del wizard y efectos secundarios
  const watchedOriginJobId      = form.watch('originJobId');
  const watchedDestinationJobId = form.watch('destinationJobId');
  const watchedActionTypeId     = form.watch('actionTypeId');
  const watchedEmployeeId       = form.watch('employeeId');
  const watchedActionDate       = form.watch('actionDate');
  const watchedNotificationEnabled = form.watch('notificationEnabled');
  const watchedAttendanceEnabled   = form.watch('attendanceRangeEnabled');
  const watchedAttendanceFrom      = form.watch('attendanceTimeFrom');
  const watchedAttendanceTo        = form.watch('attendanceTimeTo');
  const watchedAttendanceWeekdays  = form.watch('attendanceWeekdays');
  const attendanceRangeMessage = watchedAttendanceFrom || watchedAttendanceTo
    ? attendanceRangeError({
        attendanceRangeEnabled: watchedAttendanceEnabled,
        attendanceTimeFrom: watchedAttendanceFrom,
        attendanceTimeTo: watchedAttendanceTo,
        attendanceWeekdays: watchedAttendanceWeekdays,
      })
    : '';
  // Campos de origen que se precargaron solos desde la situación vigente del empleado: solo esos quedan de solo lectura.
  // Lo que el usuario elige a mano sigue siendo editable.
  const [autoFilledOrigin, setAutoFilledOrigin] = useState({ process: false, level: false, workplace: false });
  // Valores que la acción ya trae guardados al abrirla (edición): también quedan bloqueados; los vacíos se pueden elegir.
  const savedOrigin = {
    process: !!defaultValues?.originInstitutionalProcess,
    level: !!defaultValues?.originManagementLevel,
    workplace: !!defaultValues?.originWorkplace,
  };

  // Acción nueva: la clasificación actual del empleado (Proceso Institucional y Nivel de Gestión) es la que quedó como
  // propuesta en su acción más reciente. Se precarga para que se vea la que corresponde; si no hay ninguna queda vacía y
  // el campo se habilita para elegirla. Lo que el usuario ya eligió no se pisa.
  const { data: currentClassification } = useQuery({
    queryKey: ['personnel-action-current-classification', watchedEmployeeId],
    queryFn: async () => {
      const res = await PersonnelActionsAPI.getCurrentClassification(Number(watchedEmployeeId));
      return res.status === 'success' ? res.data : null;
    },
    // En corrección o histórico no se precarga: el usuario registra la situación de origen que tenía el documento original.
    enabled: !isEdit && !allowOriginRmuEdit && !!watchedEmployeeId && Number(watchedEmployeeId) > 0,
    staleTime: 60 * 1000,
  });
  useEffect(() => {
    if (!currentClassification) return;
    const filled = { process: false, level: false, workplace: false };
    if (!form.getValues('originInstitutionalProcess') && currentClassification.institutionalProcess) {
      form.setValue('originInstitutionalProcess', currentClassification.institutionalProcess);
      filled.process = true;
    }
    if (!form.getValues('originManagementLevel') && currentClassification.managementLevel) {
      form.setValue('originManagementLevel', currentClassification.managementLevel);
      filled.level = true;
    }
    if (!form.getValues('originWorkplace') && currentClassification.workplace) {
      form.setValue('originWorkplace', currentClassification.workplace);
      filled.workplace = true;
    }
    setAutoFilledOrigin((prev) => ({
      process: prev.process || filled.process,
      level: prev.level || filled.level,
      workplace: prev.workplace || filled.workplace,
    }));
  }, [currentClassification, watchedEmployeeId, form]);

  // Tipos de acción en dos niveles: el primer desplegable lista los tipos raíz y, si el elegido tiene series hijas
  // activas (ej. "Licencia"), aparece un segundo desplegable con ellas. El tipo que se guarda es el último elegido.
  const rootTypeOptions = actionTypeOptions.filter(({ item }) => !item.parentTypeId);
  const currentType = actionTypeOptions.find(({ id }) => id === watchedActionTypeId)?.item;

  // Relación laboral (script 97): un ingreso (nombramiento/designación) exige el régimen; un movimiento o una salida
  // se aplica a un régimen existente y, si la persona tiene más de uno, hay que indicar a cuál.
  const needsLaborRegime = !!currentType?.createsLaborRelation;
  const askRegimeForNewEmployee = personHasNoEmployee && actionRequiresUserCreation;
  const showLaborRegimeSelect = needsLaborRegime || askRegimeForNewEmployee;
  const { data: contractTypeOptions } = useRefTypesByCategory(REF_TYPE_CATEGORIES.CONTRACT_TYPE, {
    enabled: showLaborRegimeSelect,
  });
  const affectsExistingRegime = !!currentType?.positionEffect || !!currentType?.closesLaborRelation;
  const { regimes: activeRegimes } = useEmployeeActiveRegimes(
    watchedEmployeeId,
    affectsExistingRegime && !needsLaborRegime
  );
  const needsTargetRegime = affectsExistingRegime && !needsLaborRegime && activeRegimes.length > 1;
  // Al cambiar de persona, un régimen elegido que ya no le pertenece se descarta.
  useEffect(() => {
    const picked = form.getValues('targetLaborRegimeRecordId');
    if (picked && activeRegimes.length > 0 && !activeRegimes.some((r) => r.id === picked)) {
      form.setValue('targetLaborRegimeRecordId', null);
    }
  }, [activeRegimes, form]);
  const [pickedGroupId, setPickedGroupId] = useState<number | null>(null);
  const groupId: number | null =
    pickedGroupId ?? (currentType ? (currentType.parentTypeId ?? currentType.personnelActionTypeId) : null);
  const childTypeOptions = groupId
    ? actionTypeOptions.filter(({ item }) => item.parentTypeId === groupId)
    : [];
  // Cantidad de subtipos por tipo general: se muestra en el desplegable para que se vea cuáles tienen un tipo específico.
  const subtypeCountByRoot = useMemo(() => {
    const counts = new Map<number, number>();
    for (const { item } of actionTypeOptions) {
      if (item.parentTypeId) counts.set(item.parentTypeId, (counts.get(item.parentTypeId) ?? 0) + 1);
    }
    return counts;
  }, [actionTypeOptions]);
  const groupType = actionTypeOptions.find(({ id }) => id === groupId)?.item;
  // En histórico y corrección se admite el tipo general (las licencias antiguas no traen serie ni motivo).
  const allowGroupType = !!maxDate || !!allowInactiveEmployees;

  const { data: leaveReasonItems } = useRefTypesByCategory(REF_TYPE_CATEGORIES.PERSONNEL_ACTION_LEAVE_REASON);
  const availableReasons = useMemo(
    () => leaveReasonItems.filter(
      (r: any) => r.isActive !== false && reasonAppliesToSeries(r.metadata, currentType?.numberingPrefix)
    ),
    [leaveReasonItems, currentType?.numberingPrefix]
  );

  const applyTypeSelection = (typeId: number, setTypeId: (id: number) => void) => {
    setTypeId(typeId);
    const selectedType = actionTypeOptions.find(({ id }) => id === typeId)?.item;
    setActionRequiresUserCreation(selectedType?.requiresAdUserCreation ?? false);
    form.setValue('leaveReasonId', null);
    if (!isEdit && selectedType) form.setValue('actionNumber', previewDocumentNumber(selectedType));
  };

  // RMU Origen: prioriza el historial salarial REAL del empleado (tbl_SalaryHistory) sobre el
  // catálogo de cargos — antes se leía job.rmu (RMU del Grupo Ocupacional vía vw_Jobs_WithDegreeAndGroup),
  // que queda null para ~35% de los cargos sin GroupID asignado. El backend ya resuelve el
  // fallback por cargo (ReferenceSalary/Grupo) si el empleado no tiene historial aún.
  useEffect(() => {
    if (!watchedEmployeeId) return;
    // Al corregir una acción existente, el RMU Origen ya guardado manda: recalcularlo aquí lo
    // reemplazaría por el último sueldo actual del empleado (el reset de la carga inicial
    // dispara este efecto) y la corrección lo grabaría sin que el usuario lo notara.
    if (isEdit && allowOriginRmuEdit) return;
    SalaryHistoryAPI.getReferenceRmu({ employeeId: watchedEmployeeId, jobId: watchedOriginJobId ?? undefined })
      .then((resp) => {
        // Si el usuario ya escribió un RMU a mano (Ingresar Histórico), no se lo pisa.
        if (allowOriginRmuEdit && form.getFieldState('previousRmu').isDirty) return;
        form.setValue('previousRmu', resp.status === 'success' ? resp.data.rmu : null);
      })
      .catch(() => {
        if (allowOriginRmuEdit && form.getFieldState('previousRmu').isDirty) return;
        form.setValue('previousRmu', null);
      });
  }, [watchedEmployeeId, watchedOriginJobId]); // eslint-disable-line react-hooks/exhaustive-deps

  // RMU Destino: solo sugiere un valor referencial por el cargo (mismo backend, sin employeeId
  // porque es un cargo prospectivo) — el campo queda editable para que RRHH pueda ajustarlo
  // a un valor más individual.
  useEffect(() => {
    if (!watchedDestinationJobId) return;
    // En Corrección el RMU Nuevo es el valor del documento ya guardado: sustituirlo por la referencia del cargo
    // (al abrir la acción o al cambiar el cargo) lo reemplazaba sin que el usuario lo notara y la corrección
    // volvía a grabar ese valor. En Histórico solo se sugiere mientras el usuario no haya escrito el suyo.
    if (allowOriginRmuEdit && (isEdit || form.getFieldState('newRmu').isDirty)) return;
    SalaryHistoryAPI.getReferenceRmu({ jobId: watchedDestinationJobId })
      .then((resp) => {
        if (allowOriginRmuEdit && form.getFieldState('newRmu').isDirty) return;
        form.setValue('newRmu', resp.status === 'success' ? resp.data.rmu : null);
      })
      .catch(() => {
        if (allowOriginRmuEdit && form.getFieldState('newRmu').isDirty) return;
        form.setValue('newRmu', null);
      });
  }, [watchedDestinationJobId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Aplica el empleado seleccionado al formulario y auto-rellena campos de origen
  const applyEmployee = (emp: any) => {
    setPersonHasNoEmployee(false);
    const empId = getNumberId(emp, ['employeeID', 'employeeId', 'EmployeeID']);
    if (empId) form.setValue('employeeId', empId, { shouldValidate: true });

    const deptId = getNumberId(emp, ['departmentID', 'departmentId', 'DepartmentID']);
    const jobId  = getNumberId(emp, ['jobId', 'jobID', 'JobId', 'JobID']);
    if (deptId) form.setValue('originDepartmentId', deptId);
    if (jobId)  form.setValue('originJobId', jobId);
  };

  const handlePersonSelect = async (personId: number, _person: PersonDto) => {
    setSelectedPersonId(personId);
    setPersonHasNoEmployee(false);
    form.setValue('originDepartmentId', null);
    form.setValue('originJobId', null);
    form.setValue('originBudgetCode', '');
    form.setValue('originBudgetProgramCode', '');
    form.setValue('originInstitutionalProcess', null);
    form.setValue('originManagementLevel', null);
    form.setValue('originWorkplace', null);
    setAutoFilledOrigin({ process: false, level: false, workplace: false });

    setResolvingEmployee(true);
    try {
      const resp = await EmpleadosAPI.byPersonId(personId, allowInactiveEmployees);
      const employees: any[] = resp.status === 'success' ? (resp.data ?? []) : [];

      if (employees.length === 0) {
        form.setValue('employeeId', 0, { shouldValidate: false });
        setPersonHasNoEmployee(true);

        const currentActionTypeId = form.getValues('actionTypeId');
        const currentActionType = actionTypeOptions.find(({ id }) => id === currentActionTypeId)?.item;

        if (currentActionType?.requiresAdUserCreation) {
          toast({
            title: 'Persona sin empleado activo',
            description: 'El empleado y usuario se crearán automáticamente al cargar el documento firmado.',
          });
        } else {
          toast({
            title: 'Sin registro de empleado',
            description: 'Esta persona no tiene empleado activo. Solo podrás crear la acción si el tipo de acción requiere creación de usuario.',
          });
        }
        return;
      }

      if (employees.length === 1) {
        applyEmployee(employees[0]);
      } else {
        setEmployeeCandidates(employees);
        setEmployeeSelectOpen(true);
      }
    } catch {
      // La validación bloqueará el submit si employeeId no está establecido
    } finally {
      setResolvingEmployee(false);
    }
  };

  const handleEmployeeSelect = (emp: any) => {
    applyEmployee(emp);
    setEmployeeSelectOpen(false);
    setEmployeeCandidates([]);
  };

  const handleEmployeeSelectCancel = () => {
    setEmployeeSelectOpen(false);
    setEmployeeCandidates([]);
    setSelectedPersonId(null);
    setPersonHasNoEmployee(false);
  };

  // Rango de asistencia: marcado envía las tres piezas; desmarcado en edición de una acción que ya tenía rango lo borra.
  const hadAttendanceRange = !!defaultValues?.attendanceTimeFrom;
  const buildAttendanceRangePayload = (values: FormValues) =>
    values.attendanceRangeEnabled
      ? {
          attendanceTimeFrom: toTimeOnly(values.attendanceTimeFrom),
          attendanceTimeTo: toTimeOnly(values.attendanceTimeTo),
          attendanceWeekdays: values.attendanceWeekdays || DEFAULT_WEEKDAYS,
        }
      : isEdit && hadAttendanceRange
        ? { clearAttendanceRange: true }
        : {};

  const buildPayload = (values: FormValues, generateDocument: boolean): CreatePersonnelActionRequest => ({
    personId:     selectedPersonId ?? 0,
    employeeId:   values.employeeId,
    actionTypeId: values.actionTypeId,
    actionNumber:  values.actionNumber  || null,
    actionDate:    values.actionDate,
    effectiveDate: values.effectiveDate || null,
    endDate:       useEndDate ? (values.endDate || null) : '9999-12-31',
    originDepartmentId:   values.originDepartmentId ?? null,
    originJobId:          values.originJobId ?? null,
    originBudgetCode:     values.originBudgetCode || null,
    // Origen nuevo: 0 / '' = borrar lo guardado (el backend conserva lo guardado ante null y,
    // en una acción nueva, completa proceso/nivel desde la acción previa del empleado).
    originBudgetProgramCode:    values.originBudgetProgramCode ?? '',
    originInstitutionalProcess: values.originInstitutionalProcess ?? 0,
    originManagementLevel:      values.originManagementLevel ?? 0,
    originWorkplace:            values.originWorkplace ?? 0,
    destinationDepartmentId: values.destinationDepartmentId ?? null,
    destinationJobId:        values.destinationJobId ?? null,
    destinationBudgetCode:   values.destinationBudgetCode || null,
    destinationBudgetProgramCode: values.destinationBudgetProgramCode ?? '',
    previousRmu: values.previousRmu ?? null,
    newRmu:      values.newRmu ?? null,
    legalBasis:   values.legalBasis   || null,
    reason:       values.reason       || null,
    observations: values.observations || null,
    employeeTypeId:       values.employeeTypeId ?? null,
    targetLaborRegimeRecordId: needsTargetRegime ? (values.targetLaborRegimeRecordId ?? null) : null,
    swornDeclaration:     values.swornDeclaration ?? false,
    possessionEnabled:    values.possessionEnabled ?? false,
    institutionalProcess: values.institutionalProcess ?? null,
    managementLevel:      values.managementLevel ?? null,
    workplace:            values.workplace ?? null,
    dthDirectorId:        values.dthDirectorId ?? null,
    authorityNominatorId: values.authorityNominatorId ?? null,
    elaboratorId:         values.elaboratorId ?? null,
    reviewerId:           values.reviewerId ?? null,
    registrarId:          values.registrarId ?? null,
    // Motivo: 0 borra el guardado (el formulario es la fuente: arranca con lo que trae la acción).
    leaveReasonId:        values.leaveReasonId ?? 0,
    notification: {
      enabled: !!values.notificationEnabled,
      notificationDate:      values.notificationEnabled ? (values.notificationDate || null) : null,
      notificationTime:      values.notificationEnabled ? toTimeOnly(values.notificationTime) : null,
      employeeSignatureDate: values.notificationEnabled ? (values.employeeSignatureDate || null) : null,
      employeeSignatureTime: values.notificationEnabled ? toTimeOnly(values.employeeSignatureTime) : null,
    },
    ...buildAttendanceRangePayload(values),
    generateDocument,
    isHistoricalEntry: !!maxDate,
  });

  const handleFormSubmit = (values: FormValues) => {
    // Registro histórico: el atributo `max` del <input type=date> no bloquea un valor ya
    // asignado (default, texto pegado, etc.) — hay que revalidar aquí antes de enviar.
    if (maxDate) {
      if (values.actionDate > maxDate) {
        form.setError('actionDate', { type: 'manual', message: 'Registro histórico: debe ser anterior a hoy.' });
        return;
      }
      if (values.effectiveDate && values.effectiveDate > maxDate) {
        form.setError('effectiveDate', { type: 'manual', message: 'Registro histórico: debe ser anterior a hoy.' });
        return;
      }
      if (useEndDate && values.endDate && values.endDate > maxDate) {
        form.setError('endDate', { type: 'manual', message: 'Registro histórico: debe ser anterior a hoy.' });
        return;
      }
    }
    if (needsLaborRegime && !(values.employeeTypeId ?? 0)) {
      form.setError('employeeTypeId', {
        type: 'manual',
        message: 'Este tipo de acción crea una relación laboral: seleccione el Régimen Laboral.',
      });
      return;
    }
    if (needsTargetRegime && !(values.targetLaborRegimeRecordId ?? 0)) {
      form.setError('targetLaborRegimeRecordId', {
        type: 'manual',
        message: 'La persona tiene más de un régimen activo: indique a cuál se aplica.',
      });
      return;
    }
    if (values.employeeId === 0) {
      const selectedType = actionTypeOptions.find(({ id }) => id === values.actionTypeId)?.item;
      if (!selectedType?.requiresAdUserCreation) {
        form.setError('employeeId', {
          type: 'manual',
          message: 'El tipo de acción seleccionado requiere un empleado activo.',
        });
        return;
      }
      if (!(values.employeeTypeId ?? 0)) {
        form.setError('employeeTypeId', {
          type: 'manual',
          message: 'Selecciona el Régimen Laboral para crear la cuenta institucional.',
        });
        return;
      }
    }
    // Licencia: el motivo es obligatorio cuando la serie lo exige (no en histórico ni corrección).
    if (availableReasons.length > 0 && !values.leaveReasonId && !allowGroupType) {
      form.setError('leaveReasonId', { type: 'manual', message: 'Seleccione el motivo de la licencia.' });
      return;
    }
    // Comunicación electrónica y firma del servidor: fecha y hora van juntas y no antes de la fecha de la acción.
    if (values.notificationEnabled) {
      const pairs: Array<[keyof FormValues, keyof FormValues, string]> = [
        ['notificationDate', 'notificationTime', 'la comunicación electrónica'],
        ['employeeSignatureDate', 'employeeSignatureTime', 'la firma del servidor'],
      ];
      for (const [dateKey, timeKey, label] of pairs) {
        const date = values[dateKey] as string | undefined;
        const time = values[timeKey] as string | undefined;
        if (!!date !== !!time) {
          form.setError(date ? timeKey : dateKey, { type: 'manual', message: `Registre fecha y hora de ${label}.` });
          return;
        }
        if (date && date < values.actionDate) {
          form.setError(dateKey, { type: 'manual', message: 'No puede ser anterior a la fecha de la acción.' });
          return;
        }
      }
    }
    onSubmit(buildPayload(values, generateOnSaveRef.current));
  };

  // Validación de pasos del wizard: solo verifica que los campos mínimos de navegación
  // estén presentes. La validación de negocio completa ocurre al hacer submit.
  const watchedEffectiveDate = form.watch('effectiveDate');
  const watchedEndDate = form.watch('endDate');
  const endBeforeEffective =
    useEndDate && !!watchedEndDate && !watchedEndDate.startsWith('9999') && !!dateRangeError(watchedEffectiveDate, watchedEndDate);
  const endLimit = useEndDate && watchedEndDate && !watchedEndDate.startsWith('9999') ? watchedEndDate : undefined;
  const effectiveDateMax = endLimit && (!maxDate || endLimit < maxDate) ? endLimit : maxDate;
  const step1Valid = (watchedActionTypeId ?? 0) > 0 && !resolvingEmployee && selectedPersonId != null && !endBeforeEffective;
  const step2Valid = true; // todos los campos del paso 2 son opcionales

  const canProceedStep = (step: number): boolean => {
    if (step === 1) return step1Valid;
    if (step === 2) return step2Valid;
    return true;
  };

  const submitDraft = () => {
    generateOnSaveRef.current = false;
    form.handleSubmit(handleFormSubmit)();
  };

  const submitAndGenerate = () => {
    generateOnSaveRef.current = true;
    form.handleSubmit(handleFormSubmit)();
  };

  const STEPS = [
    { label: 'Tipo y Persona' },
    { label: 'Posición y Sustento' },
    { label: 'Responsables' },
  ];

  return (
    <>
      <Form {...form}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            generateOnSaveRef.current = false;
            form.handleSubmit(handleFormSubmit)();
          }}
          className="space-y-6"
        >
          {/* ── Indicador de pasos (solo en creación) ── */}
          {!isEdit && (
            <div className="flex items-center gap-2">
              {STEPS.map((s, i) => {
                const step = i + 1;
                return (
                  <div key={step} className="flex items-center flex-1">
                    <div className="flex items-center gap-2 flex-1">
                      <div className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-semibold transition-colors shrink-0 ${
                        wizardStep > step ? 'bg-primary text-primary-foreground' :
                        wizardStep === step ? 'bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2' :
                        'bg-muted text-muted-foreground'
                      }`}>
                        {wizardStep > step ? <CheckCircle2 className="h-4 w-4" /> : step}
                      </div>
                      <span className={`text-xs font-medium hidden sm:block ${wizardStep === step ? 'text-primary' : 'text-muted-foreground'}`}>
                        {s.label}
                      </span>
                    </div>
                    {step < STEPS.length && <div className="w-8 h-px bg-border mx-1 shrink-0" />}
                  </div>
                );
              })}
            </div>
          )}

          {/* ══════════════════════════════════════════
              PASO 1: Tipo, Persona y Fechas
          ══════════════════════════════════════════ */}
          {(isEdit || wizardStep === 1) && <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            {/* ── Tipo de Acción (tipo general y, si tiene series, el tipo específico) ── */}
            <FormField
              control={form.control}
              name="actionTypeId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de Acción <span className="text-destructive">*</span></FormLabel>
                  <Select
                    disabled={isLoading || isBusy}
                    value={groupId ? String(groupId) : ''}
                    onValueChange={(v) => {
                      const rootId = Number(v);
                      setPickedGroupId(rootId);
                      const hasSeries = actionTypeOptions.some(({ item }) => item.parentTypeId === rootId);
                      if (hasSeries && !allowGroupType) {
                        // Hay que elegir la serie: el tipo queda vacío hasta que lo haga.
                        field.onChange(undefined);
                        form.setValue('leaveReasonId', null);
                        setActionRequiresUserCreation(false);
                        return;
                      }
                      applyTypeSelection(rootId, field.onChange);
                    }}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={isLoading ? 'Cargando…' : 'Seleccionar'} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {rootTypeOptions.map(({ item: t, id }) => {
                        const subtypes = subtypeCountByRoot.get(id) ?? 0;
                        return (
                          <SelectItem key={`action-type-${id}`} value={String(id)}>
                            <span className="flex items-center gap-2">
                              {t.name ?? t.description ?? `Tipo ${id}`}
                              {subtypes > 0 && (
                                <Badge variant="secondary" className="text-xs px-1.5 py-0">
                                  {subtypes} subtipos
                                </Badge>
                              )}
                            </span>
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* ── Subtipo (tipo específico): bloque propio, enlazado al tipo general elegido ── */}
            {childTypeOptions.length > 0 && (
              <div
                className={`sm:col-span-2 space-y-2 rounded-md border border-l-4 p-3 bg-muted/30 ${
                  !watchedActionTypeId && !allowGroupType ? 'border-l-destructive' : 'border-l-primary'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium leading-none">
                  <CornerDownRight className="h-4 w-4 text-muted-foreground" />
                  <span>
                    Subtipo de <span className="font-semibold">{groupType?.name ?? 'este tipo'}</span>{' '}
                    {!allowGroupType && <span className="text-destructive">*</span>}
                  </span>
                  <Badge variant="outline" className="text-xs px-1.5 py-0">
                    {childTypeOptions.length} disponibles
                  </Badge>
                </div>
                <Select
                  disabled={isLoading || isBusy}
                  value={
                    watchedActionTypeId && watchedActionTypeId !== groupId
                      ? String(watchedActionTypeId)
                      : (allowGroupType && groupId ? String(groupId) : '')
                  }
                  onValueChange={(v) =>
                    applyTypeSelection(Number(v), (id) =>
                      form.setValue('actionTypeId', id, { shouldDirty: true, shouldValidate: true })
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccione el subtipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {allowGroupType && groupId ? (
                      <SelectItem value={String(groupId)}>General (sin subtipo específico)</SelectItem>
                    ) : null}
                    {childTypeOptions.map(({ item: t, id }) => (
                      <SelectItem key={`action-type-${id}`} value={String(id)}>
                        <span className="flex items-center gap-2">
                          {t.name ?? `Tipo ${id}`}
                          <span className="font-mono text-xs text-muted-foreground">{t.numberingPrefix}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!watchedActionTypeId && !allowGroupType && (
                  <p className="text-sm font-medium text-destructive">Seleccione el subtipo para continuar.</p>
                )}
                {currentType?.parentTypeId ? (
                  <p className="text-xs text-muted-foreground">
                    Se registrará como <span className="font-medium">{groupType?.name} ▸ {currentType.name}</span>
                    {' '}· serie <span className="font-mono">{currentType.numberingPrefix}</span>
                  </p>
                ) : null}
              </div>
            )}

            {/* ── Motivo de la licencia (solo series que lo exigen) ── */}
            {availableReasons.length > 0 && (
              <FormField
                control={form.control}
                name="leaveReasonId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Motivo de la licencia {!allowGroupType && <span className="text-destructive">*</span>}
                    </FormLabel>
                    <Select
                      disabled={isBusy}
                      value={field.value ? String(field.value) : ''}
                      onValueChange={(v) => field.onChange(Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {availableReasons.map((r: any) => {
                          const reasonId = Number(r.typeId ?? r.typeID ?? r.id);
                          return (
                            <SelectItem key={`leave-reason-${reasonId}`} value={String(reasonId)}>
                              {r.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* ── N° de Acción ── */}
            <FormField
              control={form.control}
              name="actionNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>N° de Acción</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      value={field.value ?? ''}
                      readOnly={!allowActionNumberEdit}
                      disabled={!allowActionNumberEdit}
                      className={allowActionNumberEdit ? undefined : 'bg-muted'}
                      placeholder="Auto"
                      maxLength={50}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* ── Selector de Persona / Empleado ── */}
            <FormField
              control={form.control}
              name="employeeId"
              render={({ fieldState }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Persona / Empleado <span className="text-destructive">*</span></FormLabel>
                  <FormControl>
                    {isEdit && !allowInactiveEmployees ? (
                      <Input
                        value={defaultValues?.employeeFullName ?? ''}
                        disabled
                        className="bg-muted"
                      />
                    ) : isEdit ? (
                      <div className="space-y-1.5">
                        <p className="text-xs text-muted-foreground">
                          Actual: {defaultValues?.employeeFullName} ({defaultValues?.employeeIdCard})
                        </p>
                        <PersonSearchCombobox
                          value={selectedPersonId}
                          onSelect={handlePersonSelect}
                          disabled={isBusy || resolvingEmployee}
                        />
                        <p className="text-xs text-muted-foreground">
                          Busca y selecciona solo si necesitas corregir a qué persona pertenece esta acción — incluye personas inactivas hoy.
                        </p>
                      </div>
                    ) : (
                      <PersonSearchCombobox
                        value={selectedPersonId}
                        onSelect={handlePersonSelect}
                        disabled={isBusy || resolvingEmployee}
                      />
                    )}
                  </FormControl>
                  {resolvingEmployee && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Buscando registro de empleado…
                    </p>
                  )}
                  {!resolvingEmployee && personHasNoEmployee && (
                    <p className="text-xs text-warning flex items-center gap-1 mt-1">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      Sin empleado activo. El empleado y usuario se crearán al cargar el documento firmado (requiere que el tipo de acción lo permita).
                    </p>
                  )}
                  {fieldState.error && <FormMessage />}
                </FormItem>
              )}
            />

            {/* ── Régimen Laboral (solo para nuevo ingreso con creación de usuario) ── */}
            {showLaborRegimeSelect && (
              <FormField
                control={form.control}
                name="employeeTypeId"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>
                      Régimen Laboral <span className="text-destructive">*</span>
                    </FormLabel>
                    <Select
                      disabled={isBusy}
                      value={field.value ? String(field.value) : ''}
                      onValueChange={(v) => field.onChange(Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar régimen…" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {contractTypeOptions.map((t) => {
                          const id = String(t.typeID ?? (t as any).typeId);
                          return (
                            <SelectItem key={id} value={id}>
                              {t.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-1">
                      {askRegimeForNewEmployee
                        ? 'Determina el régimen bajo el que se creará el empleado y la cuenta institucional.'
                        : 'Régimen laboral de la relación que crea esta acción.'}
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* ── Régimen al que se aplica (movimiento o salida con más de un régimen activo) ── */}
            {needsTargetRegime && (
              <FormField
                control={form.control}
                name="targetLaborRegimeRecordId"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>
                      Régimen al que se aplica <span className="text-destructive">*</span>
                    </FormLabel>
                    <Select
                      disabled={isBusy}
                      value={field.value ? String(field.value) : ''}
                      onValueChange={(v) => field.onChange(Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar régimen…" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {activeRegimes.map((r) => (
                          <SelectItem key={r.id} value={String(r.id)}>
                            {[
                              r.laborRegimeName ?? `Régimen ${r.laborRegimeId}`,
                              r.jobName ?? 'Sin cargo',
                              r.documentNumber ?? r.documentType,
                            ].join(' · ')}
                            {r.isPrincipal ? ' (Principal)' : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground mt-1">
                      La persona tiene {activeRegimes.length} regímenes activos: el movimiento o la salida solo afecta al elegido.
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* ── Fechas ── */}
            <FormField
              control={form.control}
              name="actionDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Fecha de Acción <span className="text-destructive">*</span></FormLabel>
                  <FormControl>
                    <Input type="date" {...field} max={maxDate} disabled={isBusy} />
                  </FormControl>
                  {maxDate && (
                    <p className="text-xs text-muted-foreground">Registro histórico: debe ser anterior a hoy.</p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="effectiveDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Fecha de Vigencia</FormLabel>
                  <FormControl>
                    <Input
                      type="date"
                      {...field}
                      value={field.value ?? ''}
                      max={effectiveDateMax}
                      disabled={isBusy}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="endDate"
              render={({ field }) => {
                const minDate = form.watch('effectiveDate') || undefined;
                return (
                  <FormItem>
                    <div className="flex items-center gap-2 mb-1">
                      <Checkbox
                        id="use-end-date"
                        checked={useEndDate}
                        disabled={isBusy}
                        onCheckedChange={(checked) => {
                          const enabled = !!checked;
                          setUseEndDate(enabled);
                          if (!enabled) field.onChange('');
                        }}
                      />
                      <FormLabel htmlFor="use-end-date" className="cursor-pointer select-none">
                        Especificar fecha de fin
                      </FormLabel>
                    </div>
                    {!useEndDate && (
                      <p className="text-xs text-muted-foreground">
                        Sin fecha de fin (vigencia indefinida — se enviará 31/12/9999)
                      </p>
                    )}
                    {useEndDate && (
                      <FormControl>
                        <Input
                          type="date"
                          {...field}
                          value={field.value ?? ''}
                          min={minDate}
                          max={maxDate}
                          disabled={isBusy}
                        />
                      </FormControl>
                    )}
                    {useEndDate && maxDate && (
                      <p className="text-xs text-muted-foreground">Registro histórico: debe ser anterior a hoy.</p>
                    )}
                    {endBeforeEffective && !form.formState.errors.endDate && (
                      <p className="text-xs text-destructive">La fecha fin no puede ser anterior a la fecha de vigencia.</p>
                    )}
                    <FormMessage />
                  </FormItem>
                );
              }}
            />

            <AttendanceRangeFields
              enabled={!!watchedAttendanceEnabled}
              timeFrom={watchedAttendanceFrom ?? ''}
              timeTo={watchedAttendanceTo ?? ''}
              weekdays={watchedAttendanceWeekdays ?? DEFAULT_WEEKDAYS}
              error={attendanceRangeMessage || form.formState.errors.attendanceTimeTo?.message}
              disabled={isBusy}
              onEnabledChange={(v) => form.setValue('attendanceRangeEnabled', v, { shouldDirty: true })}
              onTimeFromChange={(v) => form.setValue('attendanceTimeFrom', v, { shouldDirty: true })}
              onTimeToChange={(v) => form.setValue('attendanceTimeTo', v, { shouldDirty: true })}
              onWeekdaysChange={(v) => form.setValue('attendanceWeekdays', v, { shouldDirty: true })}
            />

            {/* Declaración Juramentada: junto a "Especificar fecha de fin" */}
            <FormField
              control={form.control}
              name="swornDeclaration"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2 sm:self-start">
                  <FormControl>
                    <Checkbox
                      id="sworn-declaration"
                      checked={field.value ?? false}
                      disabled={isBusy}
                      onCheckedChange={(v) => field.onChange(!!v)}
                    />
                  </FormControl>
                  <FormLabel htmlFor="sworn-declaration" className="cursor-pointer select-none !mt-0">
                    Incluye Declaración Juramentada
                  </FormLabel>
                </FormItem>
              )}
            />

            {/* Posesión del puesto: si se marca, el documento imprime el nombre y la identificación del servidor */}
            <FormField
              control={form.control}
              name="possessionEnabled"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2 sm:self-start">
                  <FormControl>
                    <Checkbox
                      id="possession-enabled"
                      checked={field.value ?? false}
                      disabled={isBusy}
                      onCheckedChange={(v) => field.onChange(!!v)}
                    />
                  </FormControl>
                  <FormLabel htmlFor="possession-enabled" className="cursor-pointer select-none !mt-0">
                    Incluye Posesión del Puesto
                  </FormLabel>
                </FormItem>
              )}
            />
          </div>

          {/* ── Clasificación de la Acción ── */}
          <fieldset className="border rounded-lg p-4 space-y-4">
            <legend className="text-sm font-semibold px-1">Clasificación de la Acción</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

              {/* Comunicación electrónica y firma del servidor */}
              <FormField
                control={form.control}
                name="notificationEnabled"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2 flex items-center gap-3 pt-1">
                    <FormControl>
                      <Checkbox
                        id="notification-enabled"
                        checked={field.value ?? false}
                        disabled={isBusy}
                        onCheckedChange={(v) => field.onChange(!!v)}
                      />
                    </FormControl>
                    <FormLabel htmlFor="notification-enabled" className="cursor-pointer select-none font-normal">
                      Registrar fecha y hora de la comunicación electrónica y de la firma del servidor
                    </FormLabel>
                  </FormItem>
                )}
              />

              {watchedNotificationEnabled && (
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-md border p-3">
                  <p className="sm:col-span-2 text-xs font-semibold text-muted-foreground">Comunicación electrónica</p>
                  <FormField
                    control={form.control}
                    name="notificationDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Fecha</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} value={field.value ?? ''} min={watchedActionDate || undefined} disabled={isBusy} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="notificationTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Hora</FormLabel>
                        <FormControl>
                          <Input type="time" {...field} value={field.value ?? ''} disabled={isBusy} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <p className="sm:col-span-2 text-xs font-semibold text-muted-foreground">Firma del servidor</p>
                  <FormField
                    control={form.control}
                    name="employeeSignatureDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Fecha</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} value={field.value ?? ''} min={watchedActionDate || undefined} disabled={isBusy} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="employeeSignatureTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Hora</FormLabel>
                        <FormControl>
                          <Input type="time" {...field} value={field.value ?? ''} disabled={isBusy} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}
            </div>
          </fieldset>
          </>}

          {/* ══════════════════════════════════════════
              PASO 2: Posición y Sustento
          ══════════════════════════════════════════ */}
          {(isEdit || wizardStep === 2) && <>

          {/* ── Posición Origen ── */}
          {!actionRequiresUserCreation && <fieldset className="border rounded-lg p-4 space-y-4">
            <legend className="text-sm font-semibold px-1">Posición Origen</legend>
            <div className="grid grid-cols-1 grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="originDepartmentId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Departamento</FormLabel>
                    <FormControl>
                      <DepartmentSelect
                        value={field.value ?? null}
                        onChange={(id) => field.onChange(id)}
                        disabled={isLoading || isBusy}
                        placeholder="Ninguno"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="originJobId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cargo</FormLabel>
                    <FormControl>
                      <JobSelect
                        value={field.value ?? null}
                        onChange={(id) => field.onChange(id)}
                        disabled={isLoading || isBusy}
                        placeholder="Ninguno"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="originBudgetCode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Partida del Puesto</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ''} disabled={isBusy} maxLength={50} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="originBudgetProgramCode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Código Presupuestario</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ''} disabled={isBusy} maxLength={DB_FIELD_LIMITS.personnelActions.originBudgetProgramCode} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {/* Proceso institucional y nivel de gestión de la situación de ORIGEN: en una acción nueva se
                  precargan con la situación vigente del empleado (su acción más reciente) y esos valores quedan de solo
                  lectura; si el empleado no tiene ninguno, el campo queda vacío y habilitado para elegirlo (y lo elegido
                  sigue editable). Al corregir o ingresar un histórico (allowOriginRmuEdit) siempre son editables. */}
              <FormField
                control={form.control}
                name="originInstitutionalProcess"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Proceso Institucional</FormLabel>
                    <Select
                      disabled={isBusy || (!allowOriginRmuEdit && (autoFilledOrigin.process || savedOrigin.process))}
                      value={field.value ? String(field.value) : 'none'}
                      onValueChange={(v) => field.onChange(v === 'none' ? null : Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="— Sin categoría —" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">— Sin categoría —</SelectItem>
                        {institutionalProcessOptions.map((t) => {
                          const id = String(t.typeID ?? (t as any).typeId);
                          return (
                            <SelectItem key={id} value={id}>
                              {t.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="originManagementLevel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nivel de Gestión</FormLabel>
                    <Select
                      disabled={isBusy || (!allowOriginRmuEdit && (autoFilledOrigin.level || savedOrigin.level))}
                      value={field.value ? String(field.value) : 'none'}
                      onValueChange={(v) => field.onChange(v === 'none' ? null : Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="— Sin categoría —" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">— Sin categoría —</SelectItem>
                        {managementLevelOptions.map((t) => {
                          const id = String(t.typeID ?? (t as any).typeId);
                          return (
                            <SelectItem key={id} value={id}>
                              {t.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {/* Lugar de trabajo de la situación de ORIGEN: se precarga con el de la acción más reciente del empleado; si no
                  tiene, queda vacío y habilitado. Al corregir o ingresar un histórico siempre es editable. */}
              <FormField
                control={form.control}
                name="originWorkplace"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Lugar de Trabajo</FormLabel>
                    <Select
                      disabled={isBusy || (!allowOriginRmuEdit && (autoFilledOrigin.workplace || savedOrigin.workplace))}
                      value={field.value ? String(field.value) : 'none'}
                      onValueChange={(v) => field.onChange(v === 'none' ? null : Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="— Sin categoría —" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">— Sin categoría —</SelectItem>
                        {workplaceOptions.map((t) => {
                          const id = String(t.typeID ?? (t as any).typeId);
                          return (
                            <SelectItem key={id} value={id}>
                              {t.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="previousRmu"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>RMU</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.01"
                        value={field.value ?? ''}
                        onChange={(e) => field.onChange(e.target.value === '' ? null : Number(e.target.value))}
                        readOnly={!allowOriginRmuEdit}
                        disabled={!allowOriginRmuEdit || isBusy}
                        className={allowOriginRmuEdit ? undefined : 'bg-muted'}
                        placeholder={allowOriginRmuEdit ? '0.00' : 'Auto'}
                        min={0}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </fieldset>}

          {/* ── Posición Destino ── */}
          <fieldset className="border rounded-lg p-4 space-y-4">
            <legend className="text-sm font-semibold px-1">Posición Destino</legend>
            <div className="grid grid-cols-1 grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="destinationDepartmentId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Departamento</FormLabel>
                    <FormControl>
                      <DepartmentSelect
                        value={field.value ?? null}
                        onChange={(id) => field.onChange(id)}
                        disabled={isLoading || isBusy}
                        placeholder="Ninguno"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="destinationJobId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Cargo</FormLabel>
                    <FormControl>
                      <JobSelect
                        value={field.value ?? null}
                        onChange={(id) => field.onChange(id)}
                        disabled={isLoading || isBusy}
                        placeholder="Ninguno"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="destinationBudgetCode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Partida del Puesto</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ''} disabled={isBusy} maxLength={50} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="destinationBudgetProgramCode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Código Presupuestario</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ''} disabled={isBusy} maxLength={DB_FIELD_LIMITS.personnelActions.destinationBudgetProgramCode} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {/* Clasificación de la situación PROPUESTA (destino). Se imprime en el documento como
                  PROPOSED_INSTITUTIONAL_PROCESS / PROPOSED_MANAGEMENT_LEVEL. */}
              {/* Proceso Institucional */}
              <FormField
                control={form.control}
                name="institutionalProcess"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Proceso Institucional</FormLabel>
                    <Select
                      disabled={isBusy}
                      value={field.value ? String(field.value) : 'none'}
                      onValueChange={(v) => field.onChange(v === 'none' ? null : Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="— Sin categoría —" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">— Sin categoría —</SelectItem>
                        {institutionalProcessOptions.map((t) => {
                          const id = String(t.typeID ?? (t as any).typeId);
                          return (
                            <SelectItem key={id} value={id}>
                              {t.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Nivel de Gestión */}
              <FormField
                control={form.control}
                name="managementLevel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nivel de Gestión</FormLabel>
                    <Select
                      disabled={isBusy}
                      value={field.value ? String(field.value) : 'none'}
                      onValueChange={(v) => field.onChange(v === 'none' ? null : Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="— Sin categoría —" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">— Sin categoría —</SelectItem>
                        {managementLevelOptions.map((t) => {
                          const id = String(t.typeID ?? (t as any).typeId);
                          return (
                            <SelectItem key={id} value={id}>
                              {t.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Lugar de Trabajo (situación propuesta) — la situación actual se calcula
                  sola en el documento a partir de la acción anterior del empleado. */}
              <FormField
                control={form.control}
                name="workplace"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Lugar de Trabajo</FormLabel>
                    <Select
                      disabled={isBusy}
                      value={field.value ? String(field.value) : 'none'}
                      onValueChange={(v) => field.onChange(v === 'none' ? null : Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="— Sin categoría —" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">— Sin categoría —</SelectItem>
                        {workplaceOptions.map((t) => {
                          const id = String(t.typeID ?? (t as any).typeId);
                          return (
                            <SelectItem key={id} value={id}>
                              {t.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="newRmu"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>RMU Nuevo</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.01"
                        {...field}
                        value={field.value ?? ''}
                        disabled={isBusy}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </fieldset>

          {/* ── Sustento ── */}
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="legalBasis"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Base Legal</FormLabel>
                  <FormControl>
                    <Textarea {...field} value={field.value ?? ''} rows={2} disabled={isBusy} maxLength={500} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Motivo</FormLabel>
                  <FormControl>
                    <Textarea {...field} value={field.value ?? ''} rows={2} disabled={isBusy} maxLength={1000} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="observations"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observaciones</FormLabel>
                  <FormControl>
                    <Textarea {...field} value={field.value ?? ''} rows={3} disabled={isBusy} maxLength={1000} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          </>}

          {/* ══════════════════════════════════════════
              PASO 3: Responsables del Documento
          ══════════════════════════════════════════ */}
          {(isEdit || wizardStep === 3) && <>

          {/* ── Responsables del Documento ── */}
          <fieldset className="border rounded-lg p-4 space-y-4">
            <legend className="text-sm font-semibold px-1">Responsables del Documento</legend>
            <p className="text-xs text-muted-foreground -mt-2">
              Busca por nombre, cédula o cargo. Si se dejan en blanco, se resolverán automáticamente desde las Autoridades de Departamento.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(
                [
                  { name: 'dthDirectorId',        label: 'Director de Talento Humano' },
                  { name: 'authorityNominatorId',  label: 'Autoridad Nominadora' },
                  { name: 'elaboratorId',          label: 'Responsable de Elaboración' },
                  { name: 'reviewerId',            label: 'Responsable de Revisión' },
                  { name: 'registrarId',           label: 'Responsable de Registro y Control' },
                ] as const
              ).map(({ name, label }) => (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{label}</FormLabel>
                      <FormControl>
                        <EmployeeCombobox
                          value={field.value ?? null}
                          onSelect={(id) => field.onChange(id)}
                          disabled={isBusy}
                          showAuthorityBadge
                          includeInactive={allowInactiveEmployees}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
            </div>
          </fieldset>

          </>}

          {/* ── Botones de acción ── */}
          <div className="flex justify-between gap-3 flex-wrap pt-2 border-t">
            <div className="flex gap-2 flex-wrap">
              <Button type="button" variant="outline" onClick={onCancel} disabled={isBusy}>
                Cancelar
              </Button>
              {!isEdit && wizardStep > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setWizardStep((s) => s - 1)}
                  disabled={isBusy}
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Anterior
                </Button>
              )}
            </div>

            <div className="flex gap-2 flex-wrap">
              {isEdit ? (
                <Button type="submit" disabled={isBusy || isLoading}>
                  {isBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Guardar Cambios
                </Button>
              ) : wizardStep < STEPS.length ? (
                <Button
                  type="button"
                  onClick={() => setWizardStep((s) => s + 1)}
                  disabled={isBusy || isLoading || !canProceedStep(wizardStep)}
                >
                  Siguiente
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={submitDraft}
                    disabled={isBusy || isLoading}
                  >
                    {isBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    <Save className="mr-2 h-4 w-4" />
                    Guardar Borrador
                  </Button>
                  <Button
                    type="button"
                    onClick={submitAndGenerate}
                    disabled={isBusy || isLoading}
                  >
                    {isBusy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    <FileText className="mr-2 h-4 w-4" />
                    Crear y Generar Documento
                  </Button>
                </>
              )}
            </div>
          </div>
        </form>
      </Form>

      {/* Dialog de selección de empleado (persona con múltiples registros) */}
      <EmployeeSelectDialog
        open={employeeSelectOpen}
        candidates={employeeCandidates}
        onSelect={handleEmployeeSelect}
        onCancel={handleEmployeeSelectCancel}
      />
    </>
  );
}
