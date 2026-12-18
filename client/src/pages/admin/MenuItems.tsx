// src/pages/admin/MenuItems.tsx
import { useState, useMemo, Fragment, useRef, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ActionIconButton } from "@/components/ui/action-icon-button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { Menu, Plus, Edit, Trash2, Search, ChevronRight, ChevronsDownUp, ChevronsUpDown } from "lucide-react";

import { MenuItemsAPI } from "@/lib/api";
import type { ApiResponse } from "@/lib/api";
import type { MenuItem, MenuItemTree } from "@/features/auth";
import { useToast } from "@/hooks/use-toast";
import MenuItemForm from "@/components/forms/MenuItemForm";
import { parseApiError } from '@/lib/error-handling';
import { logger } from "@/lib/logger";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";
import { PageHeader } from "@/components/ui/page-header";
import { useIsDesktop } from "@/hooks/useIsDesktop";

/** Normaliza cualquier payload común a arreglo de MenuItem */
function coerceToMenuArray(payload: unknown): MenuItem[] {
  if (Array.isArray(payload)) return payload as MenuItem[];
  if (payload && typeof payload === "object") {
    // @ts-ignore
    if (Array.isArray(payload.items)) return payload.items as MenuItem[];
    // @ts-ignore
    if (Array.isArray(payload.results)) return payload.results as MenuItem[];
    // @ts-ignore
    if (Array.isArray(payload.data)) return payload.data as MenuItem[];
    // Diccionario { [id]: MenuItem }
    // @ts-ignore
    const values = Object.values(payload);
    if (
      values.length > 0 &&
      values.every(
        (v) =>
          v &&
          typeof v === "object" &&
          ("name" in v || "url" in v || "moduleName" in v)
      )
    ) {
      return values as MenuItem[];
    }
  }
  return [];
}

/** Construye árbol seguro desde una lista plana */
function buildMenuTreeSafe(items: MenuItem[]): MenuItemTree[] {
  const itemsMap = new Map<number, MenuItemTree>();
  const rootItems: MenuItemTree[] = [];

  // Inicializa nodos y normaliza orden/parentId
  for (const it of items) {
    const id = Number((it as any).id);
    if (!Number.isFinite(id)) continue; // ignora registros corruptos sin id

    const parentIdRaw = (it as any).parentId;
    const parentId =
      parentIdRaw === undefined || parentIdRaw === null || parentIdRaw === ""
        ? null
        : Number(parentIdRaw);

    const order =
      typeof (it as any).order === "number"
        ? (it as any).order
        : Number((it as any).sort ?? 0) || 0;

    itemsMap.set(id, {
      ...(it as any),
      id,
      parentId,
      order,
      children: [],
    });
  }

  // Vincula hijos con padres con tolerancia
  for (const it of items) {
    const id = Number((it as any).id);
    const node = itemsMap.get(id);
    if (!node) continue;

    if (node.parentId === null) {
      rootItems.push(node);
      continue;
    }

    const parent = itemsMap.get(node.parentId);
    if (parent && parent !== node) {
      parent.children!.push(node);
    } else {
      // Si no hay padre válido, trátalo como raíz para no perderlo
      rootItems.push(node);
    }
  }

  // Ordenar por 'order' recursivamente
  const sortByOrder = (arr: MenuItemTree[]) => {
    arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (const n of arr) {
      if (n.children && n.children.length > 0) sortByOrder(n.children);
    }
  };
  sortByOrder(rootItems);

  return rootItems;
}

/** Ruta de ancestros de cada nodo ("Talento Humano › Asistencia"); vacía para los de la raíz. */
function buildParentPaths(tree: MenuItemTree[]): Map<number, string> {
  const paths = new Map<number, string>();
  const walk = (nodes: MenuItemTree[], prefix: string) => {
    for (const n of nodes) {
      paths.set(Number(n.id), prefix);
      const own = prefix ? `${prefix} › ${n.name}` : n.name;
      if (n.children?.length) walk(n.children, own);
    }
  };
  walk(tree, "");
  return paths;
}

/** Ids que se muestran al buscar: los que coinciden y todos sus ancestros (para conservar el árbol). */
function collectSearchMatches(tree: MenuItemTree[], term: string) {
  const matches = new Set<number>();
  const visible = new Set<number>();
  const visit = (node: MenuItemTree): boolean => {
    const text = `${node.name ?? ""} ${node.url ?? ""} ${node.moduleName ?? ""}`.toLowerCase();
    const self = text.includes(term);
    let childHit = false;
    for (const c of node.children ?? []) childHit = visit(c) || childHit;
    if (self) matches.add(Number(node.id));
    if (self || childHit) visible.add(Number(node.id));
    return self || childHit;
  };
  tree.forEach(visit);
  return { matches, visible };
}

function collectParentIds(tree: MenuItemTree[]): number[] {
  const ids: number[] = [];
  const walk = (nodes: MenuItemTree[]) => {
    for (const n of nodes) {
      if (n.children?.length) {
        ids.push(Number(n.id));
        walk(n.children);
      }
    }
  };
  walk(tree);
  return ids;
}

/** Resalta la parte del texto que coincide con la búsqueda. */
function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const i = text.toLowerCase().indexOf(term);
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-warning/30 text-foreground">{text.slice(i, i + term.length)}</mark>
      {text.slice(i + term.length)}
    </>
  );
}

export default function MenuItemsPage() {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);
  const [deleteMenuItemId, setDeleteMenuItemId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  // Colapsado al cargar: solo se ven los menús principales.
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isDesktop = useIsDesktop();

  // Evitar doble click en eliminar
  const deletingRef = useRef(false);

  // Obtener lista y normalizar SIEMPRE a MenuItem[]
  const {
    data: menuItems = [],
    isLoading,
    error,
  } = useQuery<ApiResponse<unknown>, Error, MenuItem[]>({
    queryKey: ["menu-items"],
    queryFn: async () => MenuItemsAPI.list(1, 10000),
    select: (res) => {
      if (!res) return [];
      // @ts-ignore
      if ("status" in res && res.status !== "success") {
        // @ts-ignore
        const message = res?.error?.message || "Error al cargar items de menú";
        toast({ title: "Error", description: message, variant: "destructive" });
        return [];
      }
      // @ts-ignore
      return coerceToMenuArray(res.data);
    },
    staleTime: 30_000,
  });

  // Mutación para eliminar item (con reintento simple)
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return MenuItemsAPI.remove(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["menu-items"] });
      toast({
        title: "Item de menú eliminado",
        description: "El item de menú ha sido eliminado exitosamente",
      });
      setDeleteMenuItemId(null);
      deletingRef.current = false;
    },
    onError: async (err: unknown, _id) => {
      const apiErr = parseApiError(err);
      // Reintento simple si el backend devolvió 409 (por dependencias)
      if (apiErr.status === 409) {
        toast({
          title: "No se puede eliminar",
          description:
            "Este item tiene dependencias (hijos o vínculos). Revise y vuelva a intentar.",
          variant: "destructive",
        });
      } else {
        toast({ title: "Error al eliminar", description: apiErr.message, variant: "destructive" });
      }
      deletingRef.current = false;
    },
  });

  // Árbol seguro
  const menuTree = useMemo<MenuItemTree[]>(() => {
    try {
      return buildMenuTreeSafe(menuItems);
    } catch (e) {
      logger.error("MenuItems", "[MenuItemsPage] buildMenuTreeSafe error:", e, menuItems);
      return [];
    }
  }, [menuItems]);

  const parentPaths = useMemo(() => buildParentPaths(menuTree), [menuTree]);
  const allParentIds = useMemo(() => collectParentIds(menuTree), [menuTree]);

  // Al buscar se conserva el árbol: se muestran las coincidencias con sus ancestros, ya abiertos.
  const term = searchTerm.trim().toLowerCase();
  const search = useMemo(() => (term ? collectSearchMatches(menuTree, term) : null), [menuTree, term]);

  const toggleExpanded = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleEdit = (menuItem: MenuItem) => {
    setEditingMenuItem(menuItem);
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingMenuItem(null);
  };

  const {
    setIsFormDirty,
    handleOpenChange: guardedFormOpenChange,
    confirmOpen: unsavedConfirmOpen,
    confirmExit: confirmUnsavedExit,
    closeConfirm: closeUnsavedConfirm,
  } = useUnsavedChangesGuard((open) => (open ? setIsFormOpen(true) : handleCloseForm()));

  const handleDelete = (id: number) => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    setDeleteMenuItemId(id);
  };

  const confirmDelete = () => {
    if (deleteMenuItemId) {
      deleteMutation.mutate(deleteMenuItemId);
    }
  };

  // Render recursivo del árbol (colapsable; al buscar, solo ramas con coincidencias)
  const renderMenuItem = (item: MenuItemTree, level = 0): ReactNode => {
    const id = Number(item.id);
    if (search && !search.visible.has(id)) return null;
    const children = item.children ?? [];
    const hasChildren = children.length > 0;
    const isOpen = search ? true : expanded.has(id);
    const isMatch = search?.matches.has(id) ?? false;
    const parentPath = parentPaths.get(id) ?? "";

    return (
      <Fragment key={`menu-${id}`}>
        <TableRow className={isMatch ? "bg-warning/10" : undefined}>
          <TableCell>
            <div style={{ paddingLeft: `${level * 24}px` }} className="flex items-center gap-1">
              {hasChildren ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  onClick={() => toggleExpanded(id)}
                  disabled={!!search}
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Contraer" : "Expandir"} ${item.name}`}
                >
                  <ChevronRight className={`h-4 w-4 transition-transform ${isOpen ? "rotate-90" : ""}`} aria-hidden="true" />
                </Button>
              ) : (
                <span className="inline-block h-7 w-7 shrink-0" aria-hidden="true" />
              )}
              <span className={level === 0 ? "font-semibold" : "font-medium"}>
                <Highlight text={item.name ?? ""} term={term} />
              </span>
              {hasChildren && (
                <Badge variant="outline" className="ml-1 shrink-0 text-xs">{children.length}</Badge>
              )}
            </div>
          </TableCell>
          <TableCell className="text-xs text-muted-foreground">{parentPath || "Raíz"}</TableCell>
          <TableCell className="text-sm"><Highlight text={item.url || "-"} term={term} /></TableCell>
          <TableCell className="text-sm">{item.icon || "-"}</TableCell>
          <TableCell>
            <Badge variant="outline">{item.order ?? 0}</Badge>
          </TableCell>
          <TableCell className="text-sm"><Highlight text={item.moduleName || "-"} term={term} /></TableCell>
          <TableCell>
            <Badge variant={item.isVisible ? "default" : "secondary"}>
              {item.isVisible ? "Visible" : "Oculto"}
            </Badge>
          </TableCell>
          <TableCell className="text-right">
            <div className="flex justify-end gap-1 flex-wrap">
              <ActionIconButton
                icon={Edit}
                label="Editar item de menú"
                tone="primary"
                onClick={() => handleEdit(item)}
              />
              <ActionIconButton
                icon={Trash2}
                label="Eliminar item de menú"
                tone="destructive"
                onClick={() => handleDelete(id)}
                disabled={deleteMutation.isPending}
              />
            </div>
          </TableCell>
        </TableRow>

        {isOpen && children.map((child) => renderMenuItem(child, level + 1))}
      </Fragment>
    );
  };

  // Vista móvil: árbol compacto (nombre, estado y acciones en una línea; URL, módulo y orden debajo)
  const renderMobileItem = (item: MenuItemTree, level = 0): ReactNode => {
    const id = Number(item.id);
    if (search && !search.visible.has(id)) return null;
    const children = item.children ?? [];
    const hasChildren = children.length > 0;
    const isOpen = search ? true : expanded.has(id);
    const isMatch = search?.matches.has(id) ?? false;
    const details = [item.url, item.moduleName, `Orden ${item.order ?? 0}`].filter(Boolean).join(" · ");

    return (
      <li key={`m-${id}`}>
        <div
          className={`flex items-start gap-1 border-b border-border py-2 pr-1 ${isMatch ? "bg-warning/10" : ""}`}
          style={{ paddingLeft: `${level * 14 + 4}px` }}
        >
          {hasChildren ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => toggleExpanded(id)}
              disabled={!!search}
              aria-expanded={isOpen}
              aria-label={`${isOpen ? "Contraer" : "Expandir"} ${item.name}`}
            >
              <ChevronRight className={`h-4 w-4 transition-transform ${isOpen ? "rotate-90" : ""}`} aria-hidden="true" />
            </Button>
          ) : (
            <span className="inline-block h-8 w-8 shrink-0" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1 py-1">
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className={level === 0 ? "font-semibold" : "font-medium"}>
                <Highlight text={item.name ?? ""} term={term} />
              </span>
              {hasChildren && <Badge variant="outline" className="text-xs">{children.length}</Badge>}
              {!item.isVisible && <Badge variant="secondary" className="text-xs">Oculto</Badge>}
            </div>
            <p className="break-all text-xs text-muted-foreground">
              <Highlight text={details} term={term} />
            </p>
          </div>
          <div className="flex shrink-0 items-center">
            <ActionIconButton icon={Edit} label="Editar item de menú" tone="primary" onClick={() => handleEdit(item)} />
            <ActionIconButton
              icon={Trash2}
              label="Eliminar item de menú"
              tone="destructive"
              onClick={() => handleDelete(id)}
              disabled={deleteMutation.isPending}
            />
          </div>
        </div>
        {isOpen && hasChildren && <ul>{children.map((c) => renderMobileItem(c, level + 1))}</ul>}
      </li>
    );
  };

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="container mx-auto p-3 sm:p-6">
        <div className="flex items-center space-x-2 mb-6">
          <div className="h-8 w-8 rounded bg-muted animate-pulse" />
          <div className="h-6 w-32 bg-muted rounded animate-pulse" />
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 bg-muted rounded animate-pulse" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Error de red/fetch
  if (error) {
    return (
      <div className="container mx-auto p-3 sm:p-6">
        <Card className="border-destructive/30 bg-destructive/10">
          <CardContent className="pt-6">
            <p className="text-destructive">
              Error al cargar los items de menú. Intente nuevamente.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-4 p-3 sm:space-y-6 sm:p-6">
      <PageHeader
        icon={<Menu className="h-6 w-6 shrink-0" aria-hidden="true" />}
        title="Gestión de menú"
        description="Opciones del menú lateral y su ubicación"
        actions={
          <Button type="button" onClick={() => { setEditingMenuItem(null); setIsFormOpen(true); }}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Agregar ítem
          </Button>
        }
      />

        {/* Modal Crear/Editar — Accesible */}
        <Dialog open={isFormOpen} onOpenChange={guardedFormOpenChange}>

          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingMenuItem ? "Editar item de menú" : "Nuevo item de menú"}
              </DialogTitle>
              <DialogDescription>
                Complete los campos y guarde para {editingMenuItem ? "actualizar" : "crear"} el item.
              </DialogDescription>
            </DialogHeader>

            <MenuItemForm
              key={editingMenuItem ? String(editingMenuItem.id) : "new"}
              menuItem={editingMenuItem}
              onSuccess={() => { setIsFormDirty(false); handleCloseForm(); }}
              onCancel={() => guardedFormOpenChange(false)}
              onDirtyChange={setIsFormDirty}
            />
          </DialogContent>
        </Dialog>
        <UnsavedChangesDialog
          open={unsavedConfirmOpen}
          onClose={closeUnsavedConfirm}
          onConfirmExit={confirmUnsavedExit}
        />

      {/* Barra de búsqueda */}
      <Card>
        <CardContent className="p-3 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/70" />
            <Input
              placeholder="Buscar por nombre, URL o módulo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
              aria-label="Buscar items de menú"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => setExpanded(new Set(allParentIds))}
              disabled={!!search}
            >
              <ChevronsUpDown className="mr-2 h-4 w-4" aria-hidden="true" /> Expandir<span className="max-sm:hidden">&nbsp;todo</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setExpanded(new Set())}
              disabled={!!search}
            >
              <ChevronsDownUp className="mr-2 h-4 w-4" aria-hidden="true" /> Contraer<span className="max-sm:hidden">&nbsp;todo</span>
            </Button>
          </div>
          </div>
        </CardContent>
      </Card>

      {/* Lista: árbol compacto en móvil, tabla en escritorio */}
      {!isDesktop ? (
        <Card>
          <CardContent className="p-0">
            {menuTree.length === 0 || (search && search.visible.size === 0) ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {menuTree.length === 0 ? "No hay items de menú registrados" : "No se encontraron items de menú"}
              </p>
            ) : (
              <ul className="[&>li:last-child>div]:border-b-0">{menuTree.map((n) => renderMobileItem(n, 0))}</ul>
            )}
          </CardContent>
        </Card>
      ) : (
      <Card>
        <CardContent className="pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Ubicación</TableHead>
                <TableHead>URL</TableHead>
                <TableHead>Icono</TableHead>
                <TableHead>Orden</TableHead>
                <TableHead>Módulo</TableHead>
                <TableHead>Visibilidad</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {menuTree.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    No hay items de menú registrados
                  </TableCell>
                </TableRow>
              ) : search && search.visible.size === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    No se encontraron items de menú
                  </TableCell>
                </TableRow>
              ) : (
                menuTree.map((n) => renderMenuItem(n, 0))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      )}

      {/* Confirmación de eliminación */}
      <AlertDialog open={!!deleteMenuItemId} onOpenChange={() => {
        setDeleteMenuItemId(null);
        deletingRef.current = false; // reset de guard
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Está seguro?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El item de menú será eliminado permanentemente.
              Si tiene submenús, también serán eliminados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive hover:bg-destructive/90"
              disabled={deleteMutation.isPending}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
