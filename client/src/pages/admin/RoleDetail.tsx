import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useParams, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, KeyRound, Loader2, Menu, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";
import { RolesAPI } from "@/lib/api";
import type { ApiResponse } from "@/lib/api";
import type { Role } from "@/features/auth";
import RoleMenuItemsPage from "@/pages/admin/RoleMenuItems";
import RoleActionPermissionsPage from "@/pages/admin/RoleActionPermissions";
import { RoleUsersTab } from "@/components/admin/RoleUsersTab";

type TabKey = "menus" | "permisos" | "usuarios";

/** El servicio a veces envuelve dos veces ({ success, data: rol }); se aceptan ambas formas. */
function unwrapRole(resp: ApiResponse<Role> | undefined): Role | null {
  if (!resp || resp.status !== "success" || !resp.data) return null;
  const d = resp.data as Role & { success?: boolean; data?: Role };
  if (d.success === true && d.data) return d.data;
  return typeof d.id === "number" || typeof d.id === "string" ? d : null;
}

/**
 * Página de un rol: qué ve (menús), qué puede hacer (permisos de acción) y quién lo tiene (usuarios).
 * El rol queda fijo en las tres pestañas. Los permisos reales los aplica el backend.
 */
export default function RoleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [, setLocation] = useLocation();
  const roleId = Number(id);
  const search = useSearch();
  // ?tab=usuarios: volver a la pestaña de origen (p. ej. desde "Asignación de roles").
  const [tab, setTab] = useState<TabKey>(() => {
    const t = new URLSearchParams(search).get("tab");
    return t === "permisos" || t === "usuarios" ? t : "menus";
  });
  const [menusDirty, setMenusDirty] = useState(false);
  const [permsDirty, setPermsDirty] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const dirty = menusDirty || permsDirty;

  const roleQuery = useQuery<ApiResponse<Role>>({
    queryKey: ["roles", "detail", roleId],
    queryFn: () => RolesAPI.get(roleId),
    enabled: Number.isFinite(roleId) && roleId > 0,
    refetchOnWindowFocus: false,
  });
  const role = useMemo(() => unwrapRole(roleQuery.data), [roleQuery.data]);

  // Cerrar la pestaña o recargar con cambios sin guardar: el navegador pregunta.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const goBack = () => (dirty ? setConfirmLeave(true) : setLocation("/admin/roles"));
  const onMenusDirty = useCallback((v: boolean) => setMenusDirty(v), []);
  const onPermsDirty = useCallback((v: boolean) => setPermsDirty(v), []);

  const back = (
    <Button type="button" variant="ghost" size="sm" className="-ml-2" onClick={goBack}>
      <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" /> Volver a Roles
    </Button>
  );

  if (!Number.isFinite(roleId) || roleId <= 0) {
    return (
      <div className="container mx-auto space-y-3 p-3 sm:p-6">
        {back}
        <p role="alert" className="alert-error text-sm">El rol indicado no es válido.</p>
      </div>
    );
  }
  if (roleQuery.isLoading) {
    return (
      <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando rol…
      </p>
    );
  }
  if (!role) {
    return (
      <div className="container mx-auto space-y-3 p-3 sm:p-6">
        {back}
        <p role="alert" className="alert-error text-sm">No se encontró el rol o no tiene acceso a él.</p>
      </div>
    );
  }

  const dot = <span className="ml-1 inline-block h-2 w-2 rounded-full bg-warning" aria-label="Cambios sin guardar" />;

  return (
    <div className="container mx-auto space-y-4 p-3 sm:p-6">
      {back}

      <Card>
        <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start sm:justify-between sm:p-4">
          <div className="min-w-0">
            <h1 className="page-title flex items-center gap-2 break-words text-xl sm:text-2xl">
              <ShieldCheck className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{role.name}</span>
            </h1>
            <p className="page-subtitle">{role.description || "Sin descripción"}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={role.isActive ? "success" : "neutral"}>{role.isActive ? "Activo" : "Inactivo"}</StatusBadge>
          </div>
        </CardContent>
      </Card>

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
        <TabsList className="max-sm:flex max-sm:w-full max-sm:justify-start">
          <TabsTrigger value="menus" className="gap-1.5">
            <Menu className="h-4 w-4" aria-hidden="true" /> Menús {menusDirty && dot}
          </TabsTrigger>
          <TabsTrigger value="permisos" className="gap-1.5">
            <KeyRound className="h-4 w-4" aria-hidden="true" /> Permisos de acción {permsDirty && dot}
          </TabsTrigger>
          <TabsTrigger value="usuarios" className="gap-1.5">
            <Users className="h-4 w-4" aria-hidden="true" /> Usuarios
          </TabsTrigger>
        </TabsList>

        {/* Las pestañas de edición se mantienen montadas para no perder lo marcado al cambiar de pestaña. */}
        <TabsContent value="menus" forceMount className="mt-4 data-[state=inactive]:hidden">
          <RoleMenuItemsPage fixedRoleId={String(roleId)} onDirtyChange={onMenusDirty} />
        </TabsContent>
        <TabsContent value="permisos" forceMount className="mt-4 data-[state=inactive]:hidden">
          <RoleActionPermissionsPage fixedRoleId={String(roleId)} onDirtyChange={onPermsDirty} />
        </TabsContent>
        <TabsContent value="usuarios" className="mt-4">
          <RoleUsersTab roleId={roleId} roleName={role.name} />
        </TabsContent>
      </Tabs>

      <UnsavedChangesDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onConfirmExit={() => {
          setConfirmLeave(false);
          setLocation("/admin/roles");
        }}
      />
    </div>
  );
}
