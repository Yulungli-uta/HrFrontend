// types/attendanceControl.ts
// Contratos de reglas de asistencia, cierre mensual, excepciones de horario y control de asistencia.
// Las fechas llegan como "yyyy-MM-ddTHH:mm:ss" (sin zona, hora de Ecuador) y los TimeSpan como "HH:mm:ss".

export type AttendanceRuleOrigin = "ACTION" | "MANUAL" | "MIGRATION";
export type AttendanceCoverageType = "FULL_DAY" | "TIME_RANGE";

export interface AttendanceRule {
  ruleId: number;
  employeeId: number;
  employeeName?: string | null;
  employeeIdCard?: string | null;
  caseTypeId: number;
  caseTypeName?: string | null;
  /** Descripción legible del tipo de caso. */
  caseTypeLabel?: string | null;
  statusTypeId: number;
  statusName?: string | null;
  origin: AttendanceRuleOrigin;
  personnelActionId?: number | null;
  actionNumber?: string | null;
  actionTypeId?: number | null;
  actionTypeName?: string | null;
  documentReference?: string | null;
  coverageType: AttendanceCoverageType;
  timeFrom?: string | null;
  timeTo?: string | null;
  weekdays: string;
  startDate: string;
  endDate?: string | null;
  terminatedDate?: string | null;
  issuedAt?: string | null;
  issuedBy?: number | null;
  expiredAt?: string | null;
  terminatedAt?: string | null;
  terminatedBy?: number | null;
  terminatedReason?: string | null;
  terminatedByActionId?: number | null;
  terminatedByActionNumber?: string | null;
  annulledAt?: string | null;
  annulledBy?: number | null;
  annulledReason?: string | null;
  isManuallyModified: boolean;
  lastManualEditAt?: string | null;
  lastManualEditBy?: number | null;
  notes?: string | null;
  createdAt: string;
  createdBy?: number | null;
  updatedAt?: string | null;
  updatedBy?: number | null;
}

export interface AttendanceRuleHistory {
  historyId: number;
  ruleId: number;
  eventType: string;
  eventSource: string;
  beforeJson?: string | null;
  afterJson?: string | null;
  reason?: string | null;
  eventAt: string;
  eventBy?: number | null;
  eventByName?: string | null;
}

export interface AttendanceRuleDetail {
  rule: AttendanceRule;
  history: AttendanceRuleHistory[];
}

export interface AttendanceRuleFilter {
  employeeId?: number;
  statusTypeId?: number;
  caseTypeId?: number;
  origin?: AttendanceRuleOrigin | "";
  dateFrom?: string;
  dateTo?: string;
  page: number;
  pageSize: number;
}

export interface AttendanceRuleCreate {
  employeeId: number;
  caseTypeId: number;
  coverageType: AttendanceCoverageType;
  timeFrom?: string | null;
  timeTo?: string | null;
  weekdays: string;
  startDate: string;
  endDate?: string | null;
  documentReference: string;
  notes?: string | null;
  issue: boolean;
}

export interface AttendanceRuleUpdate {
  caseTypeId: number;
  coverageType: AttendanceCoverageType;
  timeFrom?: string | null;
  timeTo?: string | null;
  weekdays: string;
  startDate: string;
  endDate?: string | null;
  documentReference?: string | null;
  notes?: string | null;
}

export interface AttendanceCatalogItem {
  typeId: number;
  name: string;
  description?: string | null;
}

export type AttendanceRuleActionRole = "CREATES" | "FINALIZES";

export interface AttendanceRuleActionType {
  actionTypeRuleId: number;
  actionTypeId: number;
  actionTypeName?: string | null;
  role: AttendanceRuleActionRole;
  caseTypeId?: number | null;
  caseTypeName?: string | null;
  /** Descripción legible del tipo de caso. */
  caseTypeLabel?: string | null;
  targetActionTypeId?: number | null;
  targetActionTypeName?: string | null;
  isActive: boolean;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface AttendanceRuleActionTypeSave {
  actionTypeId: number;
  role: AttendanceRuleActionRole;
  caseTypeId?: number | null;
  targetActionTypeId?: number | null;
  isActive: boolean;
  notes?: string | null;
}

export interface AttendancePeriod {
  periodId: number;
  periodYear: number;
  periodMonth: number;
  status: "OPEN" | "CLOSED";
  closeDueDate?: string | null;
  pendingAtClose?: number | null;
  closedAt?: string | null;
  closedBy?: number | null;
  reopenedAt?: string | null;
  reopenedBy?: number | null;
  reopenReason?: string | null;
  notes?: string | null;
}

export interface AttendancePeriodHistory {
  historyId: number;
  periodId: number;
  eventType: string;
  pendingCount?: number | null;
  reason?: string | null;
  eventAt: string;
  eventBy?: number | null;
}

export interface AttendancePeriodDetail {
  periodYear: number;
  periodMonth: number;
  status: "OPEN" | "CLOSED";
  closeDueDate: string;
  pendingCount: number;
  period?: AttendancePeriod | null;
  history: AttendancePeriodHistory[];
}

export interface ScheduleDayException {
  exceptionId: number;
  employeeId: number;
  employeeName?: string | null;
  employeeIdCard?: string | null;
  workDate: string;
  scheduleId?: number | null;
  employeeSpecialScheduleId?: number | null;
  reason: string;
  documentReference?: string | null;
  isActive: boolean;
  createdAt: string;
  createdBy?: number | null;
  updatedAt?: string | null;
  updatedBy?: number | null;
}

export interface ScheduleDayExceptionFilter {
  employeeId?: number;
  from?: string;
  to?: string;
  isActive?: boolean;
  page: number;
  pageSize: number;
}

export interface ScheduleDayExceptionCreate {
  employeeId: number;
  workDate: string;
  scheduleId?: number | null;
  employeeSpecialScheduleId?: number | null;
  reason: string;
  documentReference?: string | null;
}

export interface ScheduleDayExceptionUpdate {
  scheduleId?: number | null;
  employeeSpecialScheduleId?: number | null;
  reason: string;
  documentReference?: string | null;
}

export interface EmployeeWithoutSchedule {
  employeeId: number;
  employeeName?: string | null;
  idCard?: string | null;
  punchCount: number;
  firstPunchDate: string;
  lastPunchDate: string;
}

export interface ScheduleChangePlanExecutionRow {
  planId?: number | null;
  detailId?: number | null;
  employeeId?: number | null;
  action: string;
  message?: string | null;
  previousScheduleId?: number | null;
  previousEmpScheduleId?: number | null;
  appliedEmpScheduleId?: number | null;
  returnEmpScheduleId?: number | null;
  effectiveDate?: string | null;
  effectiveApplyDate?: string | null;
  executedAt?: string | null;
}

export interface ScheduleChangePlanExecutionResult {
  dryRun: boolean;
  mode: string;
  applied: number;
  omitted: number;
  errors: number;
  total: number;
  rows: ScheduleChangePlanExecutionRow[];
}
