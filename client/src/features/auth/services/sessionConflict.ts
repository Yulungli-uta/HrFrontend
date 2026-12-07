// features/auth/services/sessionConflict.ts
// Sesión única (SINGLE_SESSION_MODE en HR.tbl_Parameters): el servidor responde 409 SESSION_ALREADY_ACTIVE
// cuando el usuario ya tiene otra sesión viva y hay que pedirle confirmación antes de cerrarla.

export interface ActiveSessionInfo {
  deviceInfo?: string | null;
  ipAddress?: string | null;
  startedAt?: string | null;
  lastActivityAt?: string | null;
}

export class SessionConflictError extends Error {
  readonly info: ActiveSessionInfo;

  constructor(info: ActiveSessionInfo) {
    super("SESSION_ALREADY_ACTIVE");
    this.name = "SessionConflictError";
    this.info = info;
  }
}

/** Devuelve el error de conflicto si la respuesta de error del servidor es un 409 SESSION_ALREADY_ACTIVE. */
export function toSessionConflict(error: { code?: number | string; details?: unknown }): SessionConflictError | null {
  if (Number(error.code) !== 409) return null;
  const body = error.details as { code?: string; data?: ActiveSessionInfo } | undefined;
  if (!body || typeof body !== "object" || body.code !== "SESSION_ALREADY_ACTIVE") return null;
  return new SessionConflictError(body.data ?? {});
}
