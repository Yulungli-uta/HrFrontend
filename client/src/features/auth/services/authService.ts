// features/auth/services/authService.ts
import { ApiResponse } from "@/lib/api";
import { TokenPair, UserSession, LoginRequest } from "../types/authTypes";
import { tokenService } from "./tokenService";
import { getBrowserId, getDeviceInfo } from "@/utils/browserId";
import { logger } from "@/lib/logger";
import { AzureExchangeError, failureCodeFromHttpStatus } from "./azureLoginMessages";
import { toSessionConflict } from "./sessionConflict";

const AUTH_API_BASE_URL =
  import.meta.env.VITE_AUTH_API_BASE_URL || "http://localhost:5010";

const APP_CLIENT_ID = import.meta.env.VITE_APP_CLIENT_ID;

/** -------------------------------------------
 * Cliente seguro para autenticación
 * ------------------------------------------- */
async function authFetch<T = any>(
  path: string,
  init: RequestInit = {}
): Promise<ApiResponse<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  const { headers: initHeaders, ...requestInit } = init;

  try {
    const res = await fetch(`${AUTH_API_BASE_URL}${path}`, {
      credentials: "include",
      ...requestInit,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(initHeaders ?? {}),
      },
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (res.ok) {
      if (res.status === 204) {
        return { status: "success", data: undefined as T };
      }

      try {
        const data = await res.json();
        return { status: "success", data };
      } catch {
        const text = await res.text();
        return { status: "success", data: text as T };
      }
    }

    // Errores HTTP
    let details: any;
    try {
      details = await res.json();
    } catch {
      try {
        details = await res.text();
      } catch {
        details = res.statusText;
      }
    }

    return {
      status: "error",
      error: {
        code: res.status,
        message: `HTTP Error ${res.status}: ${res.statusText}`,
        details,
      },
    };
  } catch (err: unknown) {
    clearTimeout(timeout);

    return {
      status: "error",
      error: {
        code: 0,
        message:
          (err as any).name === "AbortError"
            ? "Request timed out"
            : `Network error: ${(err as any).message || "Unknown error"}`,
      },
    };
  }
}

/** Error de GET /api/auth/me con el código HTTP (0 = red o tiempo agotado), para decidir si se puede usar un respaldo. */
export class CurrentUserError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "CurrentUserError";
  }
}

/** -------------------------------------------
 * Servicio de autenticación
 * ------------------------------------------- */
export const authService = {
  /** -----------------------------------------
   * LOGIN LOCAL
   * -------------------------------------- */
  async loginLocal(credentials: LoginRequest, confirmTakeover = false): Promise<TokenPair> {
    logger.auth.debug("loginLocal initiated", credentials.email);

    const res = await authFetch<{
      data: TokenPair;
      success: boolean;
      message: string;
    }>("/api/auth/login", {
      method: "POST",
      headers: { "X-Device-Info": getDeviceInfo() },
      body: JSON.stringify({ ...credentials, browserId: getBrowserId(), ...(confirmTakeover ? { confirmTakeover: true } : {}) }),
    });

    if (res.status === "error") {
      const conflict = toSessionConflict(res.error);
      if (conflict) throw conflict;
      logger.auth.error("loginLocal failed", res.error.code);
      throw new Error(res.error.message ?? "Credenciales inválidas");
    }

    if (res.data?.success && res.data?.data) {
      logger.auth.debug("loginLocal success");
      return res.data.data;
    }

    throw new Error("Estructura de respuesta inválida");
  },

  /** -----------------------------------------
   * REFRESH TOKEN
   * -------------------------------------- */
  async refreshToken(refreshToken: string): Promise<TokenPair> {
    logger.auth.debug("refreshToken initiated");

    const res = await authFetch<{ data: TokenPair; success: boolean }>(
      "/api/auth/refresh",
      {
        method: "POST",
        body: JSON.stringify({ refreshToken }),
      }
    );

    if (res.status === "error") {
      logger.auth.error("refreshToken failed", res.error.code);
      throw new Error(res.error.message ?? "Error al renovar token");
    }

    if (res.data?.success && res.data?.data) {
      logger.auth.debug("refreshToken success");
      return res.data.data;
    }

    throw new Error("Estructura de respuesta inválida");
  },

  /** -----------------------------------------
   * LOGOUT — revoca la sesión en el servidor
   * -------------------------------------- */
  /**
   * Best-effort: revoca el refresh token en RepositoryUta para que la sesión
   * de 7 días no quede activa tras cerrar sesión. Nunca lanza: si el servidor
   * no responde, el logout local (limpieza de tokens) procede igual.
   */
  async logout(refreshToken: string, reason?: string): Promise<void> {
    logger.auth.debug("logout (revocación en servidor) initiated");

    const res = await authFetch("/api/auth/logout", {
      method: "POST",
      body: JSON.stringify(reason ? { refreshToken, reason } : { refreshToken }),
    });

    if (res.status === "error") {
      logger.auth.error("logout en servidor falló (la sesión local se limpia igual)", res.error.code);
      return;
    }

    logger.auth.debug("logout en servidor OK");
  },

  /** -----------------------------------------
   * GET CURRENT USER
   * -------------------------------------- */
  async getCurrentUser(accessToken: string): Promise<UserSession> {
    logger.auth.debug("getCurrentUser initiated");

    const res = await authFetch<{ data: UserSession; success: boolean }>(
      "/api/auth/me",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (res.status === "error") {
      logger.auth.error("getCurrentUser failed", res.error.code);
      throw new CurrentUserError(
        res.error.message ?? "Error al obtener información del usuario",
        Number(res.error.code) || 0
      );
    }

    if (res.data?.success && res.data?.data) {
      // /api/auth/me no trae username ni fullName: se completan para que la sesión cumpla UserSession.
      const raw = res.data.data;
      const user: UserSession = {
        ...raw,
        username: raw.username ?? raw.email ?? "",
        fullName: raw.fullName ?? raw.displayName ?? "",
      };
      const adGroups = tokenService.extractAdGroups(accessToken);
      logger.auth.debug(
        adGroups.length > 0
          ? `Grupos AD recibidos en JWT: ${adGroups.length}`
          : "No hay grupos AD en el JWT (AD inactivo o usuario sin grupos)"
      );
      logger.auth.debug("getCurrentUser OK");
      return { ...user, adGroups };
    }

    throw new Error("Estructura de respuesta inválida");
  },

  /** -----------------------------------------
   * OBTENER URL DE LOGIN AZURE
   * -------------------------------------- */
  async getAzureAuthUrl(codeChallenge?: string): Promise<{ url: string; state: string }> {
    logger.auth.debug("getAzureAuthUrl initiated");

    const browserId = getBrowserId();

    const params = new URLSearchParams({
      clientId: APP_CLIENT_ID,
      browserId, // 🔥 CLAVE para Opción A
      deviceInfo: getDeviceInfo(),
      ...(codeChallenge ? { codeChallenge } : {}),
    });

    const res = await authFetch<{
      data: { url: string; state: string };
      success: boolean;
    }>(`/api/auth/azure/url?${params.toString()}`);

    if (res.status === "error") {
      logger.auth.error("getAzureAuthUrl failed", res.error.code);
      throw new AzureExchangeError(
        failureCodeFromHttpStatus(Number(res.error.code)),
        res.error.message ?? "Error al obtener URL de Azure"
      );
    }

    if (res.data?.success && res.data?.data) {
      logger.auth.debug("getAzureAuthUrl success");
      return res.data.data;
    }

    throw new Error("Estructura de respuesta inválida");
  },

  /** -----------------------------------------
   * HANDLE CALLBACK AZURE
   * -------------------------------------- */
  async handleAzureCallback(code: string, state: string): Promise<TokenPair> {
    logger.auth.debug("handleAzureCallback initiated");

    const res = await authFetch<{ data: TokenPair; success: boolean }>(
      `/api/auth/azure/callback?code=${encodeURIComponent(
        code
      )}&state=${encodeURIComponent(state)}`
    );

    if (res.status === "error") {
      logger.auth.error("Azure callback failed", res.error.code);
      throw new Error(
        res.error.message ?? "Error al procesar autenticación con Azure"
      );
    }

    if (res.data?.success && res.data?.data) {
      logger.auth.debug("Azure callback OK");
      return res.data.data;
    }

    throw new Error("Estructura de respuesta inválida");
  },

  /** -----------------------------------------
   * INTERCAMBIO PKCE (login Office 365)
   * -------------------------------------- */
  /**
   * Canjea el deliveryCode recibido por WebSocket por el par de tokens real,
   * demostrando posesión del codeVerifier que nunca salió de esta pestaña.
   * Ver features/auth/services/pkce.ts.
   */
  async exchangeAzureDeliveryCode(
    deliveryCode: string,
    codeVerifier: string,
    confirmTakeover = false
  ): Promise<TokenPair> {
    logger.auth.debug("exchangeAzureDeliveryCode initiated");

    const res = await authFetch<{ data: TokenPair; success: boolean }>(
      "/api/auth/azure/exchange",
      {
        method: "POST",
        body: JSON.stringify({ deliveryCode, codeVerifier, ...(confirmTakeover ? { confirmTakeover: true } : {}) }),
      }
    );

    if (res.status === "error") {
      const conflict = toSessionConflict(res.error);
      if (conflict) throw conflict;
      logger.auth.error("exchangeAzureDeliveryCode failed", res.error.code);
      throw new AzureExchangeError(
        failureCodeFromHttpStatus(Number(res.error.code)),
        res.error.message ?? "Código de entrega inválido o expirado"
      );
    }

    if (res.data?.success && res.data?.data) {
      logger.auth.debug("exchangeAzureDeliveryCode success");
      return res.data.data;
    }

    throw new Error("Estructura de respuesta inválida");
  },

  /** Descarta la sesión recién emitida cuando el usuario cancela el aviso de sesión única. Nunca lanza. */
  async cancelAzureDelivery(deliveryCode: string, codeVerifier: string): Promise<void> {
    await authFetch("/api/auth/azure/exchange", {
      method: "POST",
      body: JSON.stringify({ deliveryCode, codeVerifier, cancel: true }),
    });
  },

  /** -----------------------------------------
   * RECLAMO DEL LOGIN PENDIENTE (login Office 365)
   * -------------------------------------- */
  /**
   * Si el aviso de entrega no llegó a esta pestaña (celular en segundo plano, conexión en tiempo real
   * caída), pregunta al servidor por el deliveryCode de ESTE intento con el browserId y el codeChallenge.
   * El código solo se canjea con el codeVerifier que únicamente esta pestaña conoce. Nunca lanza:
   * un servidor que aún no tiene el endpoint (404), el límite de uso o la red caída equivalen a "nada pendiente".
   */
  async claimAzureDelivery(codeChallenge: string): Promise<string | null> {
    const res = await authFetch<{ data?: { deliveryCode?: string | null }; success: boolean }>(
      "/api/auth/azure/claim",
      {
        method: "POST",
        body: JSON.stringify({ browserId: getBrowserId(), codeChallenge }),
      }
    );

    if (res.status === "error") {
      logger.auth.debug("claimAzureDelivery sin resultado", res.error.code);
      return null;
    }
    return res.data?.data?.deliveryCode ?? null;
  },
};
