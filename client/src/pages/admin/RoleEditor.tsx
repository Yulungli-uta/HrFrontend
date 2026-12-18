import { useMemo } from "react";
import { Redirect, useSearch } from "wouter";

/**
 * Rutas anteriores (/admin/role-editor y /admin/role-menu-items): la edición de un rol ahora está en
 * su página (/admin/roles/:id). Se conserva solo para que los enlaces guardados sigan funcionando.
 */
export default function RoleEditorPage() {
  const search = useSearch();
  const roleId = useMemo(() => new URLSearchParams(search).get("roleId"), [search]);
  const target = roleId && /^\d+$/.test(roleId) ? `/admin/roles/${roleId}` : "/admin/roles";
  return <Redirect to={target} replace />;
}
