/**
 * Punto de entrada centralizado para todas las APIs del sistema.
 *
 * ESTRUCTURA ORGANIZADA POR REVISION FUNCIONAL
 *   src/lib/api/
 *   ├── index.ts                  ← barrel principal
 *   ├── core/                     ← cliente HTTP, configuracion y paginacion
 *   ├── utils/                    ← helpers de errores y token
 *   └── services/
 *       ├── security.ts           ← autenticacion, usuarios, roles, permisos, sesiones
 *       ├── people.ts             ← persona, empleado, departamentos, facultades, vistas
 *       ├── cv.ts                 ← hoja de vida, curriculum, expediente e instituciones
 *       ├── contracts.ts          ← contratos y relaciones contractuales
 *       ├── attendance.ts         ← asistencia, permisos, vacaciones, horarios y recuperacion
 *       ├── planning.ts           ← planificaciones y cambios de horario
 *       ├── payroll.ts            ← nomina y lineas de nomina
 *       ├── calculations.ts       ← calculos de asistencia, descuentos, subsidios y recovery
 *       ├── catalogs.ts           ← tipos de referencia y geografia maestra
 *       ├── documents.ts          ← archivos y documentos
 *       ├── holidays.ts           ← feriados
 *       ├── views.ts              ← vistas SQL expuestas como API
 *       ├── reports.ts            ← generacion/descarga de reportes
 *       ├── system.ts             ← salud, sistema y auditoria
 *       └── departmentAuthorities.ts ← autoridades de departamento
 */

export { apiFetch } from './core/fetch';
export type { ApiResponse, ApiError } from './core/fetch';
export { API_CONFIG, resolveBaseUrl } from './core/config';
export { createApiService, createCrudService } from './core/pagination';
export type { PagedRequest, PagedResult } from './core/pagination';

export { handleApiError, parseApiError, unwrapApiResponse, unwrapServerMessage } from './utils/error-handling';
export { setAuthToken, getAuthToken, buildAuthHeader } from './utils/auth-token';

// Seguridad
export * from './services/security';
export * from './services/userAccessScopes';
export * from './services/employeeLaborRegimes';
export * from './services/signatureProcesses';
export * from './services/signatureDocuments';
export * from './services/signatureValidation';
export * from './services/signatureCallbackEndpoints';

// Personas y estructura organizacional
export {
  PersonasAPI,
  EmpleadosAPI,
  DepartamentosAPI,
  FacultadesAPI,
  VistaEmpleadosAPI,
  VistaDetallesEmpleadosAPI,
} from './services/people';
export type {
  PersonDto,
  PersonCreateDto,
  DinardapRegistroCivilDto,
  ContractTypeStatDto,
  EmployeeCompleteStatsDto,
} from './services/people';

// Hoja de vida / curriculum
export * from './services/cv';
export * from './services/researchProjects';
export * from './services/dinardapQueryLog';
export type { AttendanceCalculationRequestDto as CvAttendanceRequestDto } from './services/cv';

// Planificación masiva de vacaciones
export * from './services/massVacationPlans';
export * from './services/userPreferences';
export * from './services/notifications';
export * from './services/punchPolicy';
export * from './services/adUsers';

// Asistencia
export { 
  MarcacionesAPI,
  MarcacionesEspecializadasAPI,
  JustificacionesMarcacionesAPI,
  CalculosAsistenciaAPI,
  PermisosAPI,
  TiposPermisosAPI,
  OccupationalMedicalAPI,
  VacacionesAPI,
  HorariosAPI,
  HorariosEmpleadosAPI,
  HorasExtrasAPI,
  ConfigHorasExtrasAPI,
  SubrogacionesAPI,
  PlanesRecuperacionTiempoAPI,
  RegistrosRecuperacionTiempoAPI,
  TimeBalanceAPI,
  TimeAPI,
} from './services/attendance';
export type { TimeResponse, OccMedPendingRequest, OccMedPendingPage } from './services/attendance';

// Contratos y relaciones contractuales
export * from './services/contracts';
export type { PersonnelActionTypeDto } from './services/contracts';

// Planificacion
export {
  TimePlanningsAPI,
  TimePlanningEmployeesAPI,
  TimePlanningExecutionsAPI,
  TimePlanningOverviewAPI,
  ScheduleChangePlansAPI,
} from './services/planning';
export type {
  TimePlanningCreateDTO,
  TimePlanningEmployeeCreateDTO,
  TimePlanningConflict,
  TimePlanningConflictCheckRequest,
  TimePlanningConflictCheckResponse,
  TimePlanningCancelRequest,
  MyTimePlanDto,
  MyTimePlanSummaryDto,
  MyTimePlanExecutionDto,
  TimePlanningOverviewFilter,
  TimePlanningOverviewItem,
  TimePlanningOverviewEmployee,
  TimePlanningOverviewExecution,
  TimePlanningPagedResult,
} from './services/planning';

// Nomina
export { NominaAPI, LineasNominaAPI } from './services/payroll';

// Calculos
export {
  AttendanceCalculationAPI,
  OvertimePriceAPI,
  PayrollDiscountsAPI,
  PayrollSubsidiesAPI,
  RecoveryAPI,
} from './services/calculations';
export type { AttendanceCalculationRequestDto, PayrollPeriodRequestDto } from './services/calculations';

// Vistas
export {
  VwAttendanceDayAPI,
  VwPunchDayAPI,
  VwLeaveWindowsAPI,
  VwEmployeeScheduleAtDateAPI,
  VwDepartmentWithTypeAPI,
  VwJobWithDegreeAndGroupAPI,
  VwJobActivityAPI,
  VwAuthorityAPI,
} from './services/views';
export type {
  VwDepartmentWithType,
  VwJobWithDegreeAndGroup,
  VwJobActivity,
  VwAuthority,
} from './services/views';

// Documentos
export { FileManagementAPI, DocumentsAPI } from './services/documents';
export type { FileUploadResponseDto, FileDeleteResponseDto } from './services/documents';

// Feriados
export { HolidaysAPI } from './services/holidays';
export { SalaryHistoryAPI } from './services/salaryHistory';
export { EmployeeLaborRegimesAPI } from './services/employeeLaborRegimes';
export type { EmployeeLaborRegimeDto } from './services/employeeLaborRegimes';
export type { HolidayResponseDTO } from './services/holidays';

// Catalogos y geografia maestra
export { TiposReferenciaAPI, PaisesAPI, ProvinciasAPI, CantonesAPI, AcademicLadderAPI } from './services/catalogs';
export type { RefType, AcademicLadderDto, AcademicLadderCreateDto, AcademicLadderUpdateDto } from './services/catalogs';

// Identidad visual (logos parametrizables)
export { BrandingAPI } from './services/branding';
export type { BrandKey, BrandAssetInfo, PublicBranding } from './services/branding';

// Sincronización de publicaciones científicas (perfil de investigador, vista previa/confirmación y revisión)
export { ResearcherProfileAPI, PublicationSyncAPI, PublicationReviewAPI } from './services/publicationSync';
export type {
  ResearcherProfileDto,
  SetOrcidResult,
  ResearcherProviderIdDto,
  SyncMissing,
  SyncProviderStatus,
  PublicationSyncReadiness,
  SyncItemStatus,
  SyncCandidate,
  PublicationSyncItem,
  PublicationSyncPreview,
  SyncResolutionAction,
  SyncResolution,
  PublicationSyncResult,
  PublicationApprovalStatus,
  PublicationReviewFilter,
  PublicationReviewItem,
  PublicationReviewSummary,
  PublicationReviewResult,
} from './services/publicationSync';

// Docentes titulares (listado, conteos y reporte)
export { TeacherRosterAPI, NonTitularRosterAPI, TeacherStructuresAPI } from './services/teacherRoster';
export type {
  TeacherRosterFilter,
  NonTitularRosterFilter,
  NonTitularRosterStatus,
  NonTitularRosterItemDto,
  NonTitularRosterSummaryDto,
  TeacherRosterStatus,
  TeacherRosterItemDto,
  TeacherRosterSummaryDto,
  TeacherRosterCountDto,
  TeacherRosterMatrixCellDto,
  TeacherStructureDto,
  TeacherStructureApplyChangeDto,
} from './services/teacherRoster';

// Parametrización de requisitos documentales por trámite
export { TramiteRequirementsAPI } from './services/tramiteRequirements';
export type {
  AccessibleModuleDto,
  TramiteRequirementDto,
  TramiteRequirementCreateDto,
  TramiteRequirementUpdateDto,
} from './services/tramiteRequirements';

// Sistema y reportes
export { HealthAPI, SistemaAPI, AuditoriaAPI } from './services/system';
export type { StatsResponse } from './services/system';
export { reportService, downloadBlob, ReportError } from './services/reports';

// Autoridades de departamento
export { DepartmentAuthoritiesAPI } from './services/departmentAuthorities';

// Aprovisionamiento de Empleados (AD Local → Entra → O365)
export { ProvisioningAPI, LicensesAPI, PROVISIONING_STATUS_ID } from './services/provisioning';
export type {
  UserProvisioningDto,
  CompletePendingResult,
  PasswordResetResult,
  SubscribedSkuDto,
  ProvisioningStatus,
} from './services/provisioning';

// Guardias Rotativos
export {
  GuardServiceLocationsAPI,
  GuardRotationGroupsAPI,
  RotationPatternsAPI,
  GuardCoverageRequirementsAPI,
  GuardShiftPlanningAPI,
  GuardShiftChangesAPI,
  EmployeeAvailabilityAPI,
  GuardAssignmentValidationsAPI,
} from './services/guards';
export type {
  GuardServiceLocationDto,
  GuardServiceLocationTreeDto,
  GuardRotationGroupDto,
  GuardRotationGroupEmployeeDto,
  RotationPatternDto,
  GuardShiftCoverageRequirementDto,
  GuardShiftPlanningDto,
  GuardShiftCalendarItemDto,
  GuardDashboardDto,
  GuardShiftChangeDto,
  EmployeeAvailabilityBlockDto,
  GuardAssignmentValidationDto,
} from '@/types/guards';

// Historial de correcciones (HR.Audit, Action=CORRECTION)
export { AuditAPI } from './services/audit';

// Plantillas de documentos y documentos generados
export {
  PersonnelActionsAPI,
  DocumentTemplatesAPI,
  GeneratedDocumentsAPI,
} from './services/documentTemplates';
export type {
  PersonnelActionDto,
  PersonnelActionCreateDto,
  PersonnelActionUpdateDto,
  PersonnelActionApproveDto,
  DocumentTemplateSummaryDto,
  DocumentTemplateDetailDto,
  DocumentTemplateFieldDto,
  CreateDocumentTemplateRequest,
  UpdateDocumentTemplateRequest,
  CreateDocumentTemplateFieldRequest,
  DocumentTemplateStatus,
  TemplateVersionSummaryDto,
  GeneratedDocumentDto,
  GeneratedDocumentCreateDto,
  GeneratedDocumentApproveDto,
} from './services/documentTemplates';
export type {
  DepartmentAuthorityDto,
  DepartmentAuthorityCreateDto,
  DepartmentAuthorityUpdateDto,
  DepartmentAuthorityDenominationDto,
  DepartmentAuthorityPagedRequest,
} from './services/departmentAuthorities';

// Jobs programados (ejecución manual)
export { ScheduledJobsAPI } from './services/jobs';
export type {
  ScheduledJobInfo,
  ScheduledJobUpdate,
  ScheduledJobRunResult,
  ScheduledJobDefinition,
  ScheduledJobCreate,
  ScheduledJobExecution,
  ScheduledJobHistoryItem,
  JobsPagedResult,
  CronPreview,
} from './services/jobs';
export type {
  ContractExpirationResult,
  StudentEnrollmentSyncResult,
  DinardapSenescytBulkSyncResult,
  DinardapSenescytSyncOneResult,
  DinardapSenescytSyncResponse,
} from './services/jobs';

// Aprovisionamiento académico (estudiantes)
export { StudentProvisioningAPI } from './services/academic/studentProvisioning';

export { EmployeePositionsAPI } from './services/employeePositions';
export type { EmployeePosition } from './services/employeePositions';
