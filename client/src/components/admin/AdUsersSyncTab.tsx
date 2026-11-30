// src/components/admin/AdUsersSyncTab.tsx
// Copia en BD de los usuarios del Active Directory: lista paginada con su último estado y botón para sincronizarla.
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw, Search, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/DataPagination";
import { Input } from "@/components/ui/input";
import { RecordAvatar, RecordCard } from "@/components/ui/RecordCard";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePaged } from "@/hooks/pagination/usePaged";
import { useToast } from "@/hooks/use-toast";
import { AdUsersAPI } from "@/lib/api";
import type { AdAccountType, AdSyncRun, AdUserItem, AdUserStatusFilter } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";
import { parseApiError } from "@/lib/error-handling";

const STATUS_OPTIONS: { value: AdUserStatusFilter; label: string }[] = [
  { value: "all", label: "Todos los estados" },
  { value: "enabled", label: "Habilitados" },
  { value: "disabled", label: "Deshabilitados" },
  { value: "locked", label: "Bloqueados" },
  { value: "deleted", label: "Eliminados del AD" },
];

const TYPE_OPTIONS: { value: AdAccountType | "all"; label: string }[] = [
  { value: "all", label: "Todos los tipos" },
  { value: "Funcionario", label: "Funcionarios" },
  { value: "Estudiante", label: "Estudiantes" },
  { value: "Otro", label: "Otros" },
];

const RUN_STATUS_LABEL: Record<AdSyncRun["status"], { label: string; tone: StatusTone }> = {
  Running: { label: "En curso", tone: "info" },
  Succeeded: { label: "Correcta", tone: "success" },
  Failed: { label: "Fallida", tone: "danger" },
  Aborted: { label: "Detenida por seguridad", tone: "warning" },
  Interrupted: { label: "Interrumpida", tone: "warning" },
};

function userState(u: AdUserItem): { label: string; tone: StatusTone } {
  if (u.isDeletedInAd) return { label: "Eliminado del AD", tone: "danger" };
  if (u.isLockedOut) return { label: "Bloqueado", tone: "warning" };
  if (!u.isEnabled) return { label: "Deshabilitado", tone: "neutral" };
  return { label: "Habilitado", tone: "success" };
}

function accentFor(tone: StatusTone): "success" | "warning" | "danger" | "muted" {
  if (tone === "success") return "success";
  if (tone === "warning") return "warning";
  if (tone === "danger") return "danger";
  return "muted";
}

const dash = (value: string | null | undefined) => (value && value.trim() ? value : "—");

export function AdUsersSyncTab() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AdUserStatusFilter>("all");
  const [accountType, setAccountType] = useState<AdAccountType | "all">("all");
  const lastRunningId = useRef<number | null>(null);

  const {
    items,
    isLoading,
    isError,
    errorMessage,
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
  } = usePaged<AdUserItem>({
    queryKey: ["ad-users", status, accountType],
    queryFn: (req) =>
      AdUsersAPI.list({
        page: req.page,
        pageSize: req.pageSize,
        search: req.search,
        status,
        accountType: accountType === "all" ? "" : accountType,
      }),
    initialPageSize: 20,
  });

  // Mientras hay una corrida en curso se consulta su avance cada 3 s; al terminar se detiene y se recarga la lista.
  const statusQuery = useQuery({
    queryKey: ["ad-users-sync-status"],
    queryFn: async () => {
      const res = await AdUsersAPI.syncStatus();
      if (res.status !== "success") throw new Error(res.error.message);
      return res.data;
    },
    refetchInterval: (query) => (query.state.data?.latest?.status === "Running" ? 3000 : false),
    staleTime: 10_000,
  });

  const latest = statusQuery.data?.latest ?? null;
  const running = latest?.status === "Running";

  useEffect(() => {
    if (running && latest) {
      lastRunningId.current = latest.id;
      return;
    }
    if (latest && lastRunningId.current === latest.id) {
      lastRunningId.current = null;
      queryClient.invalidateQueries({ queryKey: ["ad-users"] });
      const meta = RUN_STATUS_LABEL[latest.status];
      toast({
        title: `Sincronización ${meta.label.toLowerCase()}`,
        description:
          latest.status === "Succeeded"
            ? `${latest.readCount} cuentas leídas: ${latest.insertedCount} nuevas, ${latest.updatedCount} con cambios, ${latest.deletedCount} eliminadas.`
            : latest.errorMessage ?? undefined,
        variant: latest.status === "Succeeded" ? "default" : "destructive",
      });
    }
  }, [running, latest, queryClient, toast]);

  const syncMutation = useMutation({
    mutationFn: async () => {
      const res = await AdUsersAPI.startSync();
      if (res.status !== "success") throw res.error;
      return res.data;
    },
    onSuccess: () => {
      toast({ title: "Sincronización iniciada", description: "Se está leyendo el Active Directory. Puede tardar unos minutos." });
      queryClient.invalidateQueries({ queryKey: ["ad-users-sync-status"] });
    },
    onError: (err: unknown) => {
      toast({ title: "No se pudo iniciar la sincronización", description: parseApiError(err).message, variant: "destructive" });
    },
  });

  const busy = syncMutation.isPending || running;
  const lastSuccessAt = statusQuery.data?.lastSuccessAt ?? null;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1 text-sm">
            <p className="font-medium text-foreground">
              Última sincronización correcta: {lastSuccessAt ? formatDateTime(lastSuccessAt) : "nunca"}
            </p>
            {latest && (
              <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                <StatusBadge tone={RUN_STATUS_LABEL[latest.status].tone}>{RUN_STATUS_LABEL[latest.status].label}</StatusBadge>
                <span>
                  {formatDateTime(latest.startedAt)}
                  {latest.triggeredBy ? ` · ${latest.triggeredBy}` : ""}
                </span>
                {latest.status !== "Running" && latest.status !== "Failed" && latest.status !== "Aborted" && (
                  <span>
                    · {latest.readCount} leídas, {latest.insertedCount} nuevas, {latest.updatedCount} con cambios,{" "}
                    {latest.deletedCount} eliminadas
                  </span>
                )}
              </p>
            )}
            {latest?.errorMessage && (latest.status === "Failed" || latest.status === "Aborted") && (
              <p className="text-destructive">{latest.errorMessage}</p>
            )}
          </div>
          <Button onClick={() => syncMutation.mutate()} disabled={busy} className="shrink-0">
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            {running ? "Sincronizando…" : "Sincronizar con AD"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(2,minmax(0,1fr))]">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/70" />
            <Input
              placeholder="Buscar por nombre, correo, usuario o cédula..."
              value={currentParams.search ?? ""}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
              aria-label="Buscar usuarios del AD"
            />
          </div>
          <Select value={status} onValueChange={(v) => setStatus(v as AdUserStatusFilter)}>
            <SelectTrigger aria-label="Filtrar por estado">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={accountType} onValueChange={(v) => setAccountType(v as AdAccountType | "all")}>
            <SelectTrigger aria-label="Filtrar por tipo de cuenta">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card className="max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardContent className="pt-6 max-md:p-0">
          {isError ? (
            <p className="py-8 text-center text-destructive">{errorMessage || "No se pudo cargar la lista de usuarios del AD."}</p>
          ) : isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <ResponsiveDataView
              items={items}
              getKey={(u) => u.objectGuid}
              empty={
                <p className="py-8 text-center text-muted-foreground">
                  {lastSuccessAt
                    ? "No se encontraron usuarios con esos filtros."
                    : "Aún no hay usuarios copiados. Use «Sincronizar con AD» para cargarlos."}
                </p>
              }
              renderCard={(u) => {
                const st = userState(u);
                return (
                  <RecordCard
                    tone={accentFor(st.tone)}
                    leading={<RecordAvatar name={u.displayName ?? u.samAccountName ?? "?"} seed={u.objectGuid} icon={UserRound} />}
                    title={u.displayName || u.samAccountName || "Sin nombre"}
                    subtitle={u.mail || u.userPrincipalName || undefined}
                    dimmed={u.isDeletedInAd}
                    badges={
                      <>
                        <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                        <StatusBadge tone="info">{u.accountType}</StatusBadge>
                      </>
                    }
                    meta={[
                      { label: "Usuario", value: dash(u.samAccountName) },
                      { label: "Cédula", value: dash(u.employeeIdNumber) },
                      { label: "Estado desde", value: formatDateTime(u.statusChangedAt) },
                      { label: "Último ingreso", value: u.lastLogonAt ? formatDateTime(u.lastLogonAt) : "—" },
                    ]}
                  />
                );
              }}
              renderTable={(rows) => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nombre</TableHead>
                      <TableHead>Usuario</TableHead>
                      <TableHead>Cédula</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Estado desde</TableHead>
                      <TableHead>Último ingreso</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((u) => {
                      const st = userState(u);
                      return (
                        <TableRow key={u.objectGuid} className={u.isDeletedInAd ? "opacity-60" : undefined}>
                          <TableCell className="max-w-[18rem]">
                            <div className="truncate font-medium">{u.displayName || "Sin nombre"}</div>
                            <div className="truncate text-xs text-muted-foreground">{u.mail || u.userPrincipalName || "—"}</div>
                          </TableCell>
                          <TableCell>{dash(u.samAccountName)}</TableCell>
                          <TableCell>{dash(u.employeeIdNumber)}</TableCell>
                          <TableCell>{u.accountType}</TableCell>
                          <TableCell>
                            <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">{formatDateTime(u.statusChangedAt)}</TableCell>
                          <TableCell className="whitespace-nowrap">{u.lastLogonAt ? formatDateTime(u.lastLogonAt) : "—"}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            />
          )}
        </CardContent>
      </Card>

      <DataPagination
        infinite={infinite}
        itemLabel="usuarios"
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
    </div>
  );
}

export default AdUsersSyncTab;
