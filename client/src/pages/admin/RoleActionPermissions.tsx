import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { KeyRound, Save, Search, X, ShieldCheck, CheckSquare, Square, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { SearchableSelect, type SearchableOption } from "@/components/ui/SearchableSelect";
import { RolesAPI, RolePermissionsAPI, PermissionsCatalogAPI } from "@/lib/api";
import type { ApiResponse, PagedResult } from "@/lib/api";
import type { Role, Permission, RolePermission, CreateRolePermissionDto } from "@/features/auth";
import { useToast } from "@/hooks/use-toast";
import { parseApiError } from "@/lib/error-handling";

/* =========================
 * Helpers
 * ========================= */

function normalizePagedItems<T>(resp: any): T[] {
  if (!resp) return [];
  const d = resp.data;
  if (Array.isArray(d?.items)) return d.items as T[];
  if (Array.isArray(d?.Items)) return d.Items as T[];
  if (d?.success === true) {
    if (Array.isArray(d?.data?.items)) return d.data.items as T[];
    if (Array.isArray(d?.data?.Items)) return d.data.Items as T[];
  }
  if (Array.isArray(d)) return d as T[];
  return [];
}

/** Agrupa el catálogo plano por Module, ordenado alfabéticamente. */
function groupByModule(permissions: Permission[]): Map<string, Permission[]> {
  const map = new Map<string, Permission[]>();
  const sorted = [...permissions].sort((a, b) => a.module.localeCompare(b.module) || a.action.localeCompare(b.action));
  for (const p of sorted) {
    if (!map.has(p.module)) map.set(p.module, []);
    map.get(p.module)!.push(p);
  }
  return map;
}

/* =========================
 * Página
 * ========================= */
export default function RoleActionPermissionsPage({
  initialRoleId,
  fixedRoleId,
  onDirtyChange,
}: {
  initialRoleId?: string;
  /** Rol fijo: la pantalla va dentro de la página del rol (sin cabecera ni selector). */
  fixedRoleId?: string;
  /** Avisa si hay cambios sin guardar (para la página del rol). */
  onDirtyChange?: (dirty: boolean) => void;
} = {}) {
  const embedded = fixedRoleId !== undefined;
  const [selectedRoleIdState, setSelectedRoleId] = useState<string>(initialRoleId ?? "");
  const selectedRoleId = fixedRoleId ?? selectedRoleIdState;
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [, setDirty] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");

  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: rolesResp, isLoading: loadingRoles } = useQuery<ApiResponse<PagedResult<Role>>>({
    queryKey: ["roles"],
    queryFn: () => RolesAPI.list(1, 10000),
    refetchOnWindowFocus: false,
  });

  const { data: permsResp } = useQuery<ApiResponse<Permission[]>>({
    queryKey: ["action-permissions-catalog"],
    queryFn: () => PermissionsCatalogAPI.listAll(),
    refetchOnWindowFocus: false,
  });

  const { data: rolePermsResp, isLoading } = useQuery<ApiResponse<RolePermission[]>>({
    queryKey: ["role-permissions", selectedRoleId],
    queryFn: () => RolePermissionsAPI.getByRole(Number(selectedRoleId)),
    enabled: !!selectedRoleId,
    refetchOnWindowFocus: false,
  });

  const roles: Role[] = useMemo(() => normalizePagedItems<Role>(rolesResp), [rolesResp]);
  const activeRoles = useMemo(() => roles.filter((r) => r.isActive && !r.isDeleted), [roles]);
  const roleOptions = useMemo<SearchableOption[]>(
    () =>
      activeRoles
        .map((r) => ({ value: r.id.toString(), label: r.name, detail: r.description || undefined }))
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    [activeRoles]
  );

  const allPermissions: Permission[] = useMemo(
    () => (permsResp?.status === "success" ? permsResp.data : []),
    [permsResp]
  );

  const rolePermissions: RolePermission[] = useMemo(
    () => (rolePermsResp?.status === "success" ? rolePermsResp.data : []),
    [rolePermsResp]
  );

  const filteredPermissions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return allPermissions;
    return allPermissions.filter(
      (p) =>
        p.module.toLowerCase().includes(q) ||
        p.action.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.description ?? "").toLowerCase().includes(q)
    );
  }, [allPermissions, searchTerm]);

  const groupedPermissions = useMemo(() => groupByModule(filteredPermissions), [filteredPermissions]);
  const allIds = useMemo(() => new Set(allPermissions.map((p) => p.id)), [allPermissions]);

  /** Acciones distintas presentes en el catálogo (READ, CREATE, UPDATE, APPROVE, ...), para el selector "aplicar a todos los módulos". */
  const distinctActions = useMemo(() => {
    const set = new Set(allPermissions.map((p) => p.action));
    return Array.from(set).sort();
  }, [allPermissions]);

  const [bulkAction, setBulkAction] = useState<string>("");

  /** IDs de TODOS los permisos (de cualquier módulo) que tienen esta acción — no se limita a lo filtrado por búsqueda. */
  const idsForAction = (action: string) => allPermissions.filter((p) => p.action === action).map((p) => p.id);

  const isActionFullySelected = (action: string) => {
    const ids = idsForAction(action);
    return ids.length > 0 && ids.every((id) => isChecked(id));
  };

  useEffect(() => {
    if (!selectedRoleId) {
      setSelectedIds(new Set());
      setDirty(false);
      return;
    }
    const roleId = Number(selectedRoleId);
    const current = rolePermissions
      .filter((rp) => rp.roleId === roleId)
      .map((rp) => rp.permissionId)
      .filter((id) => allIds.has(id));
    setSelectedIds(new Set(current));
    setDirty(false);
  }, [selectedRoleId, rolePermissions, allIds]);

  const isChecked = (id: number) => selectedIds.has(id);

  const isModuleChecked = (module: string) => {
    const ids = (groupedPermissions.get(module) ?? []).map((p) => p.id);
    return ids.length > 0 && ids.every((id) => isChecked(id));
  };

  const isModuleIndeterminate = (module: string) => {
    const ids = (groupedPermissions.get(module) ?? []).map((p) => p.id);
    const anyChecked = ids.some((id) => isChecked(id));
    return anyChecked && !isModuleChecked(module);
  };

  const assignMutation = useMutation({
    mutationFn: (data: CreateRolePermissionDto) => RolePermissionsAPI.assign(data),
  });

  const removeMutation = useMutation({
    mutationFn: ({ roleId, permissionId }: { roleId: number; permissionId: number }) =>
      RolePermissionsAPI.remove(roleId, permissionId),
  });

  const handleToggle = (id: number) => {
    if (!selectedRoleId) return;
    setDirty(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleToggleModule = (module: string) => {
    if (!selectedRoleId) return;
    setDirty(true);
    const ids = (groupedPermissions.get(module) ?? []).map((p) => p.id);
    const allChecked = ids.every((id) => isChecked(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allChecked) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    if (!selectedRoleId) return;
    setDirty(true);
    setSelectedIds(new Set(allIds));
  };

  /** Marca/desmarca una acción (ej. READ) en TODOS los módulos que la tengan, de una sola vez. */
  const handleApplyActionToAll = () => {
    if (!selectedRoleId || !bulkAction) return;
    setDirty(true);
    const ids = idsForAction(bulkAction);
    const alreadyFull = isActionFullySelected(bulkAction);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (alreadyFull) {
        ids.forEach((id) => next.delete(id));
      } else {
        ids.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleClear = () => {
    if (!selectedRoleId) return;
    setDirty(true);
    setSelectedIds(new Set());
  };

  const handleResetFromServer = () => {
    if (!selectedRoleId) return;
    const roleId = Number(selectedRoleId);
    const current = rolePermissions
      .filter((rp) => rp.roleId === roleId)
      .map((rp) => rp.permissionId)
      .filter((id) => allIds.has(id));
    setSelectedIds(new Set(current));
    setDirty(false);
  };

  const handleSave = async () => {
    if (!selectedRoleId) {
      toast({
        title: "Seleccione un rol",
        description: "Debe seleccionar un rol antes de guardar.",
        variant: "destructive",
      });
      return;
    }

    const roleId = Number(selectedRoleId);
    // Solo permisos del catálogo actual: los que ya no existen no se muestran ni se tocan.
    const currentAssigned = rolePermissions
      .filter((rp) => rp.roleId === roleId)
      .map((rp) => rp.permissionId)
      .filter((id) => allIds.has(id));
    const newAssigned = Array.from(selectedIds);
    const toAdd = newAssigned.filter((id) => !currentAssigned.includes(id));
    const toRemove = currentAssigned.filter((id) => !selectedIds.has(id));

    if (!toAdd.length && !toRemove.length) {
      toast({ title: "Sin cambios", description: "No hay cambios para guardar." });
      setDirty(false);
      return;
    }

    const results = await Promise.allSettled([
      ...toAdd.map((permissionId) => assignMutation.mutateAsync({ roleId, permissionId })),
      ...toRemove.map((permissionId) => removeMutation.mutateAsync({ roleId, permissionId })),
    ]);

    const failed = results.filter((r) => r.status === "rejected");

    if (failed.length > 0) {
      toast({
        title: "Guardado parcial",
        description: `Se produjeron ${failed.length} errores al actualizar los permisos.`,
        variant: "destructive",
      });
    } else {
      toast({ title: "Cambios guardados", description: "Permisos de acción actualizados." });
    }

    setDirty(false);
    await qc.invalidateQueries({ queryKey: ["role-permissions"] });
  };

  const selectedRole = useMemo(() => roles.find((r) => r.id === Number(selectedRoleId)), [roles, selectedRoleId]);

  const pendingChanges = useMemo(() => {
    if (!selectedRoleId) return { add: 0, remove: 0 };
    const roleId = Number(selectedRoleId);
    const current = new Set(
      rolePermissions.filter((rp) => rp.roleId === roleId).map((rp) => rp.permissionId).filter((id) => allIds.has(id))
    );
    let add = 0;
    let remove = 0;
    selectedIds.forEach((id) => { if (!current.has(id)) add++; });
    current.forEach((id) => { if (!selectedIds.has(id)) remove++; });
    return { add, remove };
  }, [selectedRoleId, rolePermissions, selectedIds, allIds]);
  const pendingCount = pendingChanges.add + pendingChanges.remove;
  useEffect(() => {
    onDirtyChange?.(pendingCount > 0);
  }, [pendingCount, onDirtyChange]);
  const busy = assignMutation.isPending || removeMutation.isPending;

  const selectedRoleAssignmentsCount = useMemo(() => {
    if (!selectedRoleId) return 0;
    return rolePermissions.filter((rp) => rp.roleId === Number(selectedRoleId)).length;
  }, [rolePermissions, selectedRoleId]);

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="flex items-center space-x-2 mb-6">
          <div className="h-8 w-8 rounded bg-muted animate-pulse" />
          <div className="h-6 w-32 bg-muted rounded animate-pulse" />
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="h-64 bg-muted rounded animate-pulse" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className={embedded ? "space-y-4" : "container mx-auto space-y-4 p-3 sm:p-6"}>
      {!embedded && (
        <>
          <PageHeader
            icon={<KeyRound className="h-6 w-6 shrink-0" aria-hidden="true" />}
            title="Permisos de acción por rol"
            description='Qué acciones ("MODULO.ACCION") puede realizar cada rol.'
          />
          <Card>
            <CardContent className="p-3 sm:p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,24rem)_1fr] md:items-start md:gap-6">
                <div className="min-w-0">
                  <Label className="mb-2 block">Rol</Label>
                  <SearchableSelect
                    value={selectedRoleId || null}
                    onChange={(v) => setSelectedRoleId(v ?? "")}
                    options={roleOptions}
                    placeholder="Seleccione un rol"
                    searchPlaceholder="Escriba el nombre del rol…"
                    emptyText="Ningún rol coincide"
                    isLoading={loadingRoles}
                    ariaLabel="Seleccionar rol"
                  />
                </div>
                <p className="text-sm text-muted-foreground md:pt-7">
                  {selectedRoleId ? selectedRole?.description || "Sin descripción" : "Elija un rol para ver y cambiar sus permisos."}
                </p>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <div className="alert-info flex items-start gap-2 text-sm">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>Modo sombra activo:</strong> HrBackend todavía no bloquea por falta de permiso; solo registra quién
          sería bloqueado. El rol <strong>Administrador</strong> tiene <code className="text-xs">ADMIN.ACCESS</code>, que
          equivale a todos los permisos.
        </p>
      </div>

      <Card>
        <CardHeader className="space-y-3 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base md:text-lg">Permisos de acción</CardTitle>
            {selectedRoleId && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="outline">Guardados: {selectedRoleAssignmentsCount}</Badge>
                <Badge variant="outline">Marcados: {selectedIds.size}</Badge>
                {pendingCount > 0 && (
                  <Badge className="bg-warning text-warning-foreground hover:bg-warning">
                    Sin guardar: {pendingChanges.add > 0 ? `+${pendingChanges.add}` : ""}
                    {pendingChanges.add > 0 && pendingChanges.remove > 0 ? " / " : ""}
                    {pendingChanges.remove > 0 ? `−${pendingChanges.remove}` : ""}
                  </Badge>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70" aria-hidden="true" />
              <Input
                placeholder="Buscar por módulo, acción o descripción…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-9"
                aria-label="Buscar permiso"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/70 hover:text-foreground"
                  aria-label="Limpiar búsqueda"
                  title="Limpiar búsqueda"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleSelectAll} disabled={!selectedRoleId || allIds.size === 0}>
                <CheckSquare className="mr-1.5 h-4 w-4" aria-hidden="true" /> Marcar todo
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleClear} disabled={!selectedRoleId || selectedIds.size === 0}>
                <Square className="mr-1.5 h-4 w-4" aria-hidden="true" /> Desmarcar todo
              </Button>
            </div>
          </div>
          {/* Marcar o quitar un tipo de permiso (READ, CREATE…) en todos los módulos de una vez */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Select value={bulkAction} onValueChange={setBulkAction} disabled={!selectedRoleId}>
              <SelectTrigger className="w-full sm:w-72" aria-label="Tipo de permiso para todos los módulos">
                <SelectValue placeholder="Tipo de permiso para todos los módulos…" />
              </SelectTrigger>
              <SelectContent>
                {distinctActions.length === 0 ? (
                  <SelectItem value="no-actions" disabled>
                    No hay acciones en el catálogo
                  </SelectItem>
                ) : (
                  distinctActions.map((action) => (
                    <SelectItem key={action} value={action}>
                      {action} ({idsForAction(action).length} módulo{idsForAction(action).length !== 1 ? "s" : ""})
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <Button type="button" variant="outline" size="sm" onClick={handleApplyActionToAll} disabled={!selectedRoleId || !bulkAction}>
              {bulkAction && isActionFullySelected(bulkAction)
                ? `Quitar ${bulkAction} de todos los módulos`
                : `Marcar ${bulkAction || "…"} en todos los módulos`}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
          {!selectedRoleId ? (
            <p className="py-8 text-center text-muted-foreground">Seleccione un rol para configurar sus permisos de acción</p>
          ) : groupedPermissions.size === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              {searchTerm ? `No se encontraron permisos que coincidan con "${searchTerm}"` : "No hay permisos en el catálogo"}
            </p>
          ) : (
            // Lista vertical: un módulo debajo de otro y un permiso por línea con su descripción.
            <div className="divide-y divide-border rounded-md border border-border">
              {Array.from(groupedPermissions.entries()).map(([module, perms]) => {
                const sel = perms.filter((p) => isChecked(p.id)).length;
                return (
                  <div key={module} className="px-2 py-2">
                    <div className="flex items-center gap-2 rounded py-1 pr-1 hover:bg-muted/50">
                      <input
                        type="checkbox"
                        id={`module-${module}`}
                        className="h-4 w-4 cursor-pointer rounded border-border"
                        checked={isModuleChecked(module)}
                        ref={(el) => {
                          if (el) el.indeterminate = isModuleIndeterminate(module);
                        }}
                        onChange={() => handleToggleModule(module)}
                        disabled={!selectedRoleId}
                      />
                      <Label htmlFor={`module-${module}`} className="cursor-pointer text-sm font-semibold">
                        {module}
                      </Label>
                      <Badge variant={sel > 0 ? "default" : "outline"} className="ml-auto shrink-0 text-xs tabular-nums">
                        {sel}/{perms.length}
                      </Badge>
                    </div>
                    <div className="mt-1 space-y-0.5 pl-6">
                      {perms.map((p) => (
                        <div key={p.id} className="flex items-start gap-2 rounded py-1 pr-1 hover:bg-muted/50">
                          <input
                            type="checkbox"
                            id={`perm-${p.id}`}
                            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-border"
                            checked={isChecked(p.id)}
                            onChange={() => handleToggle(p.id)}
                            disabled={!selectedRoleId}
                          />
                          <Label htmlFor={`perm-${p.id}`} className="min-w-0 cursor-pointer text-sm font-normal">
                            <span className="font-mono text-xs font-semibold">{p.action}</span>
                            {p.description && <span className="text-muted-foreground"> — {p.description}</span>}
                          </Label>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Barra de guardado fija abajo */}
      <div
        className={
          embedded
            ? "sticky bottom-0 z-10 rounded-md border border-border bg-background/95 px-3 py-3 backdrop-blur"
            : "sticky bottom-0 z-10 -mx-3 border-t border-border bg-background/95 px-3 py-3 backdrop-blur sm:-mx-6 sm:px-6"
        }
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {pendingCount > 0
              ? `${pendingCount} cambio(s) sin guardar. Se aplican a los usuarios del rol al guardar.`
              : "Los cambios se aplican a los usuarios del rol al guardar."}
          </p>
          <div className="flex flex-wrap items-center gap-2 max-sm:[&>button]:flex-1">
            <Button type="button" variant="outline" onClick={handleResetFromServer} disabled={!selectedRoleId || pendingCount === 0 || busy}>
              <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" /> Descartar cambios
            </Button>
            <Button type="button" onClick={handleSave} disabled={!selectedRoleId || busy || pendingCount === 0}>
              <Save className="mr-2 h-4 w-4" aria-hidden="true" /> Guardar cambios
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
