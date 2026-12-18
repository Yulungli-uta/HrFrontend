import { lazy, ComponentType } from "react";
import { Redirect } from "wouter";

export interface RouteConfig {
  path: string;
  component: ComponentType<any>;
  requiredPath?: string;
  requiredRoles?: string[];
  isDocFlow?: boolean;
}

// ============================================
// CODE SPLITTING - Lazy Loading de Páginas
// ============================================

// Dashboard
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const DashboardTH = lazy(() => import("@/pages/DashboardTH"));

// Páginas principales
const PeoplePage = lazy(() => import("@/pages/People"));
const PersonDetail = lazy(() => import("@/pages/PersonDetail"));
const StyleGuide = lazy(() => import("@/pages/StyleGuide"));
const EmployeesPage = lazy(() => import("@/pages/Employees"));
const FacultiesPage = lazy(() => import("@/pages/Faculties"));
const DepartmentsPage = lazy(() => import("@/pages/Departments"));
const ContractsPage = lazy(() => import("@/pages/Contracts"));
const ContractsStartedUnsignedPage = lazy(() => import("@/pages/ContractsStartedUnsigned"));
const PermissionsPage = lazy(() => import("@/pages/Permissions"));
const VacationsPage = lazy(() => import("@/pages/Vacations"));
const VacationBalanceAdjustmentPage = lazy(() => import("@/pages/VacationBalanceAdjustment"));
const LiquidacionesPage = lazy(() => import("@/pages/Liquidaciones"));
const CorrectionsAuditPage = lazy(() => import("@/pages/CorrectionsAudit"));
const AttendancePage = lazy(() => import("@/pages/Attendance"));
const PayrollPage = lazy(() => import("@/pages/Payroll"));
const SchedulesPage = lazy(() => import("@/pages/Schedules"));
const OvertimePage = lazy(() => import("@/pages/Overtime"));
const MyOvertimePlansPage = lazy(() => import("@/pages/MyOvertimePlans"));
const NotificationsPage = lazy(() => import("@/pages/Notifications"));
const OvertimePlanningPage = lazy(() => import("@/pages/OvertimePlanning"));
const ReportsPage = lazy(() => import("@/pages/Reports"));
const JustificationPage = lazy(() => import("@/pages/Justifications"));
const ContractTypePage = lazy(() => import("@/pages/ContractType"));
const PersonnelActionTypesPage = lazy(() => import("@/pages/PersonnelActionTypes"));
const ContractRequestPage = lazy(() => import("@/pages/ContractRequest"));
const ScheduleChangePlansPage = lazy(() => import("@/pages/ScheduleChangePlansPage"));
const CertificationFinancePage = lazy(() => import("@/pages/CertificationFinance"));
const EmployeeSchedulesPage = lazy(() => import("@/pages/EmployeeSchedules"));
const PermissionTypesPage = lazy(() => import("@/pages/PermissionTypes"));
const ApprovalsPermissionsPage = lazy(() => import("@/pages/ApprovalsPermissions"));
const JobActivitiesPage = lazy(() => import("@/pages/JobActivities"));
const ReferenceTypesPage = lazy(() => import("@/pages/ReferenceTypes"));
const InstitutionsPage = lazy(() => import("@/pages/Institutions"));
const KnowledgeAreasPage = lazy(() => import("@/pages/KnowledgeAreas"));
const ParametersPage = lazy(() => import("@/pages/Parameters"));
const GeoLocationsPage = lazy(() => import("@/pages/GeoLocations"));
const TramiteRequirementsPage = lazy(() => import("@/pages/TramiteRequirements"));
const AcademicLadderPage = lazy(() => import("@/pages/AcademicLadder"));
const TeacherRosterPage = lazy(() => import("@/pages/TeacherRoster"));
const HolidaysPage = lazy(() => import("@/pages/Holidays"));
const FilesUploadPage = lazy(() => import("@/pages/FilesUploadPage"));
const DepartmentAuthoritiesPage = lazy(() => import("@/pages/DepartmentAuthorities"));
const MassVacationPlansPage = lazy(() => import("@/pages/MassVacationPlans"));

// Páginas de administración
const UsersPage = lazy(() => import("@/pages/admin/Users"));
const RolesPage = lazy(() => import("@/pages/admin/Roles"));
const UserRolesPage = lazy(() => import("@/pages/admin/UserRoles"));
const UserAccessScopesPage = lazy(() => import("@/pages/admin/UserAccessScopes"));
const EmployeeLaborRegimesPage = lazy(() => import("@/pages/admin/EmployeeLaborRegimes"));
const MenuItemsPage = lazy(() => import("@/pages/admin/MenuItems"));
const RoleEditorPage = lazy(() => import("@/pages/admin/RoleEditor"));
const RoleDetailPage = lazy(() => import("@/pages/admin/RoleDetail"));
const AccessProfilesPage = lazy(() => import("@/pages/admin/AccessProfiles"));
const AppParamsPage = lazy(() => import("@/pages/admin/AppParams"));
const ChangePasswordPage = lazy(() => import("@/pages/profile/ChangePassword"));

// Páginas de reportes
const EmployeesReportPage = lazy(() => import("@/pages/reports/EmployeesReport"));
const AttendanceReportPage = lazy(() => import("@/pages/reports/AttendanceReport"));
const DepartmentsReportPage = lazy(() => import("@/pages/reports/DepartmentsReport"));
const AttendanceSumaryReportPage = lazy(() => import("@/pages/reports/AttendanceSumaryReport"));
const ReportAuditPage = lazy(() => import("@/pages/reports/ReportAudit"));
const DinardapQueryLogPage = lazy(() => import("@/pages/DinardapQueryLog"));

// Reportes v2 — sources del usuario
const EmployeesByDepartmentReportPage = lazy(() => import("@/pages/reports/EmployeesByDepartmentReport"));
const DepartmentContractSummaryReportPage = lazy(() => import("@/pages/reports/DepartmentContractSummaryReport"));
const ScheduleContractSummaryReportPage = lazy(() => import("@/pages/reports/ScheduleContractSummaryReport"));

// Reportes v2 — AttendanceCalculations
const LatenessReportPage = lazy(() => import("@/pages/reports/LatenessReport"));
const LatenessSummaryPage = lazy(() => import("@/pages/reports/LatenessSummary"));
const OvertimeReportPage = lazy(() => import("@/pages/reports/OvertimeReport"));
const AttendanceCrossReportPage = lazy(() => import("@/pages/reports/AttendanceCrossReport"));
const FoodSubsidySummaryReportPage = lazy(() => import("@/pages/reports/FoodSubsidySummaryReport"));
const FoodSubsidyByScheduleReportPage = lazy(() => import("@/pages/reports/FoodSubsidyByScheduleReport"));
const AttendanceNoveltiesReportPage = lazy(() => import("@/pages/reports/AttendanceNoveltiesReport"));
const PunchDetailReportPage = lazy(() => import("@/pages/reports/PunchDetailReport"));
const NightHoursSummaryReportPage = lazy(() => import("@/pages/reports/NightHoursSummaryReport"));
const TeacherRosterReportPage = lazy(() => import("@/pages/reports/TeacherRosterReport"));
const OvertimePlanDailyReportPage = lazy(() => import("@/pages/reports/OvertimePlanDailyReport"));
const OvertimePlanMonthlyReportPage = lazy(() => import("@/pages/reports/OvertimePlanMonthlyReport"));

// Reportes v2 — Gestión RH
const ContractsReportPage = lazy(() => import("@/pages/reports/ContractsReport"));
const ActiveContractsReportPage = lazy(() => import("@/pages/reports/ActiveContractsReport"));
const PersonnelActionsReportPage = lazy(() => import("@/pages/reports/PersonnelActionsReport"));
const ActivePersonnelActionsReportPage = lazy(() => import("@/pages/reports/ActivePersonnelActionsReport"));
const EmployeeHistoryReportPage = lazy(() => import("@/pages/reports/EmployeeHistoryReport"));
const GrantedPermissionsReportPage = lazy(() => import("@/pages/reports/GrantedPermissionsReport"));
const ContractRequestsReportPage = lazy(() => import("@/pages/reports/ContractRequestsReport"));
const CertificationsReportPage = lazy(() => import("@/pages/reports/CertificationsReport"));

// Reportes SIIES (CACES)
const SiiesFuncionariosReportPage = lazy(() => import("@/pages/reports/SiiesFuncionariosReport"));
const SiiesProfesoresReportPage = lazy(() => import("@/pages/reports/SiiesProfesoresReport"));
const SiiesFormacionProfesionalReportPage = lazy(() => import("@/pages/reports/SiiesFormacionProfesionalReport"));

// Reportes v2 — Guardias
const GuardShiftPlanningReportPage = lazy(() => import("@/pages/reports/GuardShiftPlanningReport"));
const GuardLocationCoverageReportPage = lazy(() => import("@/pages/reports/GuardLocationCoverageReport"));
const GuardShiftChangesReportPage = lazy(() => import("@/pages/reports/GuardShiftChangesReport"));
const GuardGroupRosterReportPage = lazy(() => import("@/pages/reports/GuardGroupRosterReport"));
const GuardScheduleMatrixReportPage = lazy(() => import("@/pages/reports/GuardScheduleMatrixReport"));
const FamilySubsidyReportPage = lazy(() => import("@/pages/reports/FamilySubsidyReport"));
const SeniorityBonusReportPage = lazy(() => import("@/pages/reports/SeniorityBonusReport"));
const FamilyBurdenValidationPage = lazy(() => import("@/pages/FamilyBurdenValidation"));

// Acciones de Personal
const PersonnelActionsPage = lazy(() => import("@/pages/PersonnelActions"));
const PersonnelActionDetailPage = lazy(() => import("@/pages/PersonnelActionDetail"));
const PersonnelActionsCorrectionPage = lazy(() => import("@/pages/PersonnelActionsCorrection"));
const PersonnelActionsHistoricalEntryPage = lazy(() => import("@/pages/PersonnelActionsHistoricalEntry"));
const PersonnelActionSignedFilesPage = lazy(() => import("@/pages/PersonnelActionSignedFiles"));

// Renuncia / Jubilación — el detalle se muestra como modal sobre la misma lista,
// no como ruta con :id (evita exponer el ID en la URL).
const MyResignationRetirementRequestsPage = lazy(() => import("@/pages/MyResignationRetirementRequestsPage"));
const HrResignationRetirementRequestsPage = lazy(() => import("@/pages/HrResignationRetirementRequestsPage"));

// Autoservicio del Empleado — reutiliza /perfil, /permissions y /vacations existentes;
// aquí solo lo que no existía: dashboard, certificados, solicitudes internas, historial.
const EmployeeSelfServicePage = lazy(() => import("@/pages/EmployeeSelfServicePage"));
const HomeEntry = lazy(() => import("@/pages/HomeEntry"));
const PreferencesPage = lazy(() => import("@/pages/Preferences"));
const ResearchProjectsPage = lazy(() => import("@/pages/ResearchProjects"));
const VotingEventsPage = lazy(() => import("@/pages/Voting/VotingEvents"));
const VotingEventDetailPage = lazy(() => import("@/pages/Voting/VotingEventDetail"));
const VotingEventQrPage = lazy(() => import("@/pages/Voting/VotingEventQr"));
const VotingParticipantsPage = lazy(() => import("@/pages/Voting/VotingParticipants"));
const VotingControlPage = lazy(() => import("@/pages/Voting/VotingControl"));
const VotingControlDetailPage = lazy(() => import("@/pages/Voting/VotingControlDetail"));
const VotingResultsPage = lazy(() => import("@/pages/Voting/VotingResults"));
const VotingProjectorPage = lazy(() => import("@/pages/Voting/VotingProjector"));
const VotingTimerPage = lazy(() => import("@/pages/Voting/VotingTimer"));
const PublicationReviewPage = lazy(() => import("@/pages/PublicationReview"));
const PunchControlPage = lazy(() => import("@/pages/PunchControl"));
const AttendanceRulesPage = lazy(() => import("@/pages/AttendanceRules"));
const AttendancePeriodsPage = lazy(() => import("@/pages/AttendancePeriods"));
const ScheduleDayExceptionsPage = lazy(() => import("@/pages/ScheduleDayExceptions"));
const AttendanceControlPage = lazy(() => import("@/pages/AttendanceControl"));
const MyCertificatesPage = lazy(() => import("@/pages/MyCertificatesPage"));
const MyInternalRequestsPage = lazy(() => import("@/pages/MyInternalRequestsPage"));
const MyDocumentsPage = lazy(() => import("@/pages/MyDocumentsPage"));
const MyHistoryPage = lazy(() => import("@/pages/MyHistoryPage"));

// Parámetros RR.HH. y Guardias
const HrParametersPage = lazy(() => import("@/pages/HrParametersPage"));
const GuardParametersPage = lazy(() => import("@/pages/guards/GuardParametersPage"));

// Módulo: Guardias Rotativos
const GuardDashboardPage = lazy(() => import("@/pages/guards/GuardDashboard"));
const GuardServiceLocationsPage = lazy(() => import("@/pages/guards/GuardServiceLocations"));
const GuardRotationGroupsPage = lazy(() => import("@/pages/guards/GuardRotationGroups"));
const RotationPatternsPage = lazy(() => import("@/pages/guards/RotationPatterns"));
const GuardCoverageRequirementsPage = lazy(() => import("@/pages/guards/GuardCoverageRequirements"));
const GuardShiftPlanningPage = lazy(() => import("@/pages/guards/GuardShiftPlanning"));
const GuardShiftChangesPage = lazy(() => import("@/pages/guards/GuardShiftChanges"));
const EmployeeAvailabilityPage = lazy(() => import("@/pages/guards/EmployeeAvailability"));
const GuardLocationRotationPage = lazy(() => import("@/pages/guards/GuardLocationRotation"));
const GuardEmployeeSpecialRulesPage = lazy(() => import("@/pages/guards/GuardEmployeeSpecialRules"));
const GuardVacationPlansPage = lazy(() => import("@/pages/guards/GuardVacationPlans"));
const GuardVacationRequestsPage = lazy(() => import("@/pages/guards/GuardVacationRequests"));
const GuardVacationApprovalsPage = lazy(() => import("@/pages/guards/GuardVacationApprovals"));

// Detalle de Contrato
const ContractDetailPage = lazy(() => import("@/pages/ContractDetail"));
const ContractsCorrectionPage = lazy(() => import("@/pages/ContractsCorrection"));
const ContractsHistoricalEntryPage = lazy(() => import("@/pages/ContractsHistoricalEntry"));
const ContractSignedFilesPage = lazy(() => import("@/pages/ContractSignedFiles"));

// Plantillas documentales
const DocumentTemplatesPage = lazy(() => import("@/pages/admin/DocumentTemplates"));
const TemplateEditorPage = lazy(() => import("@/pages/admin/TemplateEditor"));

// Administración de AD y otros
const AzureManagementPage = lazy(() => import("@/pages/admin/AzureManagement"));
const LocalADManagementPage = lazy(() => import("@/pages/admin/LocalADManagement"));
const JobexecutionPage = lazy(() => import("@/pages/admin/Jobexecution"));
const EmployeeProvisioningPage = lazy(() => import("@/pages/admin/EmployeeProvisioning"));
const StudentProvisioningPage = lazy(() => import("@/pages/admin/academic/StudentProvisioning"));
const ActiveSessionsPage = lazy(() => import("@/pages/admin/ActiveSessions"));

// Páginas de Docflow
const DocFlowDashboard = lazy(() => import("@/pages/DocFlow/dashboard"));
const Processes = lazy(() => import("@/pages/DocFlow/processes"));
const InstancesList = lazy(() => import("@/pages/DocFlow/instances-list"));
const InstanceDetail = lazy(() => import("@/pages/DocFlow/instance-detail"));
const NewInstance = lazy(() => import("@/pages/DocFlow/new-instance"));
const Audit = lazy(() => import("@/pages/DocFlow/audit"));
const ProcessInstances = lazy(() => import("@/pages/DocFlow/process-instances"));
const DynamicFields = lazy(() => import("@/pages/DocFlow/dynamic-fields"));
const SearchInstances = lazy(() => import("@/pages/DocFlow/search-instances"));
const InstanceHistory = lazy(() => import("@/pages/DocFlow/instance-history"));
const GeneralSearch = lazy(() => import("@/pages/DocFlow/general-search"));

// Firma electrónica
const SigningInboxPage = lazy(() => import("@/pages/electronicSignature/SigningInboxPage"));
const CreateSigningProcessPage = lazy(() => import("@/pages/electronicSignature/CreateSigningProcessPage"));
const SigningProcessesPage = lazy(() => import("@/pages/electronicSignature/SigningProcessesPage"));
const SigningProcessDetailPage = lazy(() => import("@/pages/electronicSignature/SigningProcessDetailPage"));
const SignDocumentPage = lazy(() => import("@/pages/electronicSignature/SignDocumentPage"));
const ValidateDocumentPage = lazy(() => import("@/pages/electronicSignature/ValidateDocumentPage"));
const ValidateCertificatePage = lazy(() => import("@/pages/electronicSignature/ValidateCertificatePage"));
const SignatureCallbackEndpointsPage = lazy(() => import("@/pages/admin/SignatureCallbackEndpoints"));


// ============================================
// CONFIGURACIÓN DE RUTAS
// ============================================

export const routes: RouteConfig[] = [
  { path: "/signatures/inbox", component: SigningInboxPage, requiredPath: "/signatures/inbox" },
  { path: "/signatures/processes", component: SigningProcessesPage, requiredPath: "/signatures/processes" },
  { path: "/signatures/processes/all", component: SigningProcessesPage, requiredPath: "/signatures/processes/all" },
  { path: "/signatures/processes/new", component: CreateSigningProcessPage, requiredPath: "/signatures/processes/new" },
  { path: "/signatures/processes/:id", component: SigningProcessDetailPage, requiredPath: "/signatures/processes" },
  { path: "/signatures/processes/:id/sign", component: SignDocumentPage, requiredPath: "/signatures/inbox" },
  // Sin requiredPath a proposito: validar un certificado o la firma de un documento son
  // utilidades de solo lectura (no exponen datos de RH) accesibles para cualquier usuario
  // autenticado, igual que "Cambiar contraseña". "/signatures/validate" (certificado .p12)
  // se accede desde el menú de cuenta en el Header; la validación de documento firmado se
  // enlaza desde "Procesos de firma" — ninguna de las dos necesita permiso de
  // auth.tbl_MenuItems propio.
  { path: "/signatures/validate", component: ValidateCertificatePage },
  { path: "/signatures/validate-document", component: ValidateDocumentPage },
  {
    // Sin menu item propio (auth.tbl_MenuItems) — gateado por rol directo, mismo
    // patrón que /admin/role-editor, ya que solo R_SIGNATURE_ADMIN tiene
    // SIGNATURE.CONFIG.MANAGE en RepositoryUta.
    path: "/admin/signature-callback-endpoints",
    component: SignatureCallbackEndpointsPage,
    requiredRoles: ["R_SIGNATURE_ADMIN", "Administrador"]
  },
  // ----- RUTAS PRINCIPALES -----
  // "/" es el home de autoservicio: el dashboard con cards (resumen, certificados,
  // solicitudes, etc.), NO los datos personales — el perfil completo se alcanza
  // desde un botón dentro del dashboard, nunca como landing. El dashboard general
  // (antes en /) se movió a /dashboard como destino explícito para RRHH/admin.
  {
    path: "/",
    component: HomeEntry
  },
  {
    path: "/dashboard",
    component: Dashboard,
    requiredPath: "/dashboard"
  },
  {
    path: "/dashboard-th",
    component: DashboardTH,
    requiredPath: "/dashboard-th"
  },
  {
    path: "/perfil",
    component: PersonDetail
  },
  {
    path: "/estilos",
    component: StyleGuide
  },
  {
    path: "/preferencias",
    component: PreferencesPage
  },
  // Control de picadas por red: requiredRoles evita que quien tiene "/attendance" (Picadas) herede el acceso
  // por prefijo de ruta; el backend exige PUNCH_POLICY.* en modo estricto de todas formas.
  {
    path: "/attendance/punch-control",
    component: PunchControlPage,
    requiredPath: "/attendance/punch-control",
    requiredRoles: ["Administrador", "Supervisor", "Desarrollador", "R_DITIC", "R_RH", "R_RH_ESPECIALISTA", "R_RH_ANALISTA"]
  },
  {
    path: "/profile/change-password",
    component: ChangePasswordPage
  },

  // ----- GESTIÓN DE PERSONAL / RR.HH. -----
  {
    path: "/people",
    component: PeoplePage,
    requiredPath: "/people"
  },
  {
    path: "/people/:id",
    component: PersonDetail,
    requiredPath: "/people"
  },
  {
    path: "/employees",
    component: EmployeesPage,
    requiredPath: "/employees"
  },
  {
    path: "/faculties",
    component: FacultiesPage,
    requiredPath: "/faculties"
  },
  {
    path: "/departments",
    component: DepartmentsPage,
    requiredPath: "/departments"
  },
  {
    path: "/department-authorities",
    component: DepartmentAuthoritiesPage,
    requiredPath: "/department-authorities"
  },

  // ----- ACCIONES DE PERSONAL -----
  {
    path: "/personnel-actions",
    component: PersonnelActionsPage,
    requiredPath: "/personnel-actions"
  },
  {
    // Menú "Acción Personal" > "Corregir" (ver RepositoryUta/Database/auth/10_correction_audit_menu.sql).
    path: "/personnel-actions/correct",
    component: PersonnelActionsCorrectionPage,
    requiredPath: "/personnel-actions/correct"
  },
  {
    // Menú "Acción Personal" > "Ingresar Histórico".
    path: "/personnel-actions/historical",
    component: PersonnelActionsHistoricalEntryPage,
    requiredPath: "/personnel-actions/historical"
  },
  {
    // Menú "Acción Personal" > "Acciones con archivo firmado" (solo lectura). Va antes de "/personnel-actions/:id".
    path: "/personnel-actions/signed-files",
    component: PersonnelActionSignedFilesPage,
    requiredPath: "/personnel-actions/signed-files"
  },
  {
    path: "/personnel-actions/:id",
    component: PersonnelActionDetailPage,
    requiredPath: "/personnel-actions"
  },

  // ----- RENUNCIA / JUBILACION -----
  {
    path: "/my-resignation-retirement-requests",
    component: MyResignationRetirementRequestsPage,
    requiredPath: "/my-resignation-retirement-requests"
  },
  {
    path: "/resignation-retirement-requests",
    component: HrResignationRetirementRequestsPage,
    requiredPath: "/resignation-retirement-requests"
  },

  // ----- AUTOSERVICIO DEL EMPLEADO -----
  {
    path: "/self-service",
    component: EmployeeSelfServicePage,
    requiredPath: "/self-service"
  },
  {
    path: "/self-service/certificates",
    component: MyCertificatesPage,
    requiredPath: "/self-service"
  },
  {
    path: "/self-service/requests",
    component: MyInternalRequestsPage,
    requiredPath: "/self-service"
  },
  {
    path: "/self-service/documents",
    component: MyDocumentsPage,
    requiredPath: "/self-service"
  },
  {
    path: "/self-service/history",
    component: MyHistoryPage,
    requiredPath: "/self-service"
  },

  // ----- CONTRATOS Y PERMISOS -----
  {
    path: "/contracts",
    component: ContractsPage,
    requiredPath: "/contracts"
  },
  {
    // Menú "Contratos" > "Corregir" (ver RepositoryUta/Database/auth/10_correction_audit_menu.sql).
    path: "/contracts/correct",
    component: ContractsCorrectionPage,
    requiredPath: "/contracts/correct"
  },
  {
    // Menú "Contratos" > "Ingresar Histórico".
    path: "/contracts/historical",
    component: ContractsHistoricalEntryPage,
    requiredPath: "/contracts/historical"
  },
  {
    // Menú "Gestion de Contratos" > "Contratos con archivo firmado" (solo lectura). Va antes de "/contracts/:id".
    path: "/contracts/signed-files",
    component: ContractSignedFilesPage,
    requiredPath: "/contracts/signed-files"
  },
  {
    // Menú "Gestion de Contratos" > "Contratos con inicio sin firmado" (script 102; solo lectura). Va antes de "/contracts/:id".
    path: "/contracts/started-unsigned",
    component: ContractsStartedUnsignedPage,
    requiredPath: "/contracts/started-unsigned"
  },
  {
    path: "/contracts/:id",
    component: ContractDetailPage,
    requiredPath: "/contracts"
  },
  {
    path: "/contractType",
    component: ContractTypePage,
    requiredPath: "/contractType"
  },
  {
    path: "/personnelActionTypes",
    component: PersonnelActionTypesPage,
    requiredPath: "/personnelActionTypes"
  },
  {
    path: "/contractRequest",
    component: ContractRequestPage,
    requiredPath: "/contractRequest"
  },
  {
    path: "/permissions",
    component: PermissionsPage,
    requiredPath: "/permissions"
  },
  {
    path: "/permissionTypes",
    component: PermissionTypesPage,
    requiredPath: "/permissionTypes"
  },
  {
    path: "/ApprovalsMedicalPermissions",
    // Pantalla retirada: los permisos de médico ocupacional se crean solos desde el sistema del médico y se consultan en Aprobaciones de permisos.
    component: () => <Redirect to="/ApprovalsPermissions" />,
    requiredPath: "/ApprovalsMedicalPermissions"
  },
  {
    path: "/ApprovalsPermissions",
    component: ApprovalsPermissionsPage,
    requiredPath: "/ApprovalsPermissions"
  },

  // ----- ASISTENCIA Y HORARIOS -----
  {
    path: "/attendance",
    component: AttendancePage,
    requiredPath: "/attendance"
  },
  {
    path: "/schedules",
    component: SchedulesPage,
    requiredPath: "/schedules"
  },
  {
    path: "/shedulerAssig",
    component: EmployeeSchedulesPage,
    requiredPath: "/shedulerAssig"
  },
  {
    path: "/shedulerChangePlans",
    component: ScheduleChangePlansPage,
    requiredPath: "/shedulerChangePlans"
  },
  {
    path: "/attendance-rules",
    component: AttendanceRulesPage,
    requiredPath: "/attendance-rules"
  },
  {
    path: "/attendance-periods",
    component: AttendancePeriodsPage,
    requiredPath: "/attendance-periods"
  },
  {
    path: "/schedule-day-exceptions",
    component: ScheduleDayExceptionsPage,
    requiredPath: "/schedule-day-exceptions"
  },
  {
    path: "/attendance-control",
    component: AttendanceControlPage,
    requiredPath: "/attendance-control"
  },
  {
    path: "/overtime",
    component: OvertimePage,
    requiredPath: "/overtime"
  },
  {
    path: "/my-overtime",
    component: MyOvertimePlansPage,
    requiredPath: "/my-overtime"
  },
  {
    path: "/notifications",
    component: NotificationsPage,
    requiredPath: "/notifications"
  },
  {
    path: "/overtime-planning",
    component: OvertimePlanningPage,
    requiredPath: "/overtime-planning"
  },
  // Proyectos de investigación: menú propio (R_PROYECTOS y Administrador); el backend exige RESEARCH_PROJECTS.* en modo estricto.
  {
    path: "/research-projects",
    component: ResearchProjectsPage,
    requiredPath: "/research-projects",
    requiredRoles: ["Administrador", "R_PROYECTOS"]
  },
  // Revisión de publicaciones sincronizadas (Dirección de Investigación); el backend exige PUBLICATIONS.APPROVE.
  {
    path: "/publication-review",
    component: PublicationReviewPage,
    requiredPath: "/publication-review",
    requiredRoles: ["Administrador", "R_PROYECTOS"]
  },
  // Votaciones: el backend exige VOTING.* en modo estricto; aquí solo se oculta la ruta por menú.
  { path: "/voting/events", component: VotingEventsPage, requiredPath: "/voting/events" },
  { path: "/voting/events/:id", component: VotingEventDetailPage, requiredPath: "/voting/events" },
  { path: "/voting/events/:id/qr", component: VotingEventQrPage, requiredPath: "/voting/events" },
  { path: "/voting/events/:id/participants", component: VotingParticipantsPage, requiredPath: "/voting/results" },
  { path: "/voting/control", component: VotingControlPage, requiredPath: "/voting/control" },
  { path: "/voting/control/:id", component: VotingControlDetailPage, requiredPath: "/voting/control" },
  { path: "/voting/results", component: VotingResultsPage, requiredPath: "/voting/results" },
  { path: "/voting/projector", component: VotingProjectorPage, requiredPath: "/voting/projector" },
  { path: "/voting/timer", component: VotingTimerPage, requiredPath: "/voting/timer" },
  {
    path: "/justifications",
    component: JustificationPage,
    requiredPath: "/justifications"
  },

  // ----- VACACIONES / NÓMINA / FINANZAS -----
  {
    path: "/vacations",
    component: VacationsPage,
    requiredPath: "/vacations"
  },
  {
    path: "/holidays",
    component: HolidaysPage,
    requiredPath: "/holidays"
  },
  {
    path: "/payroll",
    component: PayrollPage,
    requiredPath: "/payroll"
  },
  {
    path: "/certFinance",
    component: CertificationFinancePage,
    requiredPath: "/certFinance"
  },

  // ----- REPORTES CLÁSICOS -----
  {
    path: "/reports",
    component: ReportsPage,
    requiredPath: "/reports"
  },
  {
    path: "/reports/employees",
    component: EmployeesReportPage,
    requiredPath: "/reports/employees"
  },
  {
    path: "/reports/attendance",
    component: AttendanceReportPage,
    requiredPath: "/reports/attendance"
  },
  {
    path: "/reports/departments",
    component: DepartmentsReportPage,
    requiredPath: "/reports/departments"
  },
  {
    path: "/reports/attedancesumary",
    component: AttendanceSumaryReportPage,
    requiredPath: "/reports/attedancesumary"
  },
  {
    path: "/reports/audit",
    component: ReportAuditPage,
    requiredPath: "/reports/audit"
  },
  {
    path: "/reports/dinardap-queries",
    component: DinardapQueryLogPage,
    requiredPath: "/reports/dinardap-queries"
  },

  // ----- REPORTES V2 — USUARIO Y CALENDARIO -----
  {
    path: "/reports/employees-by-department",
    component: EmployeesByDepartmentReportPage,
    requiredPath: "/reports/employees-by-department"
  },
  {
    path: "/reports/department-contract-summary",
    component: DepartmentContractSummaryReportPage,
    requiredPath: "/reports/department-contract-summary"
  },
  {
    path: "/reports/schedule-contract-summary",
    component: ScheduleContractSummaryReportPage,
    requiredPath: "/reports/schedule-contract-summary"
  },

  // ----- REPORTES V2 — CÁLCULOS DE ASISTENCIA -----
  {
    path: "/reports/lateness",
    component: LatenessReportPage,
    requiredPath: "/reports/lateness"
  },
  {
    path: "/reports/lateness-summary",
    component: LatenessSummaryPage,
    requiredPath: "/reports/lateness-summary"
  },
  {
    path: "/reports/overtime",
    component: OvertimeReportPage,
    requiredPath: "/reports/overtime"
  },
  {
    path: "/reports/attendance-cross",
    component: AttendanceCrossReportPage,
    requiredPath: "/reports/attendance-cross"
  },
  {
    path: "/reports/food-subsidy-summary",
    component: FoodSubsidySummaryReportPage,
    requiredPath: "/reports/food-subsidy-summary"
  },
  {
    path: "/reports/food-subsidy-by-schedule",
    component: FoodSubsidyByScheduleReportPage,
    requiredPath: "/reports/food-subsidy-by-schedule"
  },
  {
    path: "/reports/attendance-novelties",
    component: AttendanceNoveltiesReportPage,
    requiredPath: "/reports/attendance-novelties"
  },
  {
    path: "/reports/punch-detail",
    component: PunchDetailReportPage,
    requiredPath: "/reports/punch-detail"
  },
  {
    path: "/reports/night-hours-summary",
    component: NightHoursSummaryReportPage,
    requiredPath: "/reports/night-hours-summary"
  },
  {
    path: "/reports/teacher-roster",
    component: TeacherRosterReportPage,
    requiredPath: "/reports/teacher-roster"
  },
  {
    path: "/reports/overtime-plan-daily",
    component: OvertimePlanDailyReportPage,
    requiredPath: "/reports/overtime-plan-daily"
  },
  {
    path: "/reports/overtime-plan-monthly",
    component: OvertimePlanMonthlyReportPage,
    requiredPath: "/reports/overtime-plan-monthly"
  },

  // ----- REPORTES V2 — GESTIÓN RH -----
  {
    path: "/reports/contracts",
    component: ContractsReportPage,
    requiredPath: "/reports/contracts"
  },
  {
    path: "/reports/active-contracts",
    component: ActiveContractsReportPage,
    requiredPath: "/reports/active-contracts"
  },
  {
    path: "/reports/siies-funcionarios",
    component: SiiesFuncionariosReportPage,
    requiredPath: "/reports/siies-funcionarios"
  },
  {
    path: "/reports/siies-profesores",
    component: SiiesProfesoresReportPage,
    requiredPath: "/reports/siies-profesores"
  },
  {
    path: "/reports/siies-formacion-profesional",
    component: SiiesFormacionProfesionalReportPage,
    requiredPath: "/reports/siies-formacion-profesional"
  },
  {
    path: "/reports/personnel-actions",
    component: PersonnelActionsReportPage,
    requiredPath: "/reports/personnel-actions"
  },
  {
    path: "/reports/active-personnel-actions",
    component: ActivePersonnelActionsReportPage,
    requiredPath: "/reports/active-personnel-actions"
  },
  {
    path: "/reports/employee-history",
    component: EmployeeHistoryReportPage,
    requiredPath: "/reports/employee-history"
  },
  {
    path: "/reports/granted-permissions",
    component: GrantedPermissionsReportPage,
    requiredPath: "/reports/granted-permissions"
  },
  {
    path: "/reports/contract-requests",
    component: ContractRequestsReportPage,
    requiredPath: "/reports/contract-requests"
  },
  {
    path: "/reports/certifications",
    component: CertificationsReportPage,
    requiredPath: "/reports/certifications"
  },

  // ----- REPORTES GUARDIAS -----
  {
    path: "/reports/guard-shift-planning",
    component: GuardShiftPlanningReportPage,
    requiredPath: "/reports/guard-shift-planning"
  },
  {
    path: "/reports/guard-location-coverage",
    component: GuardLocationCoverageReportPage,
    requiredPath: "/reports/guard-location-coverage"
  },
  {
    path: "/reports/guard-shift-changes",
    component: GuardShiftChangesReportPage,
    requiredPath: "/reports/guard-shift-changes"
  },
  {
    path: "/reports/guard-group-roster",
    component: GuardGroupRosterReportPage,
    requiredPath: "/reports/guard-group-roster"
  },
  {
    path: "/reports/family-subsidy-summary",
    component: FamilySubsidyReportPage,
    requiredPath: "/reports/family-subsidy-summary"
  },
  {
    path: "/reports/seniority-bonus-summary",
    component: SeniorityBonusReportPage,
    requiredPath: "/reports/seniority-bonus-summary"
  },
  {
    path: "/family-burden/validation",
    component: FamilyBurdenValidationPage,
    requiredPath: "/family-burden/validation"
  },
  {
    path: "/mass-vacation-plans",
    component: MassVacationPlansPage,
    requiredPath: "/mass-vacation-plans"
  },
  {
    path: "/reports/guard-schedule-matrix",
    component: GuardScheduleMatrixReportPage,
    requiredPath: "/reports/guard-schedule-matrix"
  },

  // ----- OTROS PARÁMETROS -----
  {
    path: "/jobActivities",
    component: JobActivitiesPage,
    requiredPath: "/jobActivities"
  },
  {
    path: "/referenceTypes",
    component: ReferenceTypesPage,
    requiredPath: "/referenceTypes"
  },
  {
    path: "/institutions",
    component: InstitutionsPage,
    requiredPath: "/institutions"
  },
  {
    path: "/knowledge-areas",
    component: KnowledgeAreasPage,
    requiredPath: "/knowledge-areas"
  },
  {
    path: "/parameters",
    component: ParametersPage,
    requiredPath: "/parameters"
  },
  {
    path: "/geo-locations",
    component: GeoLocationsPage,
    requiredPath: "/geo-locations"
  },
  {
    path: "/tramite-requirements",
    component: TramiteRequirementsPage,
    requiredPath: "/tramite-requirements"
  },
  {
    path: "/hr-parameters",
    component: HrParametersPage,
    requiredPath: "/hr-parameters"
  },
  {
    path: "/academic-ladder",
    component: AcademicLadderPage,
    requiredPath: "/academic-ladder"
  },
  {
    path: "/teacher-roster",
    component: TeacherRosterPage,
    requiredPath: "/teacher-roster"
  },
  {
    path: "/FilesUploadPage",
    component: FilesUploadPage,
    requiredPath: "/FilesUploadPage"
  },

  // ----- ADMINISTRACIÓN -----
  {
    path: "/admin/users",
    component: UsersPage,
    requiredPath: "/admin/users"
  },
  {
    path: "/admin/roles",
    component: RolesPage,
    requiredPath: "/admin/roles"
  },
  {
    // Página de un rol: menús, permisos de acción y usuarios (reemplaza al Editor de Rol).
    // Mismos roles que exige RepositoryUta para leer y cambiar esas asignaciones.
    path: "/admin/roles/:id",
    component: RoleDetailPage,
    requiredRoles: ["Administrador", "R_DITIC"]
  },
  {
    path: "/admin/user-roles",
    component: UserRolesPage,
    requiredPath: "/admin/user-roles"
  },
  {
    path: "/admin/user-access-scopes",
    component: UserAccessScopesPage,
    requiredPath: "/admin/user-access-scopes"
  },
  {
    // Fuera de /admin a propósito: PermissionService exige el rol Administrador a todo lo que cuelgue
    // de /admin, y esta pantalla es de Talento Humano (R_RH / R_RH_ANALISTA).
    path: "/employee-labor-regimes",
    component: EmployeeLaborRegimesPage,
    requiredPath: "/employee-labor-regimes"
  },
  {
    // Ruta anterior: se conserva solo para enlaces guardados.
    path: "/admin/employee-labor-regimes",
    component: () => <Redirect to="/employee-labor-regimes" />
  },
  {
    path: "/admin/menu-items",
    component: MenuItemsPage,
    requiredPath: "/admin/menu-items"
  },
  {
    // Rutas anteriores: redirigen a Roles (o a la página del rol si traen ?roleId=).
    path: "/admin/role-menu-items",
    component: RoleEditorPage,
  },
  {
    path: "/admin/role-editor",
    component: RoleEditorPage,
  },
  {
    path: "/admin/access-profiles",
    component: AccessProfilesPage,
    requiredRoles: ["Administrador", "R_DITIC"]
  },
  {
    // auth.tbl_AppParams (RepositoryUta) — parámetros que se pueden cambiar en caliente sin
    // redeploy (ej. Jwt:AccessTokenLifetimeMinutes). Mismo control de acceso que el backend
    // (AppParamsController: [Authorize(Roles = "Administrador,R_DITIC")]).
    path: "/admin/app-params",
    component: AppParamsPage,
    requiredRoles: ["Administrador", "R_DITIC"]
  },
  {
    // Menú en Talento Humano (auth.tbl_MenuItems Id=120), no en Administración —
    // es una acción de RRHH, no de administración del sistema.
    path: "/vacation-balance-adjustment",
    component: VacationBalanceAdjustmentPage,
    requiredPath: "/vacation-balance-adjustment"
  },
  {
    // Página independiente del buzón de liquidaciones (antes una pestaña dentro de
    // Ajuste de Saldo) — la liquidación puede originarse por renuncia, jubilación,
    // fin de contrato o renuncia vía acción de personal, no solo por un ajuste manual.
    path: "/liquidaciones-vacaciones",
    component: LiquidacionesPage,
    requiredPath: "/liquidaciones-vacaciones"
  },
  {
    // Menú "Auditoría" (auth.tbl_MenuItems, ver RepositoryUta/Database/auth/10_correction_audit_menu.sql).
    path: "/audit/corrections",
    component: CorrectionsAuditPage,
    requiredPath: "/audit/corrections"
  },
  {
    path: "/admin/AzureMagnament",
    component: AzureManagementPage,
    requiredPath: "/admin/AzureMagnament"
  },
  {
    path: "/admin/local-ad",
    component: LocalADManagementPage,
    requiredPath: "/admin/local-ad"
  },
  {
    path: "/admin/Jobexecution",
    component: JobexecutionPage,
    requiredPath: "/admin/Jobexecution"
  },
  {
    path: "/admin/employee-provisioning",
    component: EmployeeProvisioningPage,
    requiredPath: "/admin/employee-provisioning"
  },
  {
    path: "/admin/academic/student-provisioning",
    component: StudentProvisioningPage,
    requiredPath: "/admin/academic/student-provisioning"
  },
  {
    path: "/admin/active-sessions",
    component: ActiveSessionsPage,
    requiredPath: "/admin/active-sessions"
  },
  {
    path: "/admin/document-templates",
    component: DocumentTemplatesPage,
    requiredPath: "/admin/document-templates"
  },
  {
    path: "/admin/document-templates/:id/editor",
    component: TemplateEditorPage,
    requiredPath: "/admin/document-templates"
  },

  // ----- MÓDULO: GUARDIAS ROTATIVOS -----
  {
    path: "/guards",
    component: GuardDashboardPage,
    requiredPath: "/guards"
  },
  {
    path: "/guards/parameters",
    component: GuardParametersPage,
    requiredPath: "/guards/parameters"
  },
  {
    path: "/guards/locations",
    component: GuardServiceLocationsPage,
    requiredPath: "/guards/locations"
  },
  {
    path: "/guards/groups",
    component: GuardRotationGroupsPage,
    requiredPath: "/guards/groups"
  },
  {
    path: "/guards/patterns",
    component: RotationPatternsPage,
    requiredPath: "/guards/patterns"
  },
  {
    path: "/guards/coverage",
    component: GuardCoverageRequirementsPage,
    requiredPath: "/guards/coverage"
  },
  {
    path: "/guards/planning",
    component: GuardShiftPlanningPage,
    requiredPath: "/guards/planning"
  },
  {
    path: "/guards/changes",
    component: GuardShiftChangesPage,
    requiredPath: "/guards/changes"
  },
  {
    path: "/guards/availability",
    component: EmployeeAvailabilityPage,
    requiredPath: "/guards/availability"
  },
  {
    path: "/guards/location-rotation",
    component: GuardLocationRotationPage,
    requiredPath: "/guards/location-rotation"
  },
  {
    path: "/guards/special-rules",
    component: GuardEmployeeSpecialRulesPage,
    requiredPath: "/guards/special-rules"
  },
  {
    path: "/guards/vacation-plans",
    component: GuardVacationPlansPage,
    requiredPath: "/guards/vacation-plans"
  },
  {
    path: "/guards/vacation-requests",
    component: GuardVacationRequestsPage,
    requiredPath: "/guards/vacation-requests"
  },
  {
    path: "/guards/vacation-approvals",
    component: GuardVacationApprovalsPage,
    requiredPath: "/guards/vacation-approvals"
  },

  // ----- MÓDULO: DOCFLOW -----
  {
    path: "/DocFlow/DocFlowDashboard",
    component: DocFlowDashboard,
    requiredPath: "/DocFlow/DocFlowDashboard",
    isDocFlow: true
  },
  {
    path: "/DocFlow/expedientes/nuevo",
    component: NewInstance,
    requiredPath: "/DocFlow/expedientes",
    isDocFlow: true
  },
  {
    path: "/DocFlow/expedientes/:id/historial",
    component: InstanceHistory,
    requiredPath: "/DocFlow/expedientes",
    isDocFlow: true
  },
  {
    path: "/DocFlow/expedientes/:id",
    component: InstanceDetail,
    requiredPath: "/DocFlow/expedientes",
    isDocFlow: true
  },
  {
    path: "/DocFlow/expedientes",
    component: InstancesList,
    requiredPath: "/DocFlow/expedientes",
    isDocFlow: true
  },
  {
    path: "/DocFlow/procesos/:id/expedientes",
    component: ProcessInstances,
    requiredPath: "/DocFlow/procesos",
    isDocFlow: true
  },
  {
    path: "/DocFlow/procesos",
    component: Processes,
    requiredPath: "/DocFlow/procesos",
    isDocFlow: true
  },
  {
    path: "/DocFlow/busqueda",
    component: GeneralSearch,
    requiredPath: "/DocFlow/expedientes",
    isDocFlow: true
  },
  {
    path: "/DocFlow/auditoria",
    component: Audit,
    requiredPath: "/DocFlow/auditoria",
    isDocFlow: true
  },
  {
    path: "/DocFlow/buscar-expedientes",
    component: SearchInstances,
    requiredPath: "/DocFlow/buscar-expedientes",
    isDocFlow: true
  },
  {
    path: "/DocFlow/campos-dinamicos",
    component: DynamicFields,
    requiredPath: "/DocFlow/procesos",
    isDocFlow: true
  }
];
