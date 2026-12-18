import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { RolesAPI, UserRolesAPI } from "@/lib/api";
import type { ApiResponse, PagedResult } from "@/lib/api";
import type { Role, UserRole } from "@/features/auth";
import { unwrapPage } from "@/lib/unwrapPagedItems";

/**
 * Nombres de los roles vigentes de cada usuario (clave: id del usuario en minúsculas).
 * Usa las mismas consultas y claves que "Asignación de roles" y "Roles" (comparten caché).
 */
export function useUserRoleNames() {
  const assignments = useQuery<ApiResponse<PagedResult<UserRole>>>({
    queryKey: ["user-roles"],
    queryFn: () => UserRolesAPI.listAll(),
  });
  const roles = useQuery<ApiResponse<PagedResult<Role>>>({
    queryKey: ["roles"],
    queryFn: () => RolesAPI.list(1, 10000),
    refetchOnWindowFocus: false,
  });

  const byUser = useMemo(() => {
    const map = new Map<string, string[]>();
    if (assignments.data?.status !== "success" || roles.data?.status !== "success") return map;
    const names = new Map(unwrapPage<Role>(roles.data.data).items.map((r) => [Number(r.id), r.name]));
    for (const a of unwrapPage<UserRole>(assignments.data.data).items) {
      if (a.isDeleted) continue;
      const key = String(a.userId).toLowerCase();
      const list = map.get(key) ?? [];
      list.push(names.get(Number(a.roleId)) ?? `Rol ${a.roleId}`);
      map.set(key, list);
    }
    map.forEach((list) => list.sort((x, y) => x.localeCompare(y, "es")));
    return map;
  }, [assignments.data, roles.data]);

  return { byUser, isLoading: assignments.isLoading || roles.isLoading, isError: assignments.isError || roles.isError };
}
