// src/pages/admin/UserRoles.tsx
import { ActionIconButton } from "@/components/ui/action-icon-button";
import { RowAction } from "@/components/ui/row-action";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useCallback, useEffect } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatCard as SharedStatCard } from "@/components/ui/stat-card";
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
import {
  UserCog,
  Plus,
  Trash2,
  Search,
  Filter,
  Loader2,
  AlertCircle,
  RefreshCw,
  Users,
  Shield,
  Calendar,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Download,
  MoreHorizontal,
  CheckCircle,
  XCircle,
  Edit3,
  History,
  ArrowLeft,
} from "lucide-react";
import { Link } from "wouter";
import { SearchableSelect, type SearchableOption } from "@/components/ui/SearchableSelect";
import { useAllAuthUsers } from "@/hooks/useAllAuthUsers";
import { clearUserRolesFocus, readUserRolesFocus, type UserRolesFocus } from "@/lib/userRolesFocus";
import { AuthUsersAPI, RolesAPI, UserRolesAPI } from "@/lib/api";
import type { ApiResponse, PagedResult } from "@/lib/api";
import type { User, Role, UserRole } from "@/features/auth";
import { useToast } from "@/hooks/use-toast";
import AssignRoleForm from "@/components/forms/AssignRoleForm";
import { AuditHistoryDialog } from "@/components/shared/AuditHistoryDialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RoleCombobox } from "@/components/ui/RoleCombobox";
import { formatDate, todayEcuador } from "@/lib/clock";

/* =========================
   Helpers
========================= */

interface FilterState {
  status: "all" | "active" | "inactive";
  userType: string;
  hasRoles: "all" | "with-roles" | "without-roles";
  searchTerm: string;
  /** Id del rol para ver solo quién lo tiene ("" = todos). */
  roleId: string;
}

function normalizePagedItems<T>(resp: any): T[] {
  if (!resp) return [];

  if (resp?.status === "success" && Array.isArray(resp?.data?.items)) {
    return resp.data.items as T[];
  }

  if (resp?.success === true && Array.isArray(resp?.data?.items)) {
    return resp.data.items as T[];
  }

  if (
    resp?.status === "success" &&
    resp?.data?.success === true &&
    Array.isArray(resp?.data?.data?.items)
  ) {
    return resp.data.data.items as T[];
  }

  if (Array.isArray(resp?.data)) {
    return resp.data as T[];
  }

  return [];
}

/* =========================
   Página principal
========================= */

export default function UserRolesPage() {
  // Usuario enviado desde la página de un rol o desde Gestión de usuarios (se lee una sola vez).
  const [focus] = useState<UserRolesFocus | null>(() => readUserRolesFocus());
  useEffect(() => clearUserRolesFocus(), []);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const [deleteAssignment, setDeleteAssignment] = useState<{
    userId: string;
    roleId: number;
  } | null>(null);

  const [editAssignment, setEditAssignment] = useState<{
    userId: string;
    userEmail: string;
    roleId: number;
    expiresAt?: string;
    reason?: string;
  } | null>(null);

  const [historyUser, setHistoryUser] = useState<{ id: string; email: string } | null>(null);

  const [expandedUsers, setExpandedUsers] = useState<Set<string>>(() => new Set(focus ? [focus.userId] : []));
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [showFilters, setShowFilters] = useState(false);
  const [activeTab, setActiveTab] = useState("all");
  const [filters, setFilters] = useState<FilterState>({
    status: "all",
    userType: "all",
    hasRoles: "all",
    searchTerm: focus?.email ?? "",
    roleId: "",
  });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Búsqueda con debounce: evita una request por cada tecla presionada.
  const [debouncedSearch, setDebouncedSearch] = useState(focus?.email ?? "");
  useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedSearch(filters.searchTerm.trim());
    }, 350);
    return () => clearTimeout(handle);
  }, [filters.searchTerm]);

  const {
    data: usersResponse,
    isLoading: isLoadingUsers,
    error: usersError,
    refetch: refetchUsers,
  } = useQuery<ApiResponse<PagedResult<User>>>({
    // 2026-08-15: antes usaba AuthUsersAPI.list(1, 10000) contra /api/users, que
    // RepositoryUta recorta en silencio a 200 filas SIN ningún ORDER BY (Id es un
    // GUID no secuencial) — un usuario recién creado podía simplemente no venir en
    // ese subconjunto arbitrario, y el buscador de abajo solo filtraba en el
    // navegador sobre lo ya cargado, así que escribir su email no encontraba nada.
    // AuthUsersAPI.listPaged ya pega contra /api/users/paged, que sí busca por
    // email/nombre en el servidor y ordena por último login (así un usuario que
    // acaba de iniciar sesión por primera vez aparece primero).
    queryKey: ["auth-users", debouncedSearch],
    queryFn: () =>
      AuthUsersAPI.listPaged({
        page: 1,
        pageSize: 200,
        search: debouncedSearch || undefined,
        sortBy: "lastlogin",
        sortDirection: "desc",
      }),
    refetchOnWindowFocus: true,
    // Mantiene la lista anterior mientras llega la búsqueda nueva: sin esto, cada cambio de
    // queryKey ponía isLoading en true, la página se reemplazaba por el skeleton y el input
    // de búsqueda se desmontaba (se perdía el foco al pausar de escribir).
    placeholderData: (prev) => prev,
  });

  const {
    data: rolesResponse,
    isLoading: isLoadingRoles,
    error: rolesError,
  } = useQuery<ApiResponse<PagedResult<Role>>>({
    queryKey: ["roles"],
    queryFn: () => RolesAPI.list(1, 10000),
  });

  const {
    data: userRolesResponse,
    isLoading: isLoadingUserRoles,
    error: userRolesError,
    refetch: refetchUserRoles,
  } = useQuery<ApiResponse<PagedResult<UserRole>>>({
    queryKey: ["user-roles"],
    queryFn: () => UserRolesAPI.listAll(),
  });

  const deleteMutation = useMutation({
    mutationFn: async ({ userId, roleId }: { userId: string; roleId: number }) => {
      const res = await UserRolesAPI.remove(userId, roleId);
      if (res.status !== "success") {
        throw new Error(res.error?.message || "No se pudo remover la asignación.");
      }
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-roles"] });
      toast({
        title: "Asignación removida",
        description: "El rol ha sido removido del usuario exitosamente",
      });
      setDeleteAssignment(null);
    },
    onError: (error: unknown) => {
      toast({
        title: "Error al remover asignación",
        description: error instanceof Error ? error.message : "No se pudo remover la asignación.",
        variant: "destructive",
      });
    },
  });

  type UpdatePayload = {
    userId: string;
    oldRoleId: number;
    newRoleId: number;
    expiresAt?: string;
    reason?: string;
  };

  const updateMutation = useMutation({
    mutationFn: async (payload: UpdatePayload) => {
      const { userId, oldRoleId, newRoleId, expiresAt, reason } = payload;

      if (newRoleId === oldRoleId) {
        const res = await UserRolesAPI.update(userId, oldRoleId, { expiresAt, reason } as any);
        if (res.status !== "success") {
          throw new Error(res.error?.message || "No se pudo actualizar la asignación.");
        }
        return "updated";
      }

      const removeRes = await UserRolesAPI.remove(userId, oldRoleId);
      if (removeRes.status !== "success") {
        throw new Error(removeRes.error?.message || "No se pudo remover el rol anterior.");
      }
      const assignRes = await UserRolesAPI.assign({ userId, roleId: newRoleId, expiresAt, reason });
      if (assignRes.status !== "success") {
        throw new Error(assignRes.error?.message || "No se pudo asignar el nuevo rol.");
      }
      return "replaced";
    },
    onSuccess: (mode) => {
      queryClient.invalidateQueries({ queryKey: ["user-roles"] });
      toast({
        title: "Asignación actualizada",
        description:
          mode === "updated"
            ? "Se actualizó la asignación."
            : "Se reemplazó la asignación (remove + assign).",
      });
      setEditAssignment(null);
    },
    onError: (err: unknown) => {
      toast({
        title: "Error al actualizar",
        description: err instanceof Error ? err.message : "No se pudo actualizar la asignación.",
        variant: "destructive",
      });
    },
  });

  const users: User[] = useMemo(
    () => normalizePagedItems<User>(usersResponse),
    [usersResponse]
  );

  const roles: Role[] = useMemo(
    () => normalizePagedItems<Role>(rolesResponse),
    [rolesResponse]
  );

  const userRoles: UserRole[] = useMemo(
    () => normalizePagedItems<UserRole>(userRolesResponse),
    [userRolesResponse]
  );

  // Filtro por rol: la lista normal trae solo los 200 usuarios más recientes, así que con un rol
  // elegido se cargan todos y se dejan los que lo tienen (la búsqueda de texto se aplica aquí).
  const roleFilterActive = filters.roleId !== "";
  const allUsers = useAllAuthUsers(roleFilterActive);
  const baseUsers: User[] = useMemo(() => {
    if (!roleFilterActive) return users;
    const roleId = Number(filters.roleId);
    const holders = new Set(
      userRoles.filter((ur) => ur.roleId === roleId && !ur.isDeleted).map((ur) => String(ur.userId).toLowerCase())
    );
    const term = debouncedSearch.toLowerCase();
    return (allUsers.data ?? []).filter(
      (u) =>
        holders.has(String(u.id).toLowerCase()) &&
        (!term || `${u.email} ${u.displayName ?? ""}`.toLowerCase().includes(term))
    );
  }, [roleFilterActive, filters.roleId, users, userRoles, allUsers.data, debouncedSearch]);

  const usersMap = useMemo(
    () => new Map([...users, ...(allUsers.data ?? [])].map((u) => [u.id, u])),
    [users, allUsers.data]
  );
  const rolesMap = useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles]);
  const roleFilterOptions = useMemo<SearchableOption[]>(
    () =>
      roles
        .filter((r) => !r.isDeleted)
        .map((r) => ({ value: String(r.id), label: r.name, detail: r.description || undefined }))
        .sort((a, b) => a.label.localeCompare(b.label, "es")),
    [roles]
  );

  const userRolesGrouped = useMemo(() => {
    const grouped = new Map<string, UserRole[]>();
    userRoles.forEach((ur) => {
      if (!grouped.has(ur.userId)) grouped.set(ur.userId, []);
      grouped.get(ur.userId)!.push(ur);
    });
    return grouped;
  }, [userRoles]);

  const stats = useMemo(() => {
    const totalUsers = users.length;
    const activeUsers = users.filter((u) => u.isActive).length;
    const usersWithRoles = users.filter((u) => {
      const assignments = userRolesGrouped.get(u.id) || [];
      return assignments.some((ur) => !ur.isDeleted);
    }).length;
    const totalAssignments = userRoles.filter((ur) => !ur.isDeleted).length;

    return { totalUsers, activeUsers, usersWithRoles, totalAssignments };
  }, [users, userRolesGrouped, userRoles]);

  // La búsqueda por texto ya la resuelve el servidor (ver query de arriba) —
  // acá solo quedan los filtros que /api/users/paged no soporta (rol asignado
  // o no) y los que sí soporta pero mantenemos client-side para que respondan
  // sin esperar el debounce (estado, tipo de usuario).
  const filteredUsers = useMemo(() => {
    return baseUsers.filter((user) => {
      const matchesStatus =
        filters.status === "all" ||
        (filters.status === "active" && user.isActive) ||
        (filters.status === "inactive" && !user.isActive);

      const matchesUserType =
        filters.userType === "all" || user.userType === filters.userType;

      const userAssignments = userRolesGrouped.get(user.id) || [];
      const hasRoles = userAssignments.some((ur) => !ur.isDeleted);

      const matchesRoleFilter =
        filters.hasRoles === "all" ||
        (filters.hasRoles === "with-roles" && hasRoles) ||
        (filters.hasRoles === "without-roles" && !hasRoles);

      return matchesStatus && matchesUserType && matchesRoleFilter;
    });
  }, [baseUsers, filters, userRolesGrouped]);

  const handleAssignRole = useCallback((userId: string) => {
    setSelectedUserId(userId);
    setIsFormOpen(true);
  }, []);

  const handleViewHistory = useCallback(
    (userId: string) => {
      const email = usersMap.get(userId)?.email || userId;
      setHistoryUser({ id: userId, email });
    },
    [usersMap]
  );

  const handleCloseForm = useCallback(() => {
    setIsFormOpen(false);
    setSelectedUserId(null);
  }, []);

  const handleDeleteAssignment = useCallback(
    (userId: string, roleId: number) => {
      setDeleteAssignment({ userId, roleId });
    },
    []
  );

  const handleEditAssignment = useCallback(
    (data: {
      userId: string;
      roleId: number;
      expiresAt?: string;
      reason?: string;
    }) => {
      const email = usersMap.get(data.userId)?.email || "";
      setEditAssignment({
        userId: data.userId,
        userEmail: email,
        roleId: data.roleId,
        expiresAt: data.expiresAt,
        reason: data.reason,
      });
    },
    [usersMap]
  );

  const handleRefresh = useCallback(() => {
    refetchUsers();
    refetchUserRoles();
    toast({
      title: "Actualizando datos",
      description: "Los datos se están actualizando...",
    });
  }, [refetchUsers, refetchUserRoles, toast]);

  const toggleUserExpansion = useCallback((userId: string) => {
    setExpandedUsers((prev) => {
      const next = new Set(prev);
      next.has(userId) ? next.delete(userId) : next.add(userId);
      return next;
    });
  }, []);

  useEffect(() => {
    if (filters.status === "active") setActiveTab("active");
    else if (filters.status === "inactive") setActiveTab("inactive");
    else if (filters.hasRoles === "without-roles") setActiveTab("no-roles");
    else setActiveTab("all");
  }, [filters]);

  const isLoading = isLoadingUsers || isLoadingRoles || isLoadingUserRoles;
  const hasError = usersError || rolesError || userRolesError;

  if (isLoading) return <LoadingSkeleton />;

  if (hasError) {
    return (
      <div className="container mx-auto p-6">
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Error al cargar los datos. Por favor, intente nuevamente.
          </AlertDescription>
        </Alert>
        <Button onClick={handleRefresh} className="flex items-center gap-2">
          <RefreshCw className="h-4 w-4" />
          Reintentar
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 lg:p-6 space-y-6">
      {focus && (
        <div className="alert-info flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            Mostrando los roles de <strong className="break-all">{focus.email}</strong>
            {focus.returnLabel ? ` (desde ${focus.returnLabel})` : ""}.
          </p>
          {focus.returnTo && (
            <Button asChild variant="outline" size="sm">
              <Link href={focus.returnTo}>
                <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden="true" /> Volver
              </Link>
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
            <span>Administración</span>
            <ChevronDown className="h-4 w-4 rotate-[-90deg]" />
            <span className="text-foreground font-medium">Gestión de Roles</span>
          </div>
          <h1 className="text-2xl lg:text-3xl font-bold text-foreground flex items-center gap-3">
            <div className="p-2 bg-primary/15 rounded-lg">
              <UserCog className="h-6 w-6 lg:h-8 lg:w-8 text-primary" />
            </div>
            Asignación de Roles
          </h1>
          <p className="text-muted-foreground mt-2 text-sm lg:text-base">
            Gestione y asigne roles a los usuarios del sistema de manera intuitiva
          </p>
        </div>

        <div className="flex items-center gap-2">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <RowAction action="refresh" onClick={handleRefresh} />
              </TooltipTrigger>
              <TooltipContent>
                <p>Sincronizar datos más recientes</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="flex items-center gap-2">
                <Download className="h-4 w-4" />
                <span className="hidden lg:inline">Exportar</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Exportar Datos</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem>Lista de Usuarios</DropdownMenuItem>
              <DropdownMenuItem>Asignaciones de Roles</DropdownMenuItem>
              <DropdownMenuItem>Reporte Completo</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Usuarios"
          value={stats.totalUsers}
          icon={<Users className="h-5 w-5" />}
          color="blue"
          onClick={() => setFilters((p) => ({ ...p, status: "all" }))}
        />
        <StatCard
          title="Usuarios Activos"
          value={stats.activeUsers}
          icon={<CheckCircle className="h-5 w-5" />}
          color="green"
          onClick={() => setFilters((p) => ({ ...p, status: "active" }))}
        />
        <StatCard
          title="Con Roles"
          value={stats.usersWithRoles}
          icon={<Shield className="h-5 w-5" />}
          color="purple"
          onClick={() => setFilters((p) => ({ ...p, hasRoles: "with-roles" }))}
        />
        <StatCard
          title="Asignaciones"
          value={stats.totalAssignments}
          icon={<Calendar className="h-5 w-5" />}
          color="orange"
        />
      </div>

      <Card className="border-l-4 border-l-primary">
        <CardContent className="p-6">
          <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
            <div className="relative flex-1 w-full lg:max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/70" />
              <Input
                placeholder="Buscar por email o nombre..."
                value={filters.searchTerm}
                onChange={(e) =>
                  setFilters((p) => ({ ...p, searchTerm: e.target.value }))
                }
                className="pl-10 pr-4"
              />
            </div>

            <div className="w-full min-w-0 lg:max-w-xs">
              <SearchableSelect
                value={filters.roleId || null}
                onChange={(v) => setFilters((p) => ({ ...p, roleId: v ?? "" }))}
                options={roleFilterOptions}
                placeholder="Todos los roles"
                searchPlaceholder="Escriba el nombre del rol…"
                emptyText="Ningún rol coincide"
                clearLabel="Todos los roles"
                isLoading={isLoadingRoles}
                ariaLabel="Filtrar por rol"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
              <div className="flex items-center gap-2">
                <Label htmlFor="view-mode" className="text-sm text-muted-foreground">
                  Vista:
                </Label>
                <div className="flex bg-muted rounded-lg p-1">
                  <Button
                    size="sm"
                    variant={viewMode === "cards" ? "default" : "ghost"}
                    onClick={() => setViewMode("cards")}
                    className="h-8 px-3"
                  >
                    Tarjetas
                  </Button>
                  <Button
                    size="sm"
                    variant={viewMode === "table" ? "default" : "ghost"}
                    onClick={() => setViewMode("table")}
                    className="h-8 px-3"
                  >
                    Tabla
                  </Button>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowFilters((v) => !v)}
                className="flex items-center gap-2"
              >
                <Filter className="h-4 w-4" />
                Filtros
                {showFilters ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          {roleFilterActive && (
            <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
              {allUsers.isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando usuarios con el rol…
                </>
              ) : allUsers.isError ? (
                <span className="text-destructive">No se pudo cargar la lista completa de usuarios.</span>
              ) : (
                <>
                  {filteredUsers.length} usuario(s) con el rol{" "}
                  <strong className="text-foreground">{rolesMap.get(Number(filters.roleId))?.name}</strong>
                </>
              )}
            </p>
          )}

          {showFilters && (
            <div className="mt-6 p-4 bg-background rounded-lg border animate-in fade-in">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label className="text-sm font-medium mb-2 block">Estado</Label>
                  <select
                    value={filters.status}
                    onChange={(e) =>
                      setFilters((p) => ({ ...p, status: e.target.value as any }))
                    }
                    className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="all">Todos los estados</option>
                    <option value="active">Activos</option>
                    <option value="inactive">Inactivos</option>
                  </select>
                </div>

                <div>
                  <Label className="text-sm font-medium mb-2 block">
                    Tipo de Usuario
                  </Label>
                  <select
                    value={filters.userType}
                    onChange={(e) =>
                      setFilters((p) => ({ ...p, userType: e.target.value }))
                    }
                    className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="all">Todos los tipos</option>
                    <option value="Local">Local</option>
                    <option value="External">Externo</option>
                    <option value="Admin">Administrador</option>
                  </select>
                </div>

                <div>
                  <Label className="text-sm font-medium mb-2 block">
                    Asignación de Roles
                  </Label>
                  <select
                    value={filters.hasRoles}
                    onChange={(e) =>
                      setFilters((p) => ({ ...p, hasRoles: e.target.value as any }))
                    }
                    className="w-full border border-input rounded-md px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="all">Todos los usuarios</option>
                    <option value="with-roles">Con roles asignados</option>
                    <option value="without-roles">Sin roles asignados</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setFilters({
                      status: "all",
                      userType: "all",
                      hasRoles: "all",
                      searchTerm: "",
                      roleId: "",
                    })
                  }
                >
                  Limpiar Filtros
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="max-sm:flex max-sm:justify-start grid grid-cols-4 w-full max-w-md">
          <TabsTrigger
            value="all"
            onClick={() =>
              setFilters((p) => ({ ...p, status: "all", hasRoles: "all" }))
            }
          >
            Todos
          </TabsTrigger>
          <TabsTrigger
            value="active"
            onClick={() => setFilters((p) => ({ ...p, status: "active" }))}
          >
            Activos
          </TabsTrigger>
          <TabsTrigger
            value="no-roles"
            onClick={() =>
              setFilters((p) => ({ ...p, hasRoles: "without-roles" }))
            }
          >
            Sin Roles
          </TabsTrigger>
          <TabsTrigger
            value="inactive"
            onClick={() => setFilters((p) => ({ ...p, status: "inactive" }))}
          >
            Inactivos
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {viewMode === "cards" ? (
        <CardView
          users={filteredUsers}
          userRolesGrouped={userRolesGrouped}
          rolesMap={rolesMap}
          expandedUsers={expandedUsers}
          onToggleExpand={toggleUserExpansion}
          onAssignRole={handleAssignRole}
          onDeleteAssignment={handleDeleteAssignment}
          onEditAssignment={handleEditAssignment}
          onViewHistory={handleViewHistory}
        />
      ) : (
        <TableView
          users={filteredUsers}
          userRolesGrouped={userRolesGrouped}
          rolesMap={rolesMap}
          onAssignRole={handleAssignRole}
          onDeleteAssignment={handleDeleteAssignment}
          onEditAssignment={handleEditAssignment}
          onViewHistory={handleViewHistory}
        />
      )}

      {filteredUsers.length === 0 && (
        <Card className="text-center py-12">
          <CardContent>
            <div className="mx-auto w-24 h-24 bg-muted rounded-full flex items-center justify-center mb-4">
              <Users className="h-10 w-10 text-muted-foreground/70" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-2">
              {filters.searchTerm || showFilters
                ? "No se encontraron usuarios"
                : "No hay usuarios registrados"}
            </h3>
            <p className="text-muted-foreground mb-4">
              {filters.searchTerm || showFilters
                ? "Intente ajustar los filtros de búsqueda"
                : "Comience agregando usuarios al sistema"}
            </p>
            {(filters.searchTerm || showFilters) && (
              <Button
                variant="outline"
                onClick={() =>
                  setFilters({
                    status: "all",
                    userType: "all",
                    hasRoles: "all",
                    searchTerm: "",
                    roleId: "",
                  })
                }
              >
                Limpiar filtros
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <AlertDialog
        open={!!deleteAssignment}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteAssignment(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Remover rol del usuario?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción removerá el rol del usuario. El usuario perderá los
              permisos asociados a este rol. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="px-1">
            {deleteAssignment && (
              <p className="text-sm text-muted-foreground">
                Usuario:{" "}
                <span className="font-medium">
                  {usersMap.get(deleteAssignment.userId)?.email}
                </span>
              </p>
            )}
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteAssignment) {
                  deleteMutation.mutate({
                    userId: deleteAssignment.userId,
                    roleId: deleteAssignment.roleId,
                  });
                }
              }}
              className="bg-destructive hover:bg-destructive/90 flex items-center gap-2"
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {deleteMutation.isPending ? "Removiendo..." : "Remover Rol"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isFormOpen} onOpenChange={(open) => !open && handleCloseForm()}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Asignar rol</DialogTitle>
            <DialogDescription>
              Selecciona un rol y opcionalmente una fecha de expiración para el usuario.
            </DialogDescription>
          </DialogHeader>

          {selectedUserId && (
            <>
              <div className="bg-background border border-border rounded-lg p-3 mb-3">
                <p className="text-sm text-muted-foreground">
                  Usuario:{" "}
                  <span className="font-medium">
                    {usersMap.get(selectedUserId)?.email}
                  </span>
                </p>
              </div>

              <AssignRoleForm
                userId={selectedUserId}
                userEmail={usersMap.get(selectedUserId)?.email || ""}
                assignedRoleIds={(userRolesGrouped.get(selectedUserId) || [])
                  .filter((ur) => !ur.isDeleted)
                  .map((ur) => ur.roleId)}
                onSuccess={handleCloseForm}
                onCancel={handleCloseForm}
              />
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!editAssignment}
        onOpenChange={(open) => !open && setEditAssignment(null)}
      >
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar asignación de rol</DialogTitle>
            <DialogDescription>
              Cambia el rol del usuario, la fecha de expiración o la razón.
            </DialogDescription>
          </DialogHeader>

          {editAssignment && (
            <>
              <div className="bg-background border border-border rounded-lg p-3 mb-3">
                <p className="text-sm text-muted-foreground">
                  Usuario:{" "}
                  <span className="font-medium">{editAssignment.userEmail}</span>
                </p>
              </div>

              <EditUserRoleForm
                userId={editAssignment.userId}
                oldRoleId={editAssignment.roleId}
                defaultExpiresAt={editAssignment.expiresAt}
                defaultReason={editAssignment.reason}
                onCancel={() => setEditAssignment(null)}
                onSubmit={(data) =>
                  updateMutation.mutate({
                    userId: editAssignment.userId,
                    oldRoleId: editAssignment.roleId,
                    newRoleId: data.newRoleId,
                    expiresAt: data.expiresAt,
                    reason: data.reason,
                  })
                }
              />
            </>
          )}
        </DialogContent>
      </Dialog>

      {historyUser && (
        <AuditHistoryDialog
          open={!!historyUser}
          onOpenChange={(open) => !open && setHistoryUser(null)}
          title={`Historial de roles — ${historyUser.email}`}
          module="UserRoles"
          userId={historyUser.id}
        />
      )}
    </div>
  );
}

/* =========================
   Subcomponentes
========================= */

function StatCard({ title, value, icon, color, onClick }: any) {
  const tone = ({ blue: "primary", green: "success", purple: "cat-3", orange: "warning" } as const)[color as "blue" | "green" | "purple" | "orange"] ?? "primary";
  return <SharedStatCard tone={tone} label={title} value={value} iconNode={icon} onClick={onClick} />;
}

function CardView({
  users,
  userRolesGrouped,
  rolesMap,
  expandedUsers,
  onToggleExpand,
  onAssignRole,
  onDeleteAssignment,
  onEditAssignment,
  onViewHistory,
}: any) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
      {users.map((user: User) => {
        const userAssignments: UserRole[] = userRolesGrouped.get(user.id) || [];
        const activeRoles = userAssignments.filter((ur) => !ur.isDeleted);
        const isExpanded = expandedUsers.has(user.id);

        return (
          <Card
            key={user.id}
            className="relative transition-all hover:shadow-lg border-2 border-border"
          >
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <CardTitle className="text-lg truncate flex items-center gap-2">
                    {user.email}
                    {user.isActive ? (
                      <CheckCircle className="h-4 w-4 text-success" />
                    ) : (
                      <XCircle className="h-4 w-4 text-destructive" />
                    )}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground truncate">
                    {user.displayName || "Sin nombre"}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-2">
                    <Badge variant={user.isActive ? "default" : "destructive"}>
                      {user.isActive ? "Activo" : "Inactivo"}
                    </Badge>
                    <Badge variant="outline">{user.userType}</Badge>
                    <Badge variant="secondary">
                      {activeRoles.length} rol{activeRoles.length !== 1 ? "es" : ""}
                    </Badge>
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-0">
              {activeRoles.length > 0 && (
                <div className="mb-3">
                  <div className="flex flex-wrap gap-1">
                    {activeRoles.slice(0, 3).map((ur) => {
                      const role = rolesMap.get(ur.roleId);
                      return (
                        <Badge
                          key={`${ur.userId}-${ur.roleId}`}
                          variant="outline"
                          className="text-xs"
                        >
                          {role?.name || `Rol ${ur.roleId}`}
                        </Badge>
                      );
                    })}
                    {activeRoles.length > 3 && (
                      <Badge variant="secondary" className="text-xs">
                        +{activeRoles.length - 3} más
                      </Badge>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between mt-4">
                <ActionIconButton
                  icon={isExpanded ? EyeOff : Eye}
                  label={isExpanded ? "Ocultar detalles" : "Ver detalles"}
                  tone="muted"
                  onClick={() => onToggleExpand(user.id)}
                />

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onViewHistory(user.id)}
                  className="flex items-center gap-1" aria-label="Ver historial">
                  <History className="h-4 w-4" />
                </Button>

                <Button
                  size="sm"
                  onClick={() => onAssignRole(user.id)}
                  className="bg-primary hover:bg-primary/90 flex items-center gap-1"
                >
                  <Plus className="h-4 w-4" />
                  Asignar Rol
                </Button>
              </div>

              {isExpanded && activeRoles.length > 0 && (
                <div className="mt-4 pt-4 border-t animate-in fade-in">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Rol</TableHead>
                        <TableHead>Asignado</TableHead>
                        <TableHead className="text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {activeRoles.map((ur) => {
                        const role = rolesMap.get(ur.roleId);
                        return (
                          <TableRow key={`${ur.userId}-${ur.roleId}-${ur.assignedAt}`}>
                            <TableCell className="font-medium">
                              {role?.name || `Rol #${ur.roleId}`}
                            </TableCell>
                            <TableCell className="text-sm">
                              {ur.assignedAt
                                ? formatDate(ur.assignedAt)
                                : "-"}
                            </TableCell>
                            <TableCell className="text-right whitespace-nowrap space-x-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  onEditAssignment({
                                    userId: ur.userId,
                                    roleId: ur.roleId,
                                    expiresAt: ur.expiresAt,
                                    reason: ur.reason,
                                  })
                                }
                                className="h-8" aria-label="Editar">
                                <Edit3 className="h-4 w-4" />
                              </Button>

                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  onDeleteAssignment(ur.userId, ur.roleId)
                                }
                                className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 w-8 p-0" aria-label="Eliminar">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function TableView({
  users,
  userRolesGrouped,
  rolesMap,
  onAssignRole,
  onDeleteAssignment,
  onEditAssignment,
  onViewHistory,
}: any) {
  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Usuario</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Roles</TableHead>
              <TableHead>Último Login</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user: User) => {
              const userAssignments: UserRole[] = userRolesGrouped.get(user.id) || [];
              const activeRoles = userAssignments.filter((ur) => !ur.isDeleted);

              return (
                <TableRow key={user.id}>
                  <TableCell>
                    <div>
                      <div className="font-medium">{user.email}</div>
                      <div className="text-sm text-muted-foreground">
                        {user.displayName || "Sin nombre"}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={user.isActive ? "default" : "destructive"}>
                      {user.isActive ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1 max-w-[260px]">
                      {activeRoles.slice(0, 2).map((ur) => {
                        const role = rolesMap.get(ur.roleId);
                        return (
                          <Badge
                            key={`${ur.userId}-${ur.roleId}`}
                            variant="outline"
                            className="text-xs"
                          >
                            {role?.name || `Rol ${ur.roleId}`}
                          </Badge>
                        );
                      })}
                      {activeRoles.length > 2 && (
                        <Badge variant="secondary" className="text-xs">
                          +{activeRoles.length - 2}
                        </Badge>
                      )}
                      {activeRoles.length === 0 && (
                        <span className="text-sm text-muted-foreground/70">
                          Sin roles
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {user.lastLogin ? (
                      formatDate(user.lastLogin)
                    ) : (
                      <span className="text-muted-foreground/70">Nunca</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2 flex-wrap">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onViewHistory(user.id)} aria-label="Ver historial">
                        <History className="h-4 w-4" />
                      </Button>

                      <Button
                        size="sm"
                        onClick={() => onAssignRole(user.id)}
                        className="bg-primary hover:bg-primary/90" aria-label="Agregar">
                        <Plus className="h-4 w-4" />
                      </Button>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="outline" size="sm" aria-label="Más acciones">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel className="text-xs">
                            Asignaciones
                          </DropdownMenuLabel>

                          {activeRoles.length === 0 && (
                            <DropdownMenuItem
                              disabled
                              className="text-muted-foreground/70"
                            >
                              No hay roles
                            </DropdownMenuItem>
                          )}

                          {activeRoles.map((ur) => (
                            <div
                              key={`${ur.userId}-${ur.roleId}`}
                              className="flex items-center justify-between px-2 py-1"
                            >
                              <span className="text-sm">
                                {rolesMap.get(ur.roleId)?.name || `Rol ${ur.roleId}`}
                              </span>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    onEditAssignment({
                                      userId: ur.userId,
                                      roleId: ur.roleId,
                                      expiresAt: ur.expiresAt,
                                      reason: ur.reason,
                                    })
                                  }
                                  className="h-7 px-2" aria-label="Editar">
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    onDeleteAssignment(ur.userId, ur.roleId)
                                  }
                                  className="h-7 px-2 text-destructive hover:text-destructive hover:bg-destructive/10" aria-label="Eliminar">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function EditUserRoleForm({
  userId,
  oldRoleId,
  defaultExpiresAt,
  defaultReason,
  onCancel,
  onSubmit,
}: {
  userId: string;
  oldRoleId: number;
  defaultExpiresAt?: string;
  defaultReason?: string;
  onCancel: () => void;
  onSubmit: (data: { newRoleId: number; expiresAt?: string; reason?: string }) => void;
}) {
  const [newRoleId, setNewRoleId] = useState<string>(String(oldRoleId));
  const [expiresAt, setExpiresAt] = useState<string>(defaultExpiresAt ?? "");
  const [reason, setReason] = useState<string>(defaultReason ?? "");

  const isDirty =
    Number(newRoleId) !== oldRoleId ||
    (expiresAt ?? "") !== (defaultExpiresAt ?? "") ||
    (reason ?? "") !== (defaultReason ?? "");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          newRoleId: parseInt(newRoleId, 10),
          expiresAt: expiresAt || undefined,
          reason: reason || undefined,
        });
      }}
      className="space-y-6"
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Rol</Label>
          <RoleCombobox
            value={newRoleId}
            onChange={(v) => { if (v) setNewRoleId(v); }}
          />
        </div>

        <div className="space-y-2">
          <Label>Fecha de Expiración (Opcional)</Label>
          <Input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            min={todayEcuador()}
          />
          <p className="text-sm text-muted-foreground">
            Si no se especifica, el rol no expirará.
          </p>
        </div>

        <div className="space-y-2">
          <Label>Razón de Asignación (Opcional)</Label>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motivo del cambio"
            rows={3}
          />
        </div>
      </div>

      <div className="flex justify-end gap-3 flex-wrap">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={!isDirty}
          className="bg-primary hover:bg-primary/90"
        >
          Guardar cambios
        </Button>
      </div>
    </form>
  );
}

function LoadingSkeleton() {
  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="h-10 w-24" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>

      <Skeleton className="h-32 rounded-lg" />

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-48 rounded-lg" />
        ))}
      </div>
    </div>
  );
}