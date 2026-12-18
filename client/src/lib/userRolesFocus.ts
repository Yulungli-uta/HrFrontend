/**
 * Abrir "Asignación de roles" con un usuario ya cargado (buscador con su correo y su tarjeta abierta).
 * El usuario viaja en el estado del historial, no en la URL, para no dejar el correo en el historial
 * del navegador ni en los registros del servidor.
 */
export interface UserRolesFocus {
  userId: string;
  email: string;
  /** Ruta a la que vuelve el aviso "Volver" (p. ej. la página del rol). */
  returnTo?: string;
  /** Texto del aviso, p. ej. "el rol Desarrollador" o "Gestión de usuarios". */
  returnLabel?: string;
}

const KEY = "userRolesFocus";

/** Estado para `setLocation("/admin/user-roles", { state: userRolesFocusState(...) })`. */
export function userRolesFocusState(focus: UserRolesFocus): Record<string, UserRolesFocus> {
  return { [KEY]: focus };
}

/** Lee el usuario a enfocar (no lo borra: React puede montar la pantalla dos veces en desarrollo). */
export function readUserRolesFocus(): UserRolesFocus | null {
  const state = window.history.state as Record<string, unknown> | null;
  const raw = state?.[KEY] as Partial<UserRolesFocus> | undefined;
  if (!raw || typeof raw.userId !== "string" || typeof raw.email !== "string") return null;
  return {
    userId: raw.userId,
    email: raw.email,
    returnTo: typeof raw.returnTo === "string" && raw.returnTo.startsWith("/") ? raw.returnTo : undefined,
    returnLabel: typeof raw.returnLabel === "string" ? raw.returnLabel : undefined,
  };
}

/** Quita el usuario del historial (al recargar, la pantalla abre normal). Llamar después de montar. */
export function clearUserRolesFocus(): void {
  const state = window.history.state as Record<string, unknown> | null;
  if (!state || !(KEY in state)) return;
  const rest = { ...state };
  delete rest[KEY];
  window.history.replaceState(rest, "");
}
