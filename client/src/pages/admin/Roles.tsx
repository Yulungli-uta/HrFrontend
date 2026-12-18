import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Card, CardContent } from "@/components/ui/card";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { RecordAvatar, RecordCard } from "@/components/ui/RecordCard";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { ActionIconButton } from "@/components/ui/action-icon-button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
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

import { Shield, ShieldCheck, CalendarDays, Plus, Edit, Trash2, Search, KeyRound } from "lucide-react";
import { RolesAPI } from "@/lib/api";
import { usePaged } from "@/hooks/pagination/usePaged";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { DataPagination } from "@/components/ui/DataPagination";
import type { Role } from "@/features/auth";
import { useToast } from "@/hooks/use-toast";
import RoleForm from "@/components/forms/RoleForm";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";
import { parseApiError } from "@/lib/error-handling";
import { formatDate } from "@/lib/clock";

export default function RolesPage() {
  const [, setLocation] = useLocation();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [deleteRoleId, setDeleteRoleId] = useState<number | null>(null);

  const { setIsFormDirty, handleOpenChange, close: _closeForm, confirmOpen, confirmExit, closeConfirm } =
    useUnsavedChangesGuard((open) => {
      setIsFormOpen(open);
      if (!open) setEditingRole(null);
    });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    items: roles,
    isLoading,
    isError,
    page,
    pageSize,
    totalCount,
    totalPages,
    hasPreviousPage,
    hasNextPage,
    goToPage,
    setPageSize,
    setSearch,
    currentParams,
    infinite,
  } = usePaged<Role>({
    queryKey: "roles",
    queryFn: async (params) => {
      const res: any = await RolesAPI.listPaged(params);

      if (res?.status === "success" && res?.data?.items) {
        return res;
      }

      if (res?.status === "success" && res?.data?.success && res?.data?.data) {
        return {
          status: "success",
          data: res.data.data,
        };
      }

      if (res?.success && res?.data) {
        return {
          status: "success",
          data: res.data,
        };
      }

      return res;
    },
    initialPageSize: 20,
  });

  // La búsqueda la resuelve el servidor (nombre o descripción) y se pide con una breve espera al escribir,
  // no en cada tecla; al cambiar el texto vuelve a la página 1 (lo hace usePaged.setSearch).
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  useEffect(() => {
    setSearch(debouncedSearch);
  }, [debouncedSearch, setSearch]);

  const deleteMutation = useMutation({
    mutationFn: (id: number) => RolesAPI.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["roles"] });
      toast({
        title: "Rol eliminado",
        description: "El rol ha sido eliminado exitosamente",
      });
      setDeleteRoleId(null);
    },
    onError: (err: unknown) => {
      toast({
        title: "Error al eliminar",
        description: parseApiError(err).message,
        variant: "destructive",
      });
    },
  });

  const handleEdit = (role: Role) => {
    setEditingRole(role);
    setIsFormOpen(true);
  };

  const handleCloseForm = _closeForm;

  const handleDelete = (id: number) => {
    setDeleteRoleId(id);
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

  if (isError) {
    return (
      <div className="container mx-auto p-6">
        <Card className="border-destructive/30 bg-destructive/10">
          <CardContent className="pt-6">
            <p className="text-destructive">
              Error al cargar los roles. Intente nuevamente.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
            <Shield className="h-8 w-8" />
            Gestión de Roles
          </h1>
          <p className="text-muted-foreground mt-2">
            Administre los roles y permisos del sistema
          </p>
        </div>

        <Dialog open={isFormOpen} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <Button
              className="bg-primary hover:bg-primary/90"
              onClick={() => setEditingRole(null)}
            >
              <Plus className="mr-2 h-4 w-4" />
              Agregar Rol
            </Button>
          </DialogTrigger>

          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingRole ? "Editar rol" : "Nuevo rol"}
              </DialogTitle>
              <DialogDescription>
                Complete los campos y guarde para {editingRole ? "actualizar" : "crear"} el rol.
              </DialogDescription>
            </DialogHeader>

            <RoleForm
              role={editingRole}
              onSuccess={handleCloseForm}
              onCancel={handleCloseForm}
              onDirtyChange={setIsFormDirty}
            />
          </DialogContent>
        </Dialog>
      </div>

      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/70" />
            <Input
              placeholder="Buscar por nombre o descripción..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-10"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardContent className="pt-6 max-md:p-0">
          <ResponsiveDataView
            items={roles}
            getKey={(role) => String(role.id)}
            empty={
              <p className="py-8 text-center text-muted-foreground">
                {currentParams.search ? "No se encontraron roles" : "No hay roles registrados"}
              </p>
            }
            renderCard={(role) => (
              <RecordCard
                tone={role.isActive ? "success" : "muted"}
                dimmed={!role.isActive}
                leading={<RecordAvatar seed={String(role.name)} icon={ShieldCheck} />}
                title={role.name}
                subtitle={role.description || undefined}
                badges={
                  <>
                    <StatusBadge tone="primary">Prioridad {role.priority ?? "-"}</StatusBadge>
                    <StatusBadge tone={role.isActive ? "success" : "neutral"}>
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                      {role.isActive ? "Activo" : "Inactivo"}
                    </StatusBadge>
                  </>
                }
                meta={role.createdAt ? [{ icon: CalendarDays, label: "Creado", value: formatDate(role.createdAt as any) }] : []}
                actions={
                  <>
                    <ActionIconButton icon={Edit} label="Editar rol" tone="primary" touch onClick={() => handleEdit(role)} />
                    <ActionIconButton
                      icon={KeyRound}
                      label="Abrir rol: menús, permisos y usuarios"
                      tone="primary"
                      touch
                      onClick={() => setLocation(`/admin/roles/${role.id}`)}
                    />
                    <ActionIconButton
                      icon={Trash2}
                      label="Eliminar rol"
                      tone="destructive"
                      touch
                      className="ml-auto"
                      onClick={() => handleDelete(role.id as any)}
                    />
                  </>
                }
              />
            )}
            renderTable={() => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead>Prioridad</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Fecha de Creación</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    {currentParams.search ? "No se encontraron roles" : "No hay roles registrados"}
                  </TableCell>
                </TableRow>
              ) : (
                roles.map((role) => (
                  <TableRow key={String(role.id)}>
                    <TableCell className="font-medium">
                      <button
                        type="button"
                        className="text-left text-primary underline-offset-4 hover:underline"
                        onClick={() => setLocation(`/admin/roles/${role.id}`)}
                      >
                        {role.name}
                      </button>
                    </TableCell>
                    <TableCell>{role.description || "-"}</TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {role.priority ?? "-"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={role.isActive ? "default" : "destructive"}>
                        {role.isActive ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {role.createdAt
                        ? formatDate(role.createdAt as any)
                        : "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1 flex-wrap">
                        <ActionIconButton
                          icon={Edit}
                          label="Editar rol"
                          tone="primary"
                          onClick={() => handleEdit(role)}
                        />
                        <ActionIconButton
                          icon={KeyRound}
                          label="Abrir rol: menús, permisos y usuarios"
                          tone="primary"
                          onClick={() => setLocation(`/admin/roles/${role.id}`)}
                        />
                        <ActionIconButton
                          icon={Trash2}
                          label="Eliminar rol"
                          tone="destructive"
                          onClick={() => handleDelete(role.id as any)}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
            )}
          />
        </CardContent>
      </Card>

      <DataPagination
        infinite={infinite}
        itemLabel="roles"
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        pageSize={pageSize}
        hasPreviousPage={hasPreviousPage}
        hasNextPage={hasNextPage}
        onPageChange={goToPage}
        onPageSizeChange={setPageSize}
        disabled={isLoading}
      />

      <AlertDialog open={!!deleteRoleId} onOpenChange={() => setDeleteRoleId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Está seguro?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El rol será eliminado permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteRoleId && deleteMutation.mutate(deleteRoleId)}
              className="bg-destructive hover:bg-destructive/90"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <UnsavedChangesDialog open={confirmOpen} onClose={closeConfirm} onConfirmExit={confirmExit} />
    </div>
  );
}
