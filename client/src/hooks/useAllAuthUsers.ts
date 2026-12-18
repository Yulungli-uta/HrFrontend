import { useQuery } from "@tanstack/react-query";
import { AuthUsersAPI } from "@/lib/api";
import type { User } from "@/features/auth";
import { unwrapPage } from "@/lib/unwrapPagedItems";

const PAGE = 200;

/** Recorre todas las páginas de usuarios (el servicio limita 200 por página; hoy son unos 640). */
async function fetchAllAuthUsers(): Promise<User[]> {
  const out: User[] = [];
  for (let page = 1; page <= 50; page++) {
    const res = await AuthUsersAPI.listPaged({ page, pageSize: PAGE });
    if (res.status !== "success") throw new Error(res.error?.message || "No se pudo cargar los usuarios.");
    const { items, totalCount } = unwrapPage<User>(res.data);
    out.push(...items);
    if (items.length < PAGE || out.length >= totalCount) break;
  }
  return out;
}

/** Todos los usuarios, en caché 5 minutos. Para cruzar con asignaciones de roles (filtros por rol). */
export function useAllAuthUsers(enabled = true) {
  return useQuery({
    queryKey: ["auth-users", "all"],
    queryFn: fetchAllAuthUsers,
    staleTime: 5 * 60_000,
    enabled,
  });
}
