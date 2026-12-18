import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { SearchableSelect, type SearchableOption } from "@/components/ui/SearchableSelect";

import { Settings, Save, ChevronRight, ChevronDown, Search, X, CheckSquare, Square, ChevronsUpDown, ChevronsDownUp, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { RolesAPI, MenuItemsAPI, RoleMenuItemsAPI } from "@/lib/api";
import type { ApiResponse, PagedResult } from "@/lib/api";
import type {
  Role,
  MenuItem,
  RoleMenuItem,
  CreateRoleMenuItemDto,
} from "@/features/auth";
import { useToast } from "@/hooks/use-toast";
import { parseApiError } from "@/lib/error-handling";

/* =========================
 * Helpers
 * ========================= */

type Node = MenuItem & { children?: Node[] };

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

function buildTree(items: MenuItem[]): Node[] {
  const map = new Map<number, Node>();
  const roots: Node[] = [];

  for (const it of items) {
    map.set(it.id, { ...it, children: [] });
  }

  for (const it of items) {
    const node = map.get(it.id)!;
    const p = it.parentId ?? null;

    if (p === null) {
      roots.push(node);
    } else {
      const parent = map.get(p);
      if (parent && parent !== node) parent.children!.push(node);
      else roots.push(node);
    }
  }

  const sortByOrder = (arr: Node[]) => {
    arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    arr.forEach((n) => {
      if (n.children?.length) sortByOrder(n.children);
    });
  };

  sortByOrder(roots);
  return roots;
}

function flattenIdsFrom(node: Node): number[] {
  const out: number[] = [node.id];
  if (node.children?.length) {
    for (const c of node.children) out.push(...flattenIdsFrom(c));
  }
  return out;
}

function collectAllIds(tree: Node[]): number[] {
  const out: number[] = [];
  for (const n of tree) out.push(...flattenIdsFrom(n));
  return out;
}

/**
 * Filtra el árbol manteniendo un nodo si su nombre coincide con el término
 * de búsqueda o si alguno de sus descendientes coincide (para conservar la ruta).
 */
function filterTree(tree: Node[], term: string): Node[] {
  const q = term.trim().toLowerCase();
  if (!q) return tree;

  const filterNode = (node: Node): Node | null => {
    const ownMatch = node.name.toLowerCase().includes(q);
    const filteredChildren = (node.children ?? [])
      .map(filterNode)
      .filter((c): c is Node => c !== null);

    if (ownMatch || filteredChildren.length) {
      return { ...node, children: filteredChildren };
    }
    return null;
  };

  return tree.map(filterNode).filter((n): n is Node => n !== null);
}

/* =========================
 * Checkbox tri-estado
 * ========================= */
function TriStateCheckbox({
  checked,
  indeterminate,
  disabled,
  id,
  onToggle,
}: {
  checked: boolean;
  indeterminate: boolean;
  disabled?: boolean;
  id: string;
  onToggle: () => void;
}) {
  const ref = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = indeterminate && !checked;
    }
  }, [indeterminate, checked]);

  return (
    <input
      ref={ref}
      type="checkbox"
      id={id}
      className="h-4 w-4 rounded border-border cursor-pointer"
      checked={checked}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      disabled={disabled}
    />
  );
}

/* =========================
 * Página
 * ========================= */
export default function RoleMenuItemsPage({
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
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [, setDirty] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");

  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: rolesResp, isLoading: loadingRoles } = useQuery<ApiResponse<PagedResult<Role>>>({
    queryKey: ["roles"],
    queryFn: () => RolesAPI.list(1, 10000),
    refetchOnWindowFocus: false,
  });

  const { data: menusResp } = useQuery<ApiResponse<PagedResult<MenuItem>>>({
    queryKey: ["menu-items"],
    queryFn: () => MenuItemsAPI.list(1, 10000),
    refetchOnWindowFocus: false,
  });

  const { data: roleMenusResp, isLoading } = useQuery<ApiResponse<RoleMenuItem[]>>({
    queryKey: ["role-menu-items", selectedRoleId],
    queryFn: () => RoleMenuItemsAPI.getByRole(Number(selectedRoleId)),
    enabled: !!selectedRoleId,
    refetchOnWindowFocus: false,
  });

  const roles: Role[] = useMemo(() => {
    return normalizePagedItems<Role>(rolesResp);
  }, [rolesResp]);

  const allMenus: MenuItem[] = useMemo(() => {
    return normalizePagedItems<MenuItem>(menusResp).filter((m) => !m.isDeleted);
  }, [menusResp]);

  const roleMenuItems: RoleMenuItem[] = useMemo(() => {
    return normalizePagedItems<RoleMenuItem>(roleMenusResp);
  }, [roleMenusResp]);

  const activeRoles = useMemo(
    () => roles.filter((r) => r.isActive && !r.isDeleted),
    [roles]
  );

  // Opciones del selector con búsqueda: filtra por nombre (y descripción) mientras se escribe.
  const roleOptions = useMemo<SearchableOption[]>(
    () =>
      activeRoles
        .map((r) => ({ value: r.id.toString(), label: r.name, detail: r.description || undefined }))
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    [activeRoles]
  );

  const tree = useMemo(() => buildTree(allMenus), [allMenus]);
  const allIds = useMemo(() => new Set(collectAllIds(tree)), [tree]);
  const filteredTree = useMemo(() => filterTree(tree, searchTerm), [tree, searchTerm]);

  const parentById = useMemo(() => {
    const map = new Map<number, number | null>();
    for (const m of allMenus) map.set(m.id, m.parentId ?? null);
    return map;
  }, [allMenus]);

  const childrenById = useMemo(() => {
    const map = new Map<number, number[]>();
    for (const m of allMenus) map.set(m.id, []);
    for (const m of allMenus) {
      if (m.parentId != null && map.has(m.parentId)) {
        map.get(m.parentId)!.push(m.id);
      }
    }
    return map;
  }, [allMenus]);

  // El árbol de items de menú inicia contraído a propósito: el usuario lo va
  // abriendo por rama según lo que necesite asignar (ver botón "Expandir todo"
  // para el caso de querer verlo completo).
  useEffect(() => {
    if (!searchTerm.trim()) return;
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const id of collectAllIds(filteredTree)) next.add(id);
      return next;
    });
  }, [searchTerm, filteredTree]);

  useEffect(() => {
    if (!selectedRoleId) {
      setSelectedIds(new Set());
      setDirty(false);
      return;
    }

    const roleId = Number(selectedRoleId);
    const current = roleMenuItems
      .filter((rm) => rm.roleId === roleId)
      .map((rm) => rm.menuItemId)
      .filter((id) => allIds.has(id));

    setSelectedIds(new Set(current));
    setDirty(false);
  }, [selectedRoleId, roleMenuItems, allIds]);

  const isChecked = (id: number) => selectedIds.has(id);

  const isIndeterminate = (id: number): boolean => {
    const kids = childrenById.get(id) ?? [];
    if (!kids.length) return false;

    let any = false;
    let all = true;

    for (const k of kids) {
      const childChecked = isChecked(k);
      const childInd = isIndeterminate(k);
      any = any || childChecked || childInd;
      all = all && childChecked && !childInd;
    }

    return any && !all && !isChecked(id);
  };

  const assignMutation = useMutation({
    mutationFn: (data: CreateRoleMenuItemDto) => RoleMenuItemsAPI.assign(data),
  });

  const removeMutation = useMutation({
    mutationFn: ({ roleId, menuItemId }: { roleId: number; menuItemId: number }) =>
      RoleMenuItemsAPI.remove(roleId, menuItemId),
  });

  const toggleExpand = (id: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const expandAll = () => setExpanded(new Set(collectAllIds(tree)));
  const collapseAll = () => setExpanded(new Set());

  const collectDescendants = (id: number): number[] => {
    const out: number[] = [];
    const stack = [id];

    while (stack.length) {
      const cur = stack.pop()!;
      const kids = childrenById.get(cur) ?? [];
      for (const k of kids) {
        out.push(k);
        stack.push(k);
      }
    }

    return out;
  };

  const collectAncestors = (id: number): number[] => {
    const out: number[] = [];
    let cur: number | null | undefined = id;

    while (true) {
      const p = parentById.get(cur!);
      if (p == null) break;
      out.push(p);
      cur = p;
    }

    return out;
  };

  const handleToggle = (id: number) => {
    if (!selectedRoleId) return;

    setDirty(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const currently = next.has(id);

      if (currently) {
        next.delete(id);
        for (const d of collectDescendants(id)) next.delete(d);
      } else {
        next.add(id);
        for (const a of collectAncestors(id)) next.add(a);
      }

      return next;
    });
  };

  const handleSelectAll = () => {
    if (!selectedRoleId) return;
    setDirty(true);
    setSelectedIds(new Set(allIds));
  };

  const handleClear = () => {
    if (!selectedRoleId) return;
    setDirty(true);
    setSelectedIds(new Set());
  };

  const handleResetFromServer = () => {
    if (!selectedRoleId) return;

    const roleId = Number(selectedRoleId);
    const current = roleMenuItems
      .filter((rm) => rm.roleId === roleId)
      .map((rm) => rm.menuItemId)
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
    const currentAssigned = roleMenuItems
      .filter((rm) => rm.roleId === roleId)
      .map((rm) => rm.menuItemId)
      .filter((id) => allIds.has(id));

    const newAssigned = Array.from(selectedIds);
    const toAdd = newAssigned.filter((id) => !currentAssigned.includes(id));
    const toRemove = currentAssigned.filter((id) => !selectedIds.has(id));

    if (!toAdd.length && !toRemove.length) {
      toast({
        title: "Sin cambios",
        description: "No hay cambios para guardar.",
      });
      setDirty(false);
      return;
    }

    const results = await Promise.allSettled([
      ...toAdd.map((menuItemId) =>
        assignMutation.mutateAsync({ roleId, menuItemId, isVisible: true })
      ),
      ...toRemove.map((menuItemId) =>
        removeMutation.mutateAsync({ roleId, menuItemId })
      ),
    ]);

    const failed = results.filter((r) => r.status === "rejected");

    if (failed.length > 0) {
      toast({
        title: "Guardado parcial",
        description: `Se produjeron ${failed.length} errores al actualizar las asignaciones.`,
        variant: "destructive",
      });
    } else {
      toast({
        title: "Cambios guardados",
        description: "Asignaciones actualizadas.",
      });
    }

    setDirty(false);
    await qc.invalidateQueries({ queryKey: ["role-menu-items"] });
  };

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === Number(selectedRoleId)),
    [roles, selectedRoleId]
  );

  const pendingChanges = useMemo(() => {
    if (!selectedRoleId) return { add: 0, remove: 0 };
    const roleId = Number(selectedRoleId);
    // Solo menús existentes: las asignaciones a menús ya eliminados no se muestran ni se tocan.
    const current = new Set(
      roleMenuItems.filter((rm) => rm.roleId === roleId).map((rm) => rm.menuItemId).filter((id) => allIds.has(id))
    );
    let add = 0;
    let remove = 0;
    selectedIds.forEach((id) => { if (!current.has(id)) add++; });
    current.forEach((id) => { if (!selectedIds.has(id)) remove++; });
    return { add, remove };
  }, [selectedRoleId, roleMenuItems, selectedIds, allIds]);
  const pendingCount = pendingChanges.add + pendingChanges.remove;
  useEffect(() => {
    onDirtyChange?.(pendingCount > 0);
  }, [pendingCount, onDirtyChange]);

  const selectedRoleAssignmentsCount = useMemo(() => {
    if (!selectedRoleId) return 0;
    return roleMenuItems.filter((rm) => rm.roleId === Number(selectedRoleId)).length;
  }, [roleMenuItems, selectedRoleId]);

  const renderNode = (node: Node, level = 0) => {
    const hasChildren = !!node.children?.length;
    const isOpen = expanded.has(node.id);
    const checked = isChecked(node.id);
    const indeterminate = isIndeterminate(node.id);

    return (
      <div key={node.id}>
        <div
          className="flex items-center gap-2 rounded py-1 pr-1 select-none hover:bg-muted/50"
          style={{ paddingLeft: `${level * 16}px` }}
          onClick={(e) => {
            e.stopPropagation();
            handleToggle(node.id);
          }}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(node.id);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="inline-flex items-center justify-center h-6 w-6 shrink-0 rounded hover:bg-muted"
              aria-label={isOpen ? "Contraer" : "Expandir"}
              title={isOpen ? "Contraer" : "Expandir"}
            >
              {isOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          ) : (
            <span className="inline-block h-6 w-6" />
          )}

          <TriStateCheckbox
            id={`menu-${node.id}`}
            checked={checked}
            indeterminate={indeterminate}
            disabled={!selectedRoleId}
            onToggle={() => handleToggle(node.id)}
          />

          <Label
            htmlFor={`menu-${node.id}`}
            className={`cursor-pointer truncate text-sm ${level === 0 ? "font-semibold" : "font-normal"}`}
            title={node.name}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleToggle(node.id);
            }}
          >
            {node.name}
          </Label>
          {hasChildren && (() => {
            const desc = collectDescendants(node.id);
            const sel = desc.filter((d) => selectedIds.has(d)).length;
            return (
              <Badge variant={sel > 0 ? "default" : "outline"} className="ml-auto shrink-0 text-xs tabular-nums">
                {sel}/{desc.length}
              </Badge>
            );
          })()}
        </div>

        {hasChildren && isOpen && <div>{node.children!.map((c) => renderNode(c, level + 1))}</div>}
      </div>
    );
  };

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

  const busy = assignMutation.isPending || removeMutation.isPending;

  return (
    <div className={embedded ? "space-y-4" : "container mx-auto space-y-4 p-3 sm:p-6"}>
      {!embedded && (
      <>
      <PageHeader
        icon={<Settings className="h-6 w-6 shrink-0" aria-hidden="true" />}
        title="Asignación de menús a roles"
        description="Marque las opciones del menú que verá cada rol y guarde los cambios."
      />

      {/* Rol: selector y resumen en una sola franja */}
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

            {selectedRoleId ? (
              <div className="min-w-0 space-y-2 md:pt-7">
                <p className="text-sm text-muted-foreground">{selectedRole?.description || "Sin descripción"}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="outline">Guardadas: {selectedRoleAssignmentsCount}</Badge>
                  <Badge variant="outline">Marcadas: {selectedIds.size}</Badge>
                  {pendingCount > 0 && (
                    <Badge className="bg-warning text-warning-foreground hover:bg-warning">
                      Sin guardar: {pendingChanges.add > 0 ? `+${pendingChanges.add}` : ""}
                      {pendingChanges.add > 0 && pendingChanges.remove > 0 ? " / " : ""}
                      {pendingChanges.remove > 0 ? `−${pendingChanges.remove}` : ""}
                    </Badge>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground md:pt-7">
                Elija un rol para ver y cambiar sus opciones de menú.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      </>
      )}

      {/* Menús: ancho completo */}
      <Card>
        <CardHeader className="space-y-3 p-3 sm:p-4">
          <CardTitle className="text-base md:text-lg">Opciones del menú</CardTitle>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70" aria-hidden="true" />
              <Input
                placeholder="Buscar opción de menú…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 pr-9"
                aria-label="Buscar opción de menú"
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
              <Button type="button" variant="outline" size="sm" onClick={expandAll} disabled={tree.length === 0}>
                <ChevronsUpDown className="mr-1.5 h-4 w-4" aria-hidden="true" /> Expandir
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={collapseAll} disabled={tree.length === 0}>
                <ChevronsDownUp className="mr-1.5 h-4 w-4" aria-hidden="true" /> Contraer
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
          {!selectedRoleId ? (
            <p className="py-8 text-center text-muted-foreground">Seleccione un rol para configurar sus menús</p>
          ) : !tree.length ? (
            <p className="py-8 text-center text-muted-foreground">No hay items de menú disponibles</p>
          ) : !filteredTree.length ? (
            <p className="py-8 text-center text-muted-foreground">No se encontraron opciones que coincidan con “{searchTerm}”</p>
          ) : (
            // Lista vertical: un grupo debajo de otro, separados por una línea.
            <div className="divide-y divide-border rounded-md border border-border">
              {filteredTree.map((n) => (
                <div key={`grp-${n.id}`} className="px-2 py-1">
                  {renderNode(n)}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Barra de guardado: fija abajo para no tener que volver arriba */}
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
