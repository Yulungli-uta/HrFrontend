// src/types/punchPolicy.ts
// Control de picadas por red (contrato con /attendance/punch-access de HrBackend).

export type PunchNetworkMode = 'OFF' | 'AUDIT' | 'ENFORCE';
export type PunchLogResult =
  | 'EXTERNAL_ALLOWED'
  | 'REJECTED'
  | 'AUDIT_WOULD_REJECT'
  // Control de dispositivo compartido (un dispositivo, una persona)
  | 'AUDIT_DEVICE_SHARED'
  | 'REJECTED_DEVICE_SHARED'
  // Eventos de la pantalla de picadas (Mode = CLIENT)
  | 'CLIENT_CLICK'
  | 'CLIENT_RETRY'
  | 'CLIENT_SEND_FAILED'
  | 'CLIENT_HIDDEN_BEFORE_RESPONSE'
  // Advertencia de picada cercana a la anterior
  | 'CLIENT_WARN_SHOWN'
  | 'CLIENT_WARN_CONFIRMED'
  | 'CLIENT_WARN_CANCELLED'
  // Rechazos y errores del servidor al registrar la picada (Mode = SERVER)
  | 'SRV_REJ_TOO_SOON'
  | 'SRV_REJ_NOT_OWN'
  | 'SRV_ERROR'
  // Corrección manual de la hora de una picada (Mode = MANUAL)
  | 'ADJUST_TIME';

export interface PunchNetwork {
  networkId: number;
  name: string;
  ipOrCidr: string;
  notes?: string | null;
  isActive: boolean;
  /** true = red excluida (p. ej. VPN): desde ella nadie puede picar, aunque esté dentro de una red permitida. */
  isExclusion: boolean;
  createdAt: string;
  updatedAt?: string | null;
}

export interface PunchNetworkSave {
  name: string;
  ipOrCidr: string;
  notes?: string;
  isActive: boolean;
  isExclusion: boolean;
}

export interface PunchIpCheck {
  ip: string;
  isValid: boolean;
  isCampus: boolean;
  matchedNetwork?: string | null;
  /** Red excluida que contiene la IP (nadie puede picar desde ella). */
  excludedBy?: string | null;
  message?: string | null;
}

export type PunchPolicyStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'REVOKED';

/** Una autorización de picada externa (fila del historial; nunca se borra, se revoca). */
export interface PunchPolicyItem {
  policyId: number;
  /** Null en la autorización global (toda la institución). */
  employeeId?: number | null;
  isGlobal: boolean;
  /** Autorización por régimen laboral (CONTRACT_TYPE); null en las de empleado o global. */
  laborRegimeTypeId?: number | null;
  regimeName?: string | null;
  /** Empleados con ese régimen principal vigente hoy. */
  regimeEmployees?: number | null;
  fullName: string;
  idCard?: string | null;
  department?: string | null;
  reason?: string | null;
  validFrom?: string | null;
  validTo?: string | null;
  status: PunchPolicyStatus;
  isEffective: boolean;
  authorizedByName?: string | null;
  createdAt: string;
  revokedAt?: string | null;
  revokedByName?: string | null;
  revokeReason?: string | null;
  batchId?: string | null;
  batchDepartmentName?: string | null;
}

export interface PunchPolicyCreate {
  employeeId: number;
  reason: string;
  validFrom?: string | null;
  validTo?: string | null;
}

export interface PunchPolicyGlobalCreate {
  reason: string;
  validFrom?: string | null;
  /** Obligatoria: una autorización global deja sin efecto el control por red. */
  validTo: string;
}

/** Autorización por régimen laboral: aplica a quien lo tenga como régimen principal vigente. */
export interface PunchPolicyRegimeCreate {
  laborRegimeTypeId: number;
  reason: string;
  validFrom?: string | null;
  validTo?: string | null;
}

export interface PunchPolicyRegimePreview {
  regimeName: string;
  employees: number;
  alreadyAuthorized: boolean;
}

export interface PunchPolicyDepartmentCreate {
  departmentId: number;
  includeChildren: boolean;
  reason: string;
  validFrom?: string | null;
  validTo?: string | null;
}

export interface PunchPolicyDepartmentPreview {
  departmentName: string;
  departments: number;
  employees: number;
  alreadyAuthorized: number;
  toCreate: number;
}

export interface PunchPolicyBatchResult {
  batchId: string;
  created: number;
  skipped: number;
}

export interface PunchAccessLogItem {
  logId: number;
  employeeId: number;
  employeeName: string;
  attemptedAt: string;
  ipAddress?: string | null;
  forwardedFor?: string | null;
  result: PunchLogResult;
  mode: string;
  detail?: string | null;
}

export interface PunchSettings {
  mode: PunchNetworkMode;
  /** Redes permitidas activas (las excluidas no cuentan). */
  activeNetworks: number;
  activeExclusions: number;
  /** Minutos mínimos entre picadas (bloqueo del servidor; 0 = sin regla). */
  minIntervalMinutes: number;
  /** Si la última picada del día fue hace menos de estos minutos se pide confirmar (0 = sin aviso). */
  confirmWindowMinutes: number;
  /** Regímenes (principal vigente) que pueden picar fuera del campus, salvo desde redes excluidas. */
  exemptRegimes: string[];
  /** Control de dispositivo compartido: OFF, AUDIT (solo registra) o ENFORCE (bloquea). */
  deviceMode: PunchNetworkMode;
  /** Minutos hacia atrás en que otra persona no debe haber picado desde el mismo dispositivo. */
  deviceWindowMinutes: number;
}

export interface PunchDeviceSettings {
  mode: PunchNetworkMode;
  windowMinutes: number;
}

export interface PunchTimingSettings {
  minIntervalMinutes: number;
  confirmWindowMinutes: number;
}

export interface PunchAccessInfo {
  ip?: string | null;
  isCampus: boolean;
  /** La IP está en una red excluida: no se puede picar desde ahí. */
  isExcludedNetwork: boolean;
  hasExternalPermission: boolean;
  /** El permiso externo viene del régimen laboral (p. ej. LOES). */
  exemptByRegime: boolean;
  minIntervalMinutes: number;
  confirmWindowMinutes: number;
  mode: PunchNetworkMode;
}

export const PUNCH_MODE_LABELS: Record<PunchNetworkMode, { title: string; hint: string }> = {
  OFF: { title: 'Sin control', hint: 'Cualquier persona con sesión puede picar desde cualquier lugar.' },
  AUDIT: {
    title: 'Solo registrar (recomendado para empezar)',
    hint: 'Nadie es bloqueado. Se anota en el registro quién habría sido bloqueado fuera del campus.',
  },
  ENFORCE: {
    title: 'Bloquear fuera del campus',
    hint: 'Solo se puede picar desde las redes del campus, con autorización externa vigente o por régimen exento. Nunca desde una red excluida.',
  },
};

export const PUNCH_LOG_RESULT_LABELS: Record<PunchLogResult, string> = {
  EXTERNAL_ALLOWED: 'Picada externa autorizada',
  REJECTED: 'Rechazada',
  AUDIT_WOULD_REJECT: 'Se habría rechazado (modo registro)',
  AUDIT_DEVICE_SHARED: 'Dispositivo compartido (registro)',
  REJECTED_DEVICE_SHARED: 'Rechazada: dispositivo compartido',
  CLIENT_CLICK: 'El usuario pulsó el botón de marcar',
  CLIENT_RETRY: 'La pantalla reintentó el envío',
  CLIENT_SEND_FAILED: 'Falló el envío de la picada',
  CLIENT_HIDDEN_BEFORE_RESPONSE: 'El usuario salió de la pantalla antes de la respuesta',
  CLIENT_WARN_SHOWN: 'Se advirtió que la picada anterior fue hace poco',
  CLIENT_WARN_CONFIRMED: 'Advertencia: el usuario decidió continuar',
  CLIENT_WARN_CANCELLED: 'Advertencia: el usuario canceló la picada',
  SRV_REJ_TOO_SOON: 'Rechazada: intervalo mínimo entre picadas',
  SRV_REJ_NOT_OWN: 'Rechazada: picada a nombre de otro empleado',
  SRV_ERROR: 'Error del servidor al registrar la picada',
  ADJUST_TIME: 'Hora de la picada corregida manualmente',
};
