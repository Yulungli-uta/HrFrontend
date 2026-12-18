// src/types/personnel-actions.ts

export interface PersonnelActionSummary {
    actionId: number;
    employeeId: number;
    employeeFullName: string;
    employeeIdCard: string;
    actionTypeId: number;
    actionTypeName: string;
    /** Tipo general cuando actionTypeName es una serie (p. ej. Licencia); null si el tipo es raíz. */
    actionTypeParentName?: string | null;
    actionNumber?: string | null;
    actionDate: string;
    effectiveDate?: string | null;
    endDate?: string | null;
    status: string;
    generatedDocumentId?: number | null;
    createdAt?: string | null;
}

export interface PersonnelActionDetail extends PersonnelActionSummary {
    employeeDepartment: string;
    employeeJobTitle: string;

    originDepartmentId?: number | null;
    originDepartmentName?: string | null;
    originJobId?: number | null;
    originJobTitle?: string | null;
    /** Partida del puesto (origen). */
    originBudgetCode?: string | null;
    /** Código presupuestario completo (origen). */
    originBudgetProgramCode?: string | null;
    /** Proceso institucional y nivel de gestión de la situación de ORIGEN, guardados en la acción. */
    originInstitutionalProcess?: number | null;
    originInstitutionalProcessName?: string | null;
    originManagementLevel?: number | null;
    originManagementLevelName?: string | null;
    /** Lugar de trabajo de la situación de ORIGEN guardado en la acción (ref_Types AP_LUGAR_TRABAJO). */
    originWorkplace?: number | null;
    originWorkplaceName?: string | null;

    destinationDepartmentId?: number | null;
    destinationDepartmentName?: string | null;
    destinationJobId?: number | null;
    destinationJobTitle?: string | null;
    /** Partida del puesto (propuesta). */
    destinationBudgetCode?: string | null;
    /** Código presupuestario completo (propuesto). */
    destinationBudgetProgramCode?: string | null;

    previousRmu?: number | null;
    newRmu?: number | null;

    legalBasis?: string | null;
    reason?: string | null;
    observations?: string | null;

    generatedDocumentFileName?: string | null;
    contractId?: number | null;
    movementId?: number | null;

    swornDeclaration?: boolean | null;
    /** La acción incluye posesión del puesto: el documento imprime el nombre y la identificación del servidor. */
    possessionEnabled?: boolean | null;
    institutionalProcess?: number | null;
    managementLevel?: number | null;
    managementLevelName?: string | null;
    /** FK a ref_Types (AP_LUGAR_TRABAJO) — lugar de trabajo propuesto de esta acción. */
    workplace?: number | null;
    workplaceName?: string | null;
    /** Lugar de trabajo que quedó como propuesta en la acción anterior del empleado (situación actual). */
    previousWorkplaceName?: string | null;
    /** Mismos datos que usa el documento generado (BuildActionOverrides) para la situación actual/propuesta. */
    showProposedSituation?: boolean;
    previousInstitutionalProcessName?: string | null;
    previousManagementLevelName?: string | null;
    institutionalProcessName?: string | null;
    destinationDepartmentTypeName?: string | null;
    destinationDepartmentTypeDescription?: string | null;
    originOccupationalGroupName?: string | null;
    originGradeName?: string | null;
    destinationOccupationalGroupName?: string | null;
    destinationGradeName?: string | null;
    employeeTypeId?: number | null;
    employeeTypeName?: string | null;
    /** Régimen laboral (registro de HR.tbl_EmployeeLaborRegime) al que se aplica el movimiento o la salida. */
    targetLaborRegimeRecordId?: number | null;

    dthDirectorId?: number | null;
    dthDirectorName?: string | null;
    dthDirectorTitle?: string | null;
    authorityNominatorId?: number | null;
    authorityNominatorName?: string | null;
    authorityNominatorTitle?: string | null;
    elaboratorId?: number | null;
    elaboratorName?: string | null;
    elaboratorTitle?: string | null;
    reviewerId?: number | null;
    reviewerName?: string | null;
    reviewerTitle?: string | null;
    registrarId?: number | null;
    registrarName?: string | null;
    registrarTitle?: string | null;

    createdBy?: number | null;
    updatedAt?: string | null;
    updatedBy?: number | null;

    /** Grupo del tipo (ej. "Licencia") cuando la acción es de una serie hija; null si el tipo es raíz. */
    actionTypeParentId?: number | null;
    actionTypeParentName?: string | null;
    /** Motivo de la licencia (ref_Types PERSONNEL_ACTION_LEAVE_REASON). */
    leaveReasonId?: number | null;
    leaveReasonName?: string | null;

    /** Comunicación electrónica y firma del servidor (se imprimen en el documento cuando están activas). */
    notificationEnabled?: boolean | null;
    notificationDate?: string | null;
    /** Hora HH:mm:ss (hora de Ecuador). */
    notificationTime?: string | null;
    employeeSignatureDate?: string | null;
    employeeSignatureTime?: string | null;

    /** Tipo de documento de identidad (CEDULA / PASAPORTE) del empleado. */
    employeeIdentTypeName?: string | null;

    // Flags del tipo de acción incluidos por el backend al devolver el detalle
    actionTypeRequiresAdUserDisable?: boolean;
    actionTypeRequiresAdUserCreation?: boolean;
    actionTypeReachesVigente?: boolean;

    /** Rango de horas de asistencia que cubre la acción (HH:mm:ss); ambas horas o ninguna. */
    attendanceTimeFrom?: string | null;
    attendanceTimeTo?: string | null;
    /** 7 caracteres 0/1, lunes a domingo. */
    attendanceWeekdays?: string | null;
}

/**
 * Bloque de comunicación electrónica y firma del servidor. En las solicitudes de edición/corrección, un valor
 * ausente significa "conservar lo guardado"; si se envía, reemplaza todo el bloque (enabled=false lo borra).
 */
export interface PersonnelActionNotification {
    enabled: boolean;
    notificationDate?: string | null;
    /** HH:mm:ss */
    notificationTime?: string | null;
    employeeSignatureDate?: string | null;
    /** HH:mm:ss */
    employeeSignatureTime?: string | null;
}

export interface CreatePersonnelActionRequest {
    personId: number;
    employeeId: number;
    actionTypeId: number;
    actionNumber?: string | null;
    actionDate: string;
    effectiveDate?: string | null;
    endDate?: string | null;

    originDepartmentId?: number | null;
    originJobId?: number | null;
    originBudgetCode?: string | null;
    originBudgetProgramCode?: string | null;
    /** 0 / "" borra el valor guardado; null lo conserva (el backend no lo toca). */
    originInstitutionalProcess?: number | null;
    originManagementLevel?: number | null;
    /** 0 borra el valor guardado; null lo conserva. */
    originWorkplace?: number | null;

    destinationDepartmentId?: number | null;
    destinationJobId?: number | null;
    destinationBudgetCode?: string | null;
    destinationBudgetProgramCode?: string | null;

    previousRmu?: number | null;
    newRmu?: number | null;

    legalBasis?: string | null;
    reason?: string | null;
    observations?: string | null;

    contractId?: number | null;
    movementId?: number | null;
    employeeTypeId?: number | null;
    /** Régimen al que se aplica el movimiento o la salida; obligatorio si la persona tiene más de un régimen activo. */
    targetLaborRegimeRecordId?: number | null;

    swornDeclaration?: boolean | null;
    /** En edición/corrección: ausente conserva lo guardado. */
    possessionEnabled?: boolean | null;
    institutionalProcess?: number | null;
    managementLevel?: number | null;
    workplace?: number | null;

    dthDirectorId?: number | null;
    authorityNominatorId?: number | null;
    elaboratorId?: number | null;
    reviewerId?: number | null;
    registrarId?: number | null;

    generateDocument?: boolean;
    documentOverrides?: Record<string, string> | null;

    /** true solo desde "Ingresar Histórico": el backend exige fechas anteriores a hoy. */
    isHistoricalEntry?: boolean;

    /** Motivo de la licencia. En edición/corrección: null conserva lo guardado y 0 lo borra. */
    leaveReasonId?: number | null;
    notification?: PersonnelActionNotification | null;
    /** Rango de horas de asistencia que cubre la acción (HH:mm:ss); ambas horas o ninguna. */
    attendanceTimeFrom?: string | null;
    attendanceTimeTo?: string | null;
    /** 7 caracteres 0/1, lunes a domingo. */
    attendanceWeekdays?: string | null;
    /** Solo en edición/corrección: true borra el rango guardado. */
    clearAttendanceRange?: boolean;
}

export interface UpdatePersonnelActionRequest
    extends Omit<
        CreatePersonnelActionRequest,
        'personId' | 'employeeId' | 'actionTypeId' | 'generateDocument' | 'documentOverrides'
    > {
    /**
     * Solo lo aplica CorrectAsync (backend) -- el flujo normal de edición (BORRADOR/GENERADO)
     * lo ignora. Permite reasignar el empleado de una acción histórica, incluso uno inactivo.
     */
    employeeId?: number | null;
    /**
     * Solo lo aplica CorrectAsync (backend): reclasifica la acción a otro tipo de su misma familia
     * (por ejemplo, de "Licencia" a una de sus series).
     */
    actionTypeId?: number | null;
}

/**
 * Corrección auditable en cualquier estado (incluido VIGENTE/FINALIZADO) — a diferencia de
 * UpdatePersonnelActionRequest (solo BORRADOR/GENERADO), exige motivo y queda en el
 * historial de auditoría (ver /audit/corrections).
 */
export interface CorrectPersonnelActionRequest {
    reason: string;
    data: UpdatePersonnelActionRequest;
}

export interface ApprovePersonnelActionRequest {
    notes?: string | null;
    generateDocumentIfMissing?: boolean;
}

export interface PersonnelActionQueryFilter {
    employeeId?: number | null;
    actionTypeId?: number | null;
    status?: string | null;
    search?: string | null;
    departmentId?: number | null;
    startDate?: string | null;
    endDate?: string | null;
    page?: number;
    pageSize?: number;
}

export interface PagedPersonnelActionResult {
    items: PersonnelActionSummary[];
    totalCount: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

export interface CreatePersonnelActionResponse {
    actionId: number;
    actionNumber?: string | null;
    status: string;
    generatedDocumentId?: number | null;
    pdfBase64?: string | null;
    fileName?: string | null;
}

export interface GenerateDocumentOverridesRequest {
    overrides?: Record<string, string> | null;
}

export interface UploadSignedDocumentRequest {
    storedFileId: number;
    comment?: string | null;
    /** true solo desde "Ingresar Histórico": omite aprovisionamiento/bloqueo AD en backend. */
    isHistoricalEntry?: boolean;
    /** Confirmación de reemplazo cuando la acción ya tiene un firmado cargado (si no, el backend responde 409). */
    replaceExisting?: boolean;
    /** Motivo del reemplazo; obligatorio con replaceExisting. */
    replaceReason?: string | null;
}

export interface CancelPersonnelActionRequest {
    reason: string;
}

export interface CommentRequest {
    comment?: string | null;
}

export interface PersonnelActionStatusHistory {
    historyId: number;
    actionId: number;
    statusTypeId?: number | null;
    fromStatus?: string | null;
    statusCode: string;
    comment?: string | null;
    changedBy?: number | null;
    changedAt: string;
}