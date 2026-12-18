import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { Loader2, Search, UserCog, Users } from "lucide-react";
import { ActionIconButton } from "@/components/ui/action-icon-button";
import { userRolesFocusState } from "@/lib/userRolesFocus";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { DataPagination } from "@/components/ui/DataPagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserRolesAPI } from "@/lib/api";
import { useAllAuthUsers } from "@/hooks/useAllAuthUsers";
import type { ApiResponse, PagedResult } from "@/lib/api";
import type { User, UserRole } from "@/features/auth";
import { formatDate } from "@/lib/clock";
import { parseApiError } from "@/lib/error-handling";
import { unwrapPage } from "@/lib/unwrapPagedItems";

interface RoleUserRow {
  userId: string;
  name: string;
  email: string;
  userType: string;
  isActive: boolean | null;
  assignedAt: string;
  expiresAt: string | null;
}

/** Usuarios que tienen el rol. Solo consulta: las altas y bajas se hacen en "Asignación de roles". */
export function RoleUsersTab({ roleId, roleName }: { roleId: number; roleName: string }) {
  const [, setLocation] = useLocation();
  // Abre "Asignación de roles" con la persona cargada; el aviso "Volver" regresa a esta pestaña.
  const editUserRoles = (r: RoleUserRow) =>
    setLocation("/admin/user-roles", {
      state: userRolesFocusState({
        userId: r.userId,
        email: r.email,
        returnTo: `/admin/roles/${roleId}?tab=usuarios`,
        returnLabel: `el rol ${roleName}`,
      }),
    });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Misma consulta y clave que la pantalla "Asignación de roles" (comparten caché).
  const assignments = useQuery<ApiResponse<PagedResult<UserRole>>>({
    queryKey: ["user-roles"],
    queryFn: () => UserRolesAPI.listAll(),
  });
  const users = useAllAuthUsers();

  const rows = useMemo<RoleUserRow[]>(() => {
    const list =
      assignments.data?.status === "success"
        ? unwrapPage<UserRole>(assignments.data.data).items
        : [];
    const byId = new Map((users.data ?? []).map((u) => [u.id.toLowerCase(), u]));
    return list
      .filter((a) => a.roleId === roleId && !a.isDeleted)
      .map((a) => {
        const u = byId.get(String(a.userId).toLowerCase());
        return {
          userId: a.userId,
          name: u?.displayName?.trim() || u?.email || "Usuario no encontrado",
          email: u?.email ?? a.userId,
          userType: u?.userType ?? "-",
          isActive: u ? u.isActive : null,
          assignedAt: a.assignedAt,
          expiresAt: a.expiresAt,
        };
      })
      .sort((x, y) => x.name.localeCompare(y.name, "es"));
  }, [assignments.data, users.data, roleId]);

  const term = search.trim().toLowerCase();
  const filtered = useMemo(
    () => (term ? rows.filter((r) => `${r.name} ${r.email}`.toLowerCase().includes(term)) : rows),
    [rows, term]
  );
  useEffect(() => setPage(1), [term, roleId]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  if (assignments.isLoading || users.isLoading) {
    return (
      <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando usuarios del rol…
      </p>
    );
  }
  if (assignments.isError || users.isError) {
    return (
      <p role="alert" className="alert-error text-sm">
        {parseApiError(assignments.error ?? users.error).message || "No se pudieron cargar los usuarios del rol."}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative min-w-0 flex-1 sm:max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70" aria-hidden="true" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o correo…"
            className="pl-9"
            aria-label="Buscar usuario del rol"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">
            {filtered.length} de {rows.length} usuario(s)
          </span>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/user-roles">
              <Users className="mr-1.5 h-4 w-4" aria-hidden="true" /> Asignar o quitar usuarios
            </Link>
          </Button>
        </div>
      </div>

      <ResponsiveDataView
        items={pageRows}
        getKey={(r) => r.userId}
        empty={
          <p className="py-8 text-center text-sm text-muted-foreground">
            {rows.length === 0 ? "Ningún usuario tiene este rol." : "Ningún usuario coincide con la búsqueda."}
          </p>
        }
        renderTable={(items) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Correo</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Asignado el</TableHead>
                <TableHead>Vence</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((r) => (
                <TableRow key={r.userId}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{r.email}</TableCell>
                  <TableCell className="text-sm">{r.userType}</TableCell>
                  <TableCell>
                    {r.isActive === null ? (
                      <StatusBadge tone="neutral">Sin datos</StatusBadge>
                    ) : (
                      <StatusBadge tone={r.isActive ? "success" : "neutral"}>{r.isActive ? "Activo" : "Inactivo"}</StatusBadge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{formatDate(r.assignedAt)}</TableCell>
                  <TableCell className="text-sm">{r.expiresAt ? formatDate(r.expiresAt) : "Sin vencimiento"}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end">
                      <ActionIconButton icon={UserCog} label="Editar roles de este usuario" tone="primary" onClick={() => editUserRoles(r)} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        renderCard={(r) => (
          <div className="space-y-1">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 break-words font-medium">{r.name}</p>
              {r.isActive !== null && (
                <StatusBadge tone={r.isActive ? "success" : "neutral"}>{r.isActive ? "Activo" : "Inactivo"}</StatusBadge>
              )}
            </div>
            <p className="break-all text-xs text-muted-foreground">{r.email}</p>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {r.userType} · Asignado el {formatDate(r.assignedAt)}
                {r.expiresAt ? ` · Vence ${formatDate(r.expiresAt)}` : ""}
              </p>
              <ActionIconButton icon={UserCog} label="Editar roles de este usuario" tone="primary" touch onClick={() => editUserRoles(r)} />
            </div>
          </div>
        )}
      />

      {filtered.length > pageSize && (
        <DataPagination
          page={page}
          totalPages={totalPages}
          totalCount={filtered.length}
          pageSize={pageSize}
          hasPreviousPage={page > 1}
          hasNextPage={page < totalPages}
          onPageChange={setPage}
          onPageSizeChange={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}
