import { todayEcuador } from "@/lib/clock";
/**
 * Tipos TypeScript para el Sistema de Reportes
 * Universidad Técnica de Ambato
 */

// ============================================
// Tipos Base
// ============================================

export type ReportType =
  | 'employees'
  | 'attendance'
  | 'departments'
  | 'attendancesumary'
  // Reportes v2 — sources del usuario
  | 'employees-by-department'
  | 'department-contract-summary'
  | 'schedule-contract-summary'
  // Reportes v2 — AttendanceCalculations
  | 'lateness'
  | 'overtime'
  | 'attendance-cross'
  | 'food-subsidy-summary'
  | 'food-subsidy-by-schedule'
  | 'family-subsidy-summary'
  | 'seniority-bonus-summary'
  | 'attendance-novelties'
  | 'punch-detail'
  | 'punch-device-alerts'
  | 'night-hours-summary'
  | 'teacher-roster'
  | 'overtime-plan-daily'
  | 'overtime-plan-monthly'
  // Reportes v2 — Gestión RH
  | 'contracts'
  | 'active-contracts'
  | 'personnel-actions'
  | 'active-personnel-actions'
  | 'employee-history'
  | 'granted-permissions'
  | 'contract-requests'
  | 'certifications'
  // Reportes v2 — Guardias
  | 'guard-shift-planning'
  | 'guard-location-coverage'
  | 'guard-shift-changes'
  | 'guard-group-roster'
  | 'guard-schedule-matrix'
  // Reportes SIIES (CACES, Instructivo Carga Masiva v2S)
  | 'siies-funcionarios'
  | 'siies-profesores'
  | 'siies-formacion-profesional';

export type ReportFormat = 'pdf' | 'excel' | 'csv';

/**
 * Orientación de página para el PDF generado.
 * - `portrait`  → Vertical  (A4 210×297 mm) — por defecto en la mayoría de reportes.
 * - `landscape` → Horizontal (A4 297×210 mm) — recomendado para reportes con muchas columnas.
 */
export type PageOrientation = 'portrait' | 'landscape';

// ============================================
// Filtros de Reportes
// ============================================

export interface ReportFilter {
  startDate?: string;
  endDate?: string;
  departmentId?: number;
  employeeId?: number;
  employeeType?: string;
  /** ID del tipo de empleado (relación con la tabla de tipos de empleado). */
  employeeTypeId?: number;
  /** ID del tipo de contrato (tbl_ContractType). Filtro para contratos vigentes. */
  contractTypeId?: number;
  /** TypeId del régimen laboral (ref_Types categoría LABOR_REGIME). */
  laborRegimeId?: number;
  /** TypeId del tipo de dependencia (ref_Types categoría DEPARTMENT_TYPE). */
  departmentTypeId?: number;
  /** TypeId del ámbito de dependencia (ref_Types categoría DEPARTMENT_SCOPE). */
  departmentScopeId?: number;
  /** EmployeeId del empleado que creó el contrato. */
  createdByEmployeeId?: number;
  /** ID del tipo de acción de personal (tbl_PersonnelActionTypes). */
  actionTypeId?: number;
  isActive?: boolean;
  includeInactive?: boolean;
  /** Excluye a los cargos de horario rotativo (guardias y supervisor, parámetro GUARD_JOB_NAMES). Hoy: Horas Nocturnas. */
  excludeGuards?: boolean;
  /** Filtra por estado (contratos, acciones, permisos, solicitudes, certificaciones). */
  status?: string;
  /** ID de la ubicación de servicio de guardias (tbl_GuardServiceLocations). */
  locationId?: number;
  /** ID del grupo de rotación de guardias (tbl_GuardRotationGroups). */
  groupId?: number;
  /** Reporte de personal docente: TITULAR (por defecto) o NO_TITULAR (contrato ocasional). */
  teacherKind?: 'TITULAR' | 'NO_TITULAR';
  /** TypeId de la categoría académica (ref_Types ACADEMIC_CATEGORY). Usado por el reporte de docentes titulares. */
  categoryTypeId?: number;
  /** TypeId del nivel académico (ref_Types ACADEMIC_LEVEL). Usado por el reporte de docentes titulares. */
  levelTypeId?: number;
  /** TypeId de la dedicación (ref_Types ACADEMIC_DEDICATION). Usado por el reporte de docentes titulares. */
  dedicationTypeId?: number;
  orientation?: PageOrientation;
  /**
   * Tipo de identificación para los reportes SIIES — segrega la matriz de CEDULA de la de PASAPORTE.
   * En SIIES Funcionarios, TODOS (valor por defecto) trae ambos en un solo archivo para revisión
   * interna: SIIES exige cargarlos por separado. SIIES Profesores solo admite CEDULA (por defecto) o PASAPORTE.
   */
  identType?: 'CEDULA' | 'PASAPORTE' | 'TODOS';
  /** Filtra por número de identificación exacto (cédula o pasaporte), para un solo registro. */
  identification?: string;
  /** Búsqueda parcial por cédula o nombre completo (contiene, no exacta). Usado por el resumen de atrasos y novedades de asistencia. */
  searchText?: string;
  /** Reporte detallado de picadas: true = solo jornadas con atraso, false = solo sin atraso, ausente = todas. */
  hasLateness?: boolean;
  /** Filtra la pantalla de novedades de asistencia por un solo tipo (ej. "LATE_ARRIVAL"). Vacío = todos. */
  noveltyType?: string;
  /**
   * Período académico (ej. "47", "48") — usado por SIIES Profesores para la matriz 5.4
   * (Distribución de Horas). Vacío = usa el período más reciente disponible por profesor.
   */
  periodCode?: string;
  /** Año calendario (ej. 2026) — usado por el resumen mensual de horas extra en vez de un rango de fechas. Vacío = todos los años. */
  year?: number;
  /** Mes calendario (1-12) — usado junto a `year` por el resumen mensual de horas extra. Vacío = todos los meses del año filtrado. */
  month?: number;
  /** Rota 90° el texto de las cabeceras del PDF. Por defecto horizontal (false). */
  verticalHeaders?: boolean;
  /** Si es false, la cabecera del PDF aparece solo en la primera página. Por defecto true. */
  repeatHeaderOnEveryPage?: boolean;
}

// ============================================
// Configuración de Reportes
// ============================================

export interface ReportConfig {
  type: ReportType;
  title: string;
  description: string;
  icon: string;
  availableFormats: ReportFormat[];
  availableFilters: (keyof ReportFilter)[];
  /** Valores con los que arranca el panel de filtros (ej. solo activos). Opcional: sin él arranca vacío. */
  defaultFilter?: Partial<ReportFilter>;
  /** Arranca con Fecha Inicio/Fin = mes en curso de Ecuador (hasta hoy), en vez de vacías. */
  defaultToCurrentMonth?: boolean;
  /** Opciones estáticas de estado (se usa cuando los valores no están en ref_Types). */
  statusOptions?: { value: string; label: string }[];
  /**
   * Categoría de ref_Types para cargar opciones de estado dinámicamente.
   * Cuando está presente, tiene prioridad sobre statusOptions.
   * Ej: 'CONTRACT_STATUS', 'PERSONNEL_ACTION_STATUS'.
   */
  statusCategory?: string;
  /**
   * Timeout (ms) para las llamadas de preview/download de este reporte.
   * Si no se especifica, se usa API_CONFIG.TIMEOUT (30s).
   * Útil para reportes con muchas filas/columnas que legítimamente tardan más.
   */
  timeoutMs?: number;
}

// Configuraciones predefinidas de reportes
export const REPORT_CONFIGS: Record<ReportType, ReportConfig> = {
  // ── Reportes v1 ────────────────────────────────────────────────────────────
  employees: {
    type: 'employees',
    title: 'Reporte de Empleados',
    description: 'Información completa de empleados, salarios y contratos',
    icon: 'Users',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'departmentId', 'isActive', 'laborRegimeId']
  },
  attendance: {
    type: 'attendance',
    title: 'Reporte de Asistencia',
    description: 'Registros de entrada/salida y horas trabajadas',
    icon: 'Clock',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'employeeId', 'departmentId', 'laborRegimeId'],
    defaultToCurrentMonth: true,
  },
  departments: {
    type: 'departments',
    title: 'Reporte de Departamentos',
    description: 'Estadísticas y resumen por departamento',
    icon: 'Building',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['includeInactive']
  },
  attendancesumary: {
    type: 'attendancesumary',
    title: 'Reporte de Resumen de Asistencias',
    description: 'Estadísticas y resumen consolidado de asistencia por empleado',
    icon: 'ClipboardList',
    availableFormats: ['pdf', 'excel'],
    // 'orientation' se incluye porque este reporte tiene 15 columnas y necesita
    // que el usuario pueda elegir entre horizontal (por defecto) o vertical.
    availableFilters: ['startDate', 'endDate', 'employeeId', 'employeeTypeId', 'orientation']
  },

  // ── Reportes v2 — sources del usuario ──────────────────────────────────────
  'employees-by-department': {
    type: 'employees-by-department',
    title: 'Empleados por Dependencia',
    description: 'Listado detallado de empleados agrupado por dependencia organizacional',
    icon: 'Users',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['departmentId', 'employeeTypeId', 'isActive', 'laborRegimeId', 'orientation']
  },
  'department-contract-summary': {
    type: 'department-contract-summary',
    title: 'Resumen por Dependencia y Contrato',
    description: 'Resumen consolidado de empleados agrupado por dependencia y tipo de contrato',
    icon: 'Building2',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['departmentId', 'employeeTypeId', 'isActive', 'laborRegimeId', 'orientation']
  },
  'schedule-contract-summary': {
    type: 'schedule-contract-summary',
    title: 'Resumen por Horario y Contrato',
    description: 'Resumen consolidado de empleados agrupado por horario asignado y tipo de contrato',
    icon: 'CalendarClock',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['departmentId', 'employeeTypeId', 'isActive', 'laborRegimeId', 'departmentTypeId', 'departmentScopeId', 'orientation']
  },

  // ── Reportes v2 — AttendanceCalculations ───────────────────────────────────
  lateness: {
    type: 'lateness',
    title: 'Reporte de Atrasos',
    description: 'Detalle de atrasos, tardanzas y salidas anticipadas por empleado en el período',
    icon: 'AlarmClock',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'employeeId', 'departmentId', 'laborRegimeId', 'orientation'],
    defaultToCurrentMonth: true,
  },
  overtime: {
    type: 'overtime',
    title: 'Reporte de Horas Extras',
    description: 'Horas extras ordinarias, nocturnas, feriado y fuera de horario por empleado',
    icon: 'Timer',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'employeeId', 'departmentId', 'laborRegimeId', 'orientation'],
    defaultToCurrentMonth: true,
  },
  'attendance-cross': {
    type: 'attendance-cross',
    title: 'Reporte Cruzado de Asistencia',
    description: 'Vista consolidada: horas trabajadas, permisos, vacaciones, justificaciones y licencias',
    icon: 'LayoutGrid',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'employeeId', 'departmentId', 'laborRegimeId', 'orientation'],
    defaultToCurrentMonth: true,
    // Reporte con muchas columnas/filas: puede superar el timeout default de 30s.
    timeoutMs: 120_000,
  },
  'food-subsidy-summary': {
    type: 'food-subsidy-summary',
    title: 'Subsidio de Alimentación',
    description: 'Días efectivamente laborados por empleado en el período multiplicados por el valor diario parametrizado del subsidio de alimentación',
    icon: 'Utensils',
    availableFormats: ['pdf', 'excel'],
    // No filtra por régimen por defecto (el subsidio ya solo aplica a Código de Trabajo);
    // se deja como filtro opcional junto con dependencia, empleado y cédula.
    availableFilters: ['startDate', 'endDate', 'departmentId', 'laborRegimeId', 'employeeId', 'orientation'],
  },
  'food-subsidy-by-schedule': {
    type: 'food-subsidy-by-schedule',
    title: 'Subsidio de Alimentación por Horario',
    description: 'Detalle por jornada trabajada de cada empleado que calificó para el subsidio de alimentación en el período, con fecha y horario, ordenado por nombre',
    icon: 'Clock',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'departmentId', 'laborRegimeId', 'employeeId', 'orientation'],
  },
  'attendance-novelties': {
    type: 'attendance-novelties',
    title: 'Novedades de Asistencia',
    description: 'Ausencias injustificadas, atrasos, salidas anticipadas, ajustes manuales, horas fuera de horario, recuperaciones y reemplazos de guardia, con observación estándar por caso',
    icon: 'AlertTriangle',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'departmentId', 'laborRegimeId', 'employeeId', 'orientation'],
  },
  'punch-detail': {
    type: 'punch-detail',
    title: 'Reporte detallado de picadas',
    description: 'Por persona y día: horario programado, si tiene almuerzo, las cuatro picadas (entrada, salida a almuerzo, regreso y salida), minutos de atraso y si tuvo atraso. Incluye días sin picadas; rango máximo de 31 días',
    icon: 'Fingerprint',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'departmentId', 'laborRegimeId', 'employeeId', 'orientation'],
  },
  'punch-device-alerts': {
    type: 'punch-device-alerts',
    title: 'Alertas de dispositivo compartido en picadas',
    description: 'Picadas web en las que otra persona ya había picado desde el mismo dispositivo dentro de la ventana configurada (requiere el permiso de consulta del control de picadas)',
    icon: 'Fingerprint',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'departmentId', 'orientation'],
  },
  'night-hours-summary': {
    type: 'night-hours-summary',
    title: 'Horas Nocturnas por Empleado',
    description: 'Total de horas nocturnas trabajadas por empleado en el período, según la ventana horaria nocturna parametrizada (19:00-06:00)',
    icon: 'Moon',
    availableFormats: ['pdf', 'excel'],
    // No filtra por régimen por defecto (la jornada nocturna no es exclusiva de un
    // tipo de contrato, a diferencia del subsidio de alimentación); queda como
    // filtro opcional junto con dependencia, empleado y cédula.
    availableFilters: ['startDate', 'endDate', 'departmentId', 'laborRegimeId', 'employeeId', 'excludeGuards', 'orientation'],
    // Los guardias y su supervisor tienen horario rotativo: la noche es parte normal de su jornada y taparía al resto.
    defaultFilter: { excludeGuards: true },
  },
  'teacher-roster': {
    type: 'teacher-roster',
    title: 'Personal Docente',
    description: 'Docentes titulares (categoría, nivel, dedicación y número de documento de la acción de personal) o no titulares (dedicación, tipo y número de contrato, vigencia). Elige el tipo de docente; filtra por dependencia, dedicación y estado (en no titulares: contrato vigente o vencido). El RMU se incluye solo para quienes tienen permiso sobre el historial de sueldos',
    icon: 'BadgeCheck',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['teacherKind', 'departmentId', 'categoryTypeId', 'levelTypeId', 'dedicationTypeId', 'isActive', 'orientation'],
    // Igual que la página: por defecto titulares y solo activos (Todos/Inactivos se eligen en el filtro Estado).
    defaultFilter: { teacherKind: 'TITULAR', isActive: true },
  },
  'overtime-plan-daily': {
    type: 'overtime-plan-daily',
    title: 'Horas Extra Planificado vs. Ejecutado (Diario)',
    description: 'Detalle día por día de los planes de horas extra: cuota planificada, horas ejecutadas, estado del plan y estado de aprobación/pago',
    icon: 'CalendarClock',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'departmentId', 'employeeId', 'orientation'],
  },
  'overtime-plan-monthly': {
    type: 'overtime-plan-monthly',
    title: 'Horas Extra Planificado vs. Ejecutado (Mensual)',
    description: 'Resumen mensual por empleado: horas planificadas y ejecutadas sumadas de todos sus planes de horas extra en cada mes. Filtra por año y mes, no por rango de fechas',
    icon: 'CalendarRange',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['year', 'month', 'departmentId', 'employeeId', 'orientation'],
  },
  'family-subsidy-summary': {
    type: 'family-subsidy-summary',
    title: 'Subsidio de Cargas Familiares',
    description: 'Cantidad de cargas familiares aprobadas que califican por empleado (menores de la edad tope, o cualquier edad con discapacidad) multiplicada por el valor base parametrizado',
    icon: 'Users',
    availableFormats: ['pdf', 'excel'],
    // includeInactive: por defecto solo empleados activos (ver FamilySubsidyReportSource.cs).
    availableFilters: ['startDate', 'endDate', 'departmentId', 'laborRegimeId', 'employeeId', 'includeInactive', 'orientation'],
  },
  'seniority-bonus-summary': {
    type: 'seniority-bonus-summary',
    title: 'Subsidio por Antigüedad',
    description: 'RMU actual por empleado multiplicado por el porcentaje parametrizado y los años completos de antigüedad (Cláusula 28, Décimo Octavo Contrato Colectivo)',
    icon: 'CalendarClock',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['departmentId', 'laborRegimeId', 'employeeId', 'includeInactive', 'orientation'],
  },

  // ── Gestión RH ────────────────────────────────────────────────────────────
  contracts: {
    type: 'contracts',
    title: 'Reporte de Contratos',
    description: 'Contratos de personal con filtro por estado, departamento y período',
    icon: 'FileText',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'departmentId', 'laborRegimeId', 'status', 'orientation'],
    statusCategory: 'CONTRACT_STATUS',
  },
  'active-contracts': {
    type: 'active-contracts',
    title: 'Contratos Vigentes',
    description: 'Contratos activos a la fecha actual con filtro por tipo, régimen y creador',
    icon: 'FileCheck',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['departmentId', 'contractTypeId', 'laborRegimeId', 'createdByEmployeeId', 'status', 'orientation'],
    statusCategory: 'CONTRACT_STATUS',
  },
  'personnel-actions': {
    type: 'personnel-actions',
    title: 'Reporte de Acciones de Personal',
    description: 'Todas las acciones de personal con filtro por estado y período',
    icon: 'ClipboardSignature',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'employeeId', 'laborRegimeId', 'status', 'orientation'],
    statusCategory: 'PERSONNEL_ACTION_STATUS',
  },
  'active-personnel-actions': {
    type: 'active-personnel-actions',
    title: 'Acciones de Personal Vigentes',
    description: 'Acciones de movimiento, ingreso y económicas vigentes con filtro por período y empleado',
    icon: 'ClipboardCheck',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'employeeId', 'departmentId', 'actionTypeId', 'laborRegimeId', 'status', 'orientation'],
    statusCategory: 'PERSONNEL_ACTION_STATUS',
  },
  'employee-history': {
    type: 'employee-history',
    title: 'Historial del Empleado',
    description: 'Contratos y acciones de cambio de puesto por empleado (excluye disciplinarias)',
    icon: 'History',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['employeeId', 'departmentId', 'laborRegimeId', 'orientation'],
  },
  'granted-permissions': {
    type: 'granted-permissions',
    title: 'Reporte de Permisos Otorgados',
    description: 'Permisos de personal con filtro por estado, período y departamento',
    icon: 'CalendarCheck',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'employeeId', 'departmentId', 'status', 'orientation'],
    statusOptions: [
      { value: 'APPROVED', label: 'Aprobados' },
      { value: 'PENDING', label: 'Pendientes' },
      { value: 'REJECTED', label: 'Rechazados' },
    ]
  },
  'contract-requests': {
    type: 'contract-requests',
    title: 'Reporte de Solicitudes de Contrato',
    description: 'Solicitudes de contratación por departamento con avance de cumplimiento',
    icon: 'FilePlus',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'departmentId', 'status', 'orientation'],
    statusCategory: 'CONTRACT_REQUEST_STATUS',
  },
  certifications: {
    type: 'certifications',
    title: 'Reporte de Certificaciones Financieras',
    description: 'Certificaciones de disponibilidad presupuestaria con selección de estado',
    icon: 'BadgeCheck',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'status', 'orientation'],
    statusCategory: 'FIN_CERT_STATUS',
  },

  // ── Reportes v2 — Guardias ────────────────────────────────────────────────
  'guard-shift-planning': {
    type: 'guard-shift-planning',
    title: 'Planificación de Turnos de Guardias',
    description: 'Detalle de turnos asignados por guardia, grupo y ubicación en un período',
    icon: 'CalendarRange',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'groupId', 'locationId', 'employeeId', 'status', 'orientation'],
    statusOptions: [
      { value: 'Activo', label: 'Activo' },
      { value: 'Reemplazado', label: 'Reemplazado' },
      { value: 'Ausente', label: 'Ausente' },
    ],
  },
  'guard-location-coverage': {
    type: 'guard-location-coverage',
    title: 'Cobertura de Guardias por Ubicación',
    description: 'Cantidad de guardias asignados por ubicación, fecha y turno; resalta ubicaciones sin cobertura',
    icon: 'MapPin',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'locationId', 'orientation'],
  },
  'guard-shift-changes': {
    type: 'guard-shift-changes',
    title: 'Cambios de Turno y Reemplazos',
    description: 'Intercambios, ausencias y reemplazos de guardias con estado de aprobación',
    icon: 'ArrowLeftRight',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'groupId', 'locationId', 'employeeId', 'status', 'orientation'],
    statusOptions: [
      { value: 'Pendiente', label: 'Pendiente' },
      { value: 'Aprobado', label: 'Aprobado' },
      { value: 'Rechazado', label: 'Rechazado' },
    ],
  },
  'guard-group-roster': {
    type: 'guard-group-roster',
    title: 'Guardias por Grupo y Ubicación',
    description: 'Listado de guardias activos con su grupo, ubicación asignada y período de rotación vigente',
    icon: 'Users',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['groupId', 'locationId', 'orientation'],
  },
  'guard-schedule-matrix': {
    type: 'guard-schedule-matrix',
    title: 'Cronograma Matricial de Guardias',
    description: 'Cronograma imprimible: filas = guardias, columnas = fechas, celdas = turno (M/T/N/L)',
    icon: 'LayoutGrid',
    availableFormats: ['pdf', 'excel'],
    availableFilters: ['startDate', 'endDate', 'groupId', 'locationId', 'orientation'],
  },

  // ── Reportes SIIES (CACES, Instructivo Carga Masiva v2S) ──────────────────
  'siies-funcionarios': {
    type: 'siies-funcionarios',
    title: 'SIIES - Funcionarios',
    // description: 'Matrices 5.7/5.8 del Instructivo CACES. Por defecto trae Cédula y Pasaporte juntos en un solo archivo (solo para revisión: SIIES exige cargarlos por separado). Use el filtro "Tipo de identificación" para elegir solo Cédula (matriz 5.7) o solo Pasaporte (matriz 5.8) al generar el archivo de carga. "Fecha Inicio"/"Fecha Fin" activan búsqueda histórica: trae a quien estuvo vigente (régimen, contrato o acción de personal) en algún momento del rango. Siempre incluye activos e inactivos — el reporte debe reflejar a todos los que laboraron en el período, sin importar su estado actual. Exporta CSV UTF-8 con separador ";".',
    description: '',
    icon: 'FileSpreadsheet',
    availableFormats: ['pdf', 'csv'],
    availableFilters: ['startDate', 'endDate', 'identType', 'identification', 'verticalHeaders', 'repeatHeaderOnEveryPage'],
  },
  'siies-profesores': {
    type: 'siies-profesores',
    title: 'SIIES - Profesores',
    // description: 'Matrices 5.2/5.3 (Contratos IES) y 5.4 (Distribución Horas) fusionadas. Use el filtro "Tipo de identificación" para elegir Cédula o Pasaporte — cada exportación genera un único archivo, nunca mezclados. El filtro "Período académico" controla la matriz 5.4 (vacío = período más reciente por profesor). "Fecha Inicio"/"Fecha Fin" activan búsqueda histórica: trae a quien trabajó en algún momento del rango (según distributivo de horas cargado) — no se combina con "Período académico". Siempre incluye activos e inactivos. Exporta CSV UTF-8 con separador ";".',
    description: '',
    icon: 'FileSpreadsheet',
    availableFormats: ['pdf', 'csv'],
    availableFilters: ['startDate', 'endDate', 'identType', 'identification', 'periodCode', 'verticalHeaders', 'repeatHeaderOnEveryPage'],
  },
  'siies-formacion-profesional': {
    type: 'siies-formacion-profesional',
    title: 'SIIES - Formación Profesional',
    // description: 'Matriz 5.5 del Instructivo CACES (Formación Profesional Terminado). Una fila por título académico de cada docente, con nombres y dependencia. El filtro "Período académico" limita la lista a profesores con actividad en ese período (vacío = todos). "Fecha Inicio"/"Fecha Fin" activan búsqueda histórica equivalente por rango de fechas — no se combina con "Período académico". Siempre incluye activos e inactivos. Exporta CSV UTF-8 con separador ";".',
    description: '',
    icon: 'FileSpreadsheet',
    availableFormats: ['pdf', 'csv'],
    availableFilters: ['startDate', 'endDate', 'identification', 'periodCode', 'verticalHeaders', 'repeatHeaderOnEveryPage'],
  },
};

// ============================================
// Parámetros de Descarga/Preview
// ============================================

export interface DownloadReportParams {
  type: ReportType;
  format: ReportFormat;
  filter?: ReportFilter;
  preview?: boolean;
}

// ============================================
// Respuestas de API
// ============================================

export interface PreviewResponse {
  success: boolean;
  data: string; // Base64
  message?: string;
}

export interface DownloadResponse {
  data: Blob;
}

// ============================================
// Auditoría de Reportes
// ============================================

export interface ReportAudit {
  id: number;
  userId: string;
  userEmail: string;
  reportType: string;
  reportFormat: 'PDF' | 'Excel';
  filtersApplied?: string;
  generatedAt: string;
  fileSizeBytes?: number;
  generationTimeMs?: number;
  clientIp?: string;
  success: boolean;
  errorMessage?: string;
  fileName?: string;
}

export interface ReportAuditFilter {
  startDate?: string;
  endDate?: string;
  reportType?: string;
  userId?: string;
  top?: number;
}

// ============================================
// Estado del Hook
// ============================================

export interface UseReportState {
  isDownloading: boolean;
  isPreviewing: boolean;
  previewData: string | null;
  error: Error | null;
}

// ============================================
// Utilidades
// ============================================

/**
 * Sufijo del nombre de archivo con el alcance de un reporte SIIES: el rango de fechas (aaaammdd_aaaammdd) o, si se eligió un período
 * académico, su código. El CSV de SIIES no puede llevar el rango en un encabezado (su primera fila es la de columnas), así que el
 * rango va en el nombre. Vacío para los demás reportes o cuando no hay rango ni período.
 */
function getSiiesScopeSuffix(type: ReportType, filter?: ReportFilter): string {
  if (!type.startsWith('siies-') || !filter) return '';

  const compact = (d: string) => d.slice(0, 10).replace(/-/g, '');
  if (filter.startDate && filter.endDate) return `_${compact(filter.startDate)}_${compact(filter.endDate)}`;

  const period = filter.periodCode?.trim().replace(/[^A-Za-z0-9-]+/g, '-');
  return period ? `_periodo-${period}` : '';
}

/**
 * Obtiene el nombre de archivo para un reporte. En los reportes SIIES incluye el rango de fechas o el período académico elegido.
 */
export function getReportFileName(type: ReportType, format: ReportFormat, filter?: ReportFilter): string {
  const date = todayEcuador();
  const ext = format === 'excel' ? 'xlsx' : format;
  return `reporte-${type}${getSiiesScopeSuffix(type, filter)}-${date}.${ext}`;
}

/**
 * Obtiene el MIME type para un formato
 */
export function getReportMimeType(format: ReportFormat): string {
  if (format === 'pdf') return 'application/pdf';
  if (format === 'csv') return 'text/csv';
  return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
}

/**
 * Formatea el tamaño de archivo
 */
export function formatBytes(bytes?: number): string {
  if (!bytes) return 'N/A';
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

/**
 * Capitaliza la primera letra
 */
export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
