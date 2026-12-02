/**
 * Cliente HTTP base para llamadas API.
 * Principio SRP: responsabilidad única de ejecutar peticiones HTTP con autenticación.
 * Maneja autenticación, timeouts, logging, refresh automático y errores de forma centralizada.
 */

import { authService, tokenService } from '@/features/auth';
import { API_CONFIG, resolveBaseUrl, validatesTokenWithExternalAuth } from './config';
import { apiLogger } from './logger';
import { trimDeep } from '@/lib/textNormalize';

// =============================================================================
// Tipos públicos
// =============================================================================

// Textos técnicos en inglés que genera el framework (validación del modelo, 404/500 sin cuerpo, etc.) y que nunca
// deben llegar al usuario. Los mensajes de las reglas de negocio vienen en español desde el backend y no se tocan.
const TECHNICAL_HTTP_MESSAGES = [
  /validation errors? occurred/i,
  /field is required/i,
  /could not be converted/i,
  /^an error occurred/i,
  /^bad request$/i,
  /^not found$/i,
  /^internal server error$/i,
  /^unauthorized$/i,
  /^forbidden$/i,
  /^error http \d+$/i,
  /^request failed/i,
];

function toFriendlyHttpMessage(status: number, message: string): string {
  if (!TECHNICAL_HTTP_MESSAGES.some((pattern) => pattern.test(message.trim()))) return message;
  if (status === 400 || status === 422) return 'Revise los datos ingresados: hay campos obligatorios o con un formato incorrecto.';
  if (status === 401) return 'Su sesión expiró o no es válida. Inicie sesión nuevamente.';
  if (status === 403) return 'No tiene permiso para realizar esta acción.';
  if (status === 404) return 'No se encontró el registro solicitado.';
  if (status === 409) return 'La operación no se puede completar porque entra en conflicto con otro registro.';
  if (status >= 500) return 'Ocurrió un problema en el servidor. Intente nuevamente; si persiste, contacte a soporte técnico.';
  return 'No se pudo completar la operación. Intente nuevamente.';
}

export type ApiResponse<T> =
  | { status: 'success'; data: T }
  | { status: 'error'; error: ApiError };

export interface ApiError {
  code: number;
  message: string;
  details?: unknown;
}

export interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
}

// =============================================================================
// Estado global de refresh (evita refresh simultáneos)
// =============================================================================

let refreshPromise: Promise<string | null> | null = null;

// =============================================================================
// Callback de logout forzado — registrado por AuthContext al montar.
// Permite que el 401 definitivo limpie el estado React antes de redirigir.
// DIP: fetch.ts no depende de AuthContext directamente, solo del contrato.
// =============================================================================

let forceLogoutCallback: (() => void) | null = null;

/**
 * Registra el callback que AuthContext provee para ejecutar logout limpio.
 * Debe llamarse una sola vez al montar AuthProvider.
 */
export function registerForceLogoutCallback(cb: () => void): void {
  forceLogoutCallback = cb;
}

// =============================================================================
// Helpers internos
// =============================================================================

function nowMs(): number {
  return typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now();
}

function newRequestId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Enmascara campos sensibles en el payload para evitar exponer secretos en logs. */
function maskSensitive(obj: unknown): unknown {
  if (obj == null) return obj;
  if (Array.isArray(obj)) return obj.map(maskSensitive);
  if (typeof obj !== 'object') return obj;

  const clone: Record<string, unknown> = { ...(obj as Record<string, unknown>) };
  const sensitiveKeys = new Set(
    [
      'password',
      'currentPassword',
      'newPassword',
      'refreshToken',
      'accessToken',
      'token',
      'clientSecret',
      'secret',
    ].map((s) => s.toLowerCase())
  );

  for (const k of Object.keys(clone)) {
    if (sensitiveKeys.has(k.toLowerCase())) {
      clone[k] = '***';
    } else {
      clone[k] = maskSensitive(clone[k]);
    }
  }
  return clone;
}

/**
 * Si el body es un string JSON (no FormData/Blob/etc.), normaliza espacios en blanco
 * (inicio/fin/múltiples) en todos los valores string de forma recursiva, respetando
 * contraseñas/tokens/secretos (ver trimDeep). Punto único a nivel de transporte HTTP —
 * cubre todos los servicios/módulos del sistema sin repetir la lógica en cada formulario
 * (hallazgo informe UTA-DITIC-PS-027-2026, observación 2). Si el string no es JSON válido,
 * se envía sin tocar.
 */
function normalizeJsonBody(body: unknown): unknown {
  if (typeof body !== 'string') return body;
  try {
    return JSON.stringify(trimDeep(JSON.parse(body)));
  } catch {
    return body;
  }
}

function isJsonContentType(contentType: string): boolean {
  return contentType.includes('application/json') || contentType.includes('+json');
}

function wantsBinaryResponse(finalHeaders: Headers, contentType: string): boolean {
  const accept = (finalHeaders.get('Accept') || '').toLowerCase();
  const ct = (contentType || '').toLowerCase();

  if (ct.includes('application/pdf')) return true;
  if (ct.includes('application/vnd')) return true;
  if (ct.includes('application/octet-stream')) return true;
  if (ct.includes('text/csv')) return true;
  if (ct.startsWith('image/')) return true;
  if (accept.includes('application/pdf')) return true;
  if (accept.includes('application/vnd')) return true;
  if (accept.includes('application/octet-stream')) return true;
  if (accept.includes('text/csv')) return true;

  return false;
}

function clearLocalSessionArtifacts(): void {
  try {
    tokenService.clearTokens();
  } catch {
    // ignore
  }

  try {
    localStorage.removeItem('wsuta-last-activity');
    localStorage.removeItem('wsuta-employee-details');
  } catch {
    // ignore
  }
}

function redirectToLogin(): void {
  // Si AuthContext ya registró su callback, usarlo para limpiar el estado React
  // antes de redirigir (evita estado sucio en la UI).
  if (forceLogoutCallback) {
    try {
      forceLogoutCallback();
      return; // AuthContext.logout() se encarga de la redirección
    } catch {
      // Si el callback falla, caer en el fallback nativo
    }
  }

  // Fallback: limpiar artefactos y redirigir directamente
  clearLocalSessionArtifacts();

  if (typeof window !== 'undefined') {
    const loginUrl = `${import.meta.env.BASE_URL}login`;
    const currentPath = window.location.pathname + window.location.search + window.location.hash;

    if (!currentPath.includes('/login')) {
      try {
        window.location.replace(loginUrl);
      } catch {
        window.location.href = loginUrl;
      }
    }
  }
}

function buildHeaders(initHeaders?: HeadersInit, token?: string | null): Headers {
  const headers = new Headers({
    ...API_CONFIG.DEFAULT_HEADERS,
    ...((initHeaders as Record<string, string>) || {}),
  });

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  return headers;
}

async function parseSuccessResponse<T>(
  response: Response,
  headers: Headers,
  method: string,
  url: string,
  elapsedMs: number
): Promise<ApiResponse<T>> {
  const contentType = response.headers.get('content-type') || '';

  if (response.status === 204) {
    apiLogger.logResponse(method, url, response, undefined, elapsedMs);
    return { status: 'success', data: undefined as unknown as T };
  }

  if (wantsBinaryResponse(headers, contentType) && !isJsonContentType(contentType)) {
    const blob = await response.blob();
    apiLogger.logResponse(method, url, response, blob, elapsedMs);
    return { status: 'success', data: blob as unknown as T };
  }

  let rawText = '';
  try {
    rawText = await response.text();
  } catch {
    rawText = '';
  }

  let parsed: unknown = rawText;
  if (rawText && isJsonContentType(contentType)) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText;
    }
  }

  apiLogger.logResponse(method, url, response, parsed, elapsedMs);

  // Solo tratar como ApiResponse si el campo status es exactamente 'success' o 'error'
  // Evita confundir DTOs con campo status propio (ej: status: 'BORRADOR') con ApiResponse
  if (
    parsed &&
    typeof parsed === 'object' &&
    'status' in (parsed as object) &&
    ((parsed as any).status === 'success' || (parsed as any).status === 'error')
  ) {
    return parsed as ApiResponse<T>;
  }

  return { status: 'success', data: parsed as T };
}

async function parseErrorResponse(
  response: Response,
  method: string,
  url: string,
  elapsedMs: number
): Promise<ApiResponse<never>> {
  const contentType = response.headers.get('content-type') || '';

  let rawText = '';
  try {
    rawText = await response.text();
  } catch {
    rawText = '';
  }

  let parsed: unknown = rawText;
  if (rawText && isJsonContentType(contentType)) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText;
    }
  }

  apiLogger.logResponse(method, url, response, parsed, elapsedMs);

  let errorMessage = `Error HTTP ${response.status}`;
  let errorDetails: unknown = undefined;

  if (parsed && typeof parsed === 'object') {
    const p = parsed as Record<string, unknown>;
    // "detail" es el campo real del mensaje en las respuestas ProblemDetails (RFC 7807) que
    // devuelve el backend — "title" ahí es solo la categoría genérica del error ("No se puede
    // completar la operación"), nunca el mensaje específico. Sin leer "detail", el usuario
    // solo veía el título genérico y nunca el motivo real del rechazo (hallazgo real 2026-09-07).
    errorMessage =
      (p.message as string) ||
      (p.detail as string) ||
      (p.error as string) ||
      (p.title as string) ||
      errorMessage;
    errorDetails = p.details ?? parsed;
  } else if (typeof parsed === 'string' && parsed.trim()) {
    errorMessage = parsed;
    errorDetails = { raw: parsed };
  }

  const apiError: ApiError = {
    code: response.status,
    message: toFriendlyHttpMessage(response.status, errorMessage),
    details: errorDetails,
  };

  apiLogger.logError(method, url, apiError, elapsedMs, response);

  return { status: 'error', error: apiError };
}

/** Mensaje cuando un servicio con autenticación externa (firma electrónica) rechaza un token que el sistema considera vigente. */
const EXTERNAL_AUTH_REJECTED_MESSAGE =
  'El servicio de firma electrónica no aceptó su sesión (usa otro servidor de autenticación). Su sesión en el sistema sigue activa: reintente y, si persiste, contacte a soporte técnico.';

function withExternalAuthMessage(result: ApiResponse<never>): ApiResponse<never> {
  if (result.status === 'error') {
    return { ...result, error: { ...result.error, message: EXTERNAL_AUTH_REJECTED_MESSAGE } };
  }
  return result;
}

async function executeRequest(
  url: string,
  headers: Headers,
  initWithoutHeaders: RequestInit,
  controller: AbortController
): Promise<Response> {
  return fetch(url, {
    credentials: API_CONFIG.CREDENTIALS,
    ...initWithoutHeaders,
    headers,
    signal: controller.signal,
  });
}

/**
 * Intenta renovar el access token usando un único refresh compartido.
 * Si varias requests reciben 401 al mismo tiempo, todas esperan la misma promesa.
 */
async function getFreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const refreshToken = tokenService.getRefreshToken();
      if (!refreshToken) return null;

      const newTokens = await authService.refreshToken(refreshToken);
      tokenService.setTokens(newTokens);

      return newTokens.accessToken;
    } catch (error) {
      apiLogger.logError(
        'POST',
        '/api/auth/refresh (renovación de token)',
        error instanceof Error ? error : new Error(String(error)),
        0
      );
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

// =============================================================================
// Cliente HTTP principal
// =============================================================================

/**
 * Función base para todas las llamadas HTTP a la API.
 * Inyecta automáticamente el token Bearer, maneja timeouts y normaliza errores.
 * Si recibe 401, intenta renovar el access token una sola vez y reintenta la petición.
 */
export async function apiFetch<T = unknown>(
  path: string,
  init: ApiFetchOptions = {}
): Promise<ApiResponse<T>> {
  const requestId = newRequestId();
  const started = nowMs();
  const startedEpoch = Date.now();

  const controller = new AbortController();
  const timeoutMs = init.timeoutMs ?? API_CONFIG.TIMEOUT;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const base = resolveBaseUrl(path);
  const url = `${base}${path}`;
  const method = (init.method || 'GET').toUpperCase();

  const normalizedBody = init.body instanceof FormData ? init.body : normalizeJsonBody(init.body);

  let bodyForLog: unknown = undefined;
  if (init.body instanceof FormData) {
    bodyForLog = init.body;
  } else if (normalizedBody != null) {
    try {
      bodyForLog =
        typeof normalizedBody === 'string' ? JSON.parse(normalizedBody as string) : normalizedBody;
    } catch {
      bodyForLog = normalizedBody;
    }
    bodyForLog = maskSensitive(bodyForLog);
  }

  try {
    const { headers: _ignored, timeoutMs: _ignoredTimeout, ...initWithoutHeaders } = init;
    if (!(init.body instanceof FormData)) {
      initWithoutHeaders.body = normalizedBody as BodyInit | null | undefined;
    }

    let accessToken = tokenService.getAccessToken();
    let headers = buildHeaders(init.headers, accessToken);
    // FormData requiere que el navegador genere el boundary de multipart/form-data.
    // Si Content-Type está fijado explícitamente, el boundary no se incluye → 415.
    if (init.body instanceof FormData) headers.delete('Content-Type');

    apiLogger.logRequest(method, url, headers, bodyForLog, startedEpoch);

    let response = await executeRequest(url, headers, initWithoutHeaders, controller);

    // Servicio con autenticación externa (firma electrónica): si rechaza un token que NO ha vencido, el problema no es la sesión
    // del sistema. No se renueva el token ni se cierra la sesión: se informa el error y el usuario sigue en el sistema.
    const externalAuth = validatesTokenWithExternalAuth(path);
    if (response.status === 401 && externalAuth && accessToken && !tokenService.isTokenExpired(accessToken)) {
      clearTimeout(timeoutId);
      const rejected = await parseErrorResponse(response, method, url, Math.round(nowMs() - started));
      return withExternalAuthMessage(rejected) as ApiResponse<T>;
    }

    // Si no está autorizado, intentar refresh y reintentar una sola vez
    if (response.status === 401) {
      const newAccessToken = await getFreshAccessToken();

      if (newAccessToken) {
        accessToken = newAccessToken;
        headers = buildHeaders(init.headers, accessToken);
        if (init.body instanceof FormData) headers.delete('Content-Type');

        apiLogger.logRequest(
          `${method} (RETRY)`,
          url,
          headers,
          bodyForLog,
          Date.now()
        );

        response = await executeRequest(url, headers, initWithoutHeaders, controller);
      } else {
        clearTimeout(timeoutId);

        const elapsedMs = Math.round(nowMs() - started);
        const errorResult = await parseErrorResponse(response, method, url, elapsedMs);

        redirectToLogin();
        return errorResult as ApiResponse<T>;
      }
    }

    clearTimeout(timeoutId);

    const elapsedMs = Math.round(nowMs() - started);

    if (response.ok) {
      return await parseSuccessResponse<T>(response, headers, method, url, elapsedMs);
    }

    const errorResult = await parseErrorResponse(response, method, url, elapsedMs);

    // Si incluso después del retry sigue siendo 401, cerrar sesión (salvo servicios con autenticación externa: solo se informa)
    if (response.status === 401) {
      if (externalAuth) return withExternalAuthMessage(errorResult) as ApiResponse<T>;
      redirectToLogin();
    }

    return errorResult as ApiResponse<T>;
  } catch (error) {
    clearTimeout(timeoutId);

    const elapsedMs = Math.round(nowMs() - started);

    if (error instanceof Error) {
      if (error.name === 'AbortError') {
        const apiError: ApiError = {
          code: 408,
          message: 'La solicitud excedió el tiempo de espera',
          details: { timeout: timeoutMs, requestId },
        };

        apiLogger.logError(method, url, apiError, elapsedMs);

        return { status: 'error', error: apiError };
      }

      apiLogger.logError(method, url, error, elapsedMs);

      return {
        status: 'error',
        error: {
          code: 0,
          message: error.message || 'Error de conexión',
          details: { error, requestId },
        },
      };
    }

    apiLogger.logError(method, url, new Error('Error desconocido'), elapsedMs);

    return {
      status: 'error',
      error: {
        code: 0,
        message: 'Error desconocido',
        details: { error, requestId },
      },
    };
  }
}