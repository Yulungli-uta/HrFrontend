import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Política de sesión ante un 401:
//  - API de RH (valida el token con el servicio de autenticación del sistema): renueva el token y, si sigue en 401, cierra sesión.
//  - Firma electrónica (valida el token contra OTRO servidor): un 401 con token vigente NO cierra sesión ni renueva el token.
const state = vi.hoisted(() => ({
  expired: false,
  refreshCalls: 0,
}));

vi.mock("@/features/auth", () => ({
  tokenService: {
    getAccessToken: () => "access-token",
    getRefreshToken: () => "refresh-token",
    isTokenExpired: () => state.expired,
    setTokens: () => undefined,
  },
  authService: {
    refreshToken: async () => {
      state.refreshCalls += 1;
      return { accessToken: "new-access-token", refreshToken: "new-refresh-token" };
    },
  },
}));

// El logger de peticiones usa `window`/`localStorage` al importarse; en pruebas (entorno node) se reemplaza por uno sin efectos.
vi.mock("./logger", () => ({
  apiLogger: new Proxy({}, { get: () => () => undefined }),
}));

import { apiFetch, registerForceLogoutCallback } from "./fetch";
import { validatesTokenWithExternalAuth } from "./config";

const unauthorized = () =>
  new Response(JSON.stringify({ title: "Unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });

describe("401 y cierre de sesión", () => {
  const logout = vi.fn();

  beforeEach(() => {
    state.expired = false;
    state.refreshCalls = 0;
    logout.mockClear();
    registerForceLogoutCallback(logout);
    vi.stubGlobal("fetch", vi.fn(async () => unauthorized()));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("solo la firma electrónica se considera servicio con autenticación externa", () => {
    expect(validatesTokenWithExternalAuth("/api/v1/signature/admin/callback-endpoints")).toBe(true);
    expect(validatesTokenWithExternalAuth("/api/v1/rh/employees")).toBe(false);
    expect(validatesTokenWithExternalAuth("/api/auth/validate-token")).toBe(false);
  });

  it("un 401 del servicio de firma con token vigente no cierra la sesión ni renueva el token", async () => {
    const res = await apiFetch("/api/v1/signature/admin/callback-endpoints");

    expect(res.status).toBe("error");
    if (res.status === "error") {
      expect(res.error.code).toBe(401);
      expect(res.error.message).toContain("firma electrónica");
      expect(res.error.message).toContain("sigue activa");
    }
    expect(logout).not.toHaveBeenCalled();
    expect(state.refreshCalls).toBe(0);
  });

  it("un 401 del servicio de firma con token vencido renueva el token una vez y, si persiste, tampoco cierra la sesión", async () => {
    state.expired = true;

    const res = await apiFetch("/api/v1/signature/admin/callback-endpoints");

    expect(res.status).toBe("error");
    expect(state.refreshCalls).toBe(1);
    expect(logout).not.toHaveBeenCalled();
  });

  it("un 401 de la API de RH sí renueva el token y, si persiste, cierra la sesión", async () => {
    const res = await apiFetch("/api/v1/rh/employees");

    expect(res.status).toBe("error");
    expect(state.refreshCalls).toBe(1);
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
