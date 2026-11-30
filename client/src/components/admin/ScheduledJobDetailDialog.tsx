// src/components/admin/ScheduledJobDetailDialog.tsx
// Detalle de una tarea programada: configuración editable en caliente, ejecuciones registradas e historial de cambios.
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataPagination } from "@/components/ui/DataPagination";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import ScheduledJobManualRunPanel from "@/components/admin/ScheduledJobManualRunPanel";
import { useEmployeeLookupMap } from "@/hooks/useEmployeeLookupMap";
import { useToast } from "@/hooks/use-toast";
import { ScheduledJobsAPI } from "@/lib/api";
import type { ScheduledJobInfo } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";
import { parseApiError } from "@/lib/error-handling";

export const JOBS_QUERY_KEY = ["/api/v1/rh/scheduled-jobs"];
const PAGE_SIZE = 10;

export const RUN_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  Success: { label: "Correcta", tone: "success" },
  Failed: { label: "Con error", tone: "danger" },
  Started: { label: "En curso", tone: "info" },
};

const FIELD_LABELS: Record<string, string> = {
  CronExpression: "Horario (cron)",
  IsEnabled: "Activa",
  Observations: "Observaciones",
  NotifyOnFailure: "Aviso por correo",
  NotifyAfterFailures: "Fallos seguidos para avisar",
  NotificationEmails: "Correos de aviso",
};

const fmtMs = (ms?: number | null) => (ms == null ? "—" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const fmtValue = (field: string, v?: string | null) => (v == null || v === "" ? "—" : field === "IsEnabled" || field === "NotifyOnFailure" ? (v === "1" ? "Sí" : "No") : v);

interface Props {
  job: ScheduledJobInfo | null;
  /** Pestaña con la que se abre (por defecto la configuración). */
  initialTab?: "config" | "manual" | "runs" | "history";
  onClose: () => void;
}

export default function ScheduledJobDetailDialog({ job, initialTab = "config", onClose }: Props) {
  return (
    <Dialog open={job !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        {job && <DetailBody key={`${job.key}-${job.concurrencyStamp}-${initialTab}`} job={job} initialTab={initialTab} />}
      </DialogContent>
    </Dialog>
  );
}

function DetailBody({ job, initialTab }: { job: ScheduledJobInfo; initialTab: string }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>{job.name}</DialogTitle>
        <DialogDescription>
          {job.category} · {job.description}
        </DialogDescription>
      </DialogHeader>
      <Tabs defaultValue={initialTab} className="w-full">
        <TabsList>
          <TabsTrigger value="config">Configuración</TabsTrigger>
          <TabsTrigger value="manual">Ejecución manual</TabsTrigger>
          <TabsTrigger value="runs">Ejecuciones</TabsTrigger>
          <TabsTrigger value="history">Cambios</TabsTrigger>
        </TabsList>
        <TabsContent value="config" className="mt-4">
          <ConfigForm job={job} />
        </TabsContent>
        <TabsContent value="manual" className="mt-4">
          <ScheduledJobManualRunPanel job={job} />
        </TabsContent>
        <TabsContent value="runs" className="mt-4">
          <RunsPanel jobKey={job.key} />
        </TabsContent>
        <TabsContent value="history" className="mt-4">
          <HistoryPanel jobKey={job.key} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function ConfigForm({ job }: { job: ScheduledJobInfo }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { employeesMap } = useEmployeeLookupMap();

  const [enabled, setEnabled] = useState(job.isEnabled);
  const [cron, setCron] = useState(job.cronExpression ?? "");
  const [observations, setObservations] = useState(job.observations ?? "");
  const [notify, setNotify] = useState(job.notifyOnFailure);
  const [notifyAfter, setNotifyAfter] = useState(String(job.notifyAfterFailures));
  const [emails, setEmails] = useState(job.notificationEmails ?? "");
  const [reason, setReason] = useState("");
  const [confirmCritical, setConfirmCritical] = useState(false);

  const [debouncedCron, setDebouncedCron] = useState(cron);
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedCron(cron.trim()), 400);
    return () => window.clearTimeout(t);
  }, [cron]);

  const { data: previewRes } = useQuery({
    queryKey: ["/api/v1/rh/scheduled-jobs/cron-preview", debouncedCron],
    queryFn: () => ScheduledJobsAPI.previewCron(debouncedCron),
    enabled: debouncedCron.length > 0,
  });
  const preview = previewRes?.status === "success" ? previewRes.data : undefined;

  const disabling = job.isEnabled && !enabled;
  const scheduleChanged = (job.cronExpression ?? "") !== cron.trim();
  const needsReason = disabling || (job.isCritical && scheduleChanged);
  const needsConfirm = job.isCritical && (disabling || scheduleChanged);
  const cronInvalid = cron.trim().length > 0 && preview !== undefined && !preview.valid;

  const save = useMutation({
    mutationFn: () =>
      ScheduledJobsAPI.update(job.key, {
        cronExpression: cron.trim() || null,
        isEnabled: enabled,
        observations: observations.trim() || null,
        notifyOnFailure: notify,
        notifyAfterFailures: Number(notifyAfter) || 1,
        notificationEmails: emails.trim() || null,
        reason: reason.trim() || null,
        confirmCritical,
        concurrencyStamp: job.concurrencyStamp,
      }),
    onSuccess: (res) => {
      if (res.status === "success") {
        toast({ title: "Tarea actualizada", description: "El cambio se aplicó sin reiniciar el sistema." });
        queryClient.invalidateQueries({ queryKey: JOBS_QUERY_KEY });
        queryClient.invalidateQueries({ queryKey: ["/api/v1/rh/scheduled-jobs", job.key] });
      } else {
        toast({ title: "No se pudo guardar", description: parseApiError(res.error).message, variant: "destructive" });
      }
    },
    onError: (err) => toast({ title: "No se pudo guardar", description: parseApiError(err).message, variant: "destructive" }),
  });

  const who = (id?: number | null) => (id ? employeesMap[id]?.fullName ?? `#${id}` : "—");
  const canSave =
    !cronInvalid && (!needsReason || reason.trim().length > 0) && (!needsConfirm || confirmCritical) && (!notify || emails.trim().length > 0) && !save.isPending;

  return (
    <div className="space-y-4">
      {job.isCritical && (
        <div className="alert-warning rounded-md border p-3 text-sm">
          Tarea crítica: inactivarla o cambiar su horario exige motivo y confirmación explícita.
        </div>
      )}
      {!job.registered && (
        <div className="text-sm text-muted-foreground">
          Este servidor no ejecuta tareas (Quartz:EnableJobs). Los cambios se guardan y se aplican en los servidores donde sí estén habilitadas, en menos de un minuto.
        </div>
      )}

      <div className="flex items-center justify-between gap-3 rounded-md border p-3">
        <div>
          <Label htmlFor="job-enabled" className="font-medium">Tarea activa</Label>
          <p className="text-xs text-muted-foreground">Inactiva = no se dispara sola; la ejecución manual sigue disponible.</p>
        </div>
        <Switch id="job-enabled" checked={enabled} onCheckedChange={setEnabled} aria-label="Tarea activa" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="job-cron">Horario (cron de Quartz)</Label>
        <Input id="job-cron" value={cron} onChange={(e) => setCron(e.target.value)} placeholder="Vacío = solo manual. Ej.: 0 0 7 * * ?" className="font-mono" />
        <p className="text-xs text-muted-foreground">Formato: segundos minutos horas día-del-mes mes día-de-la-semana. Zona: {job.timeZoneId}. Frecuencia mínima: {job.minIntervalSeconds} s.</p>
        {cronInvalid && <p className="text-xs text-destructive">{preview?.error}</p>}
        {preview?.valid && (
          <div className="text-xs text-muted-foreground">
            Próximas ejecuciones: {preview.nextRuns.map((d) => formatDateTime(d)).join(" · ")}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="job-observations">Observaciones</Label>
          <Textarea id="job-observations" value={observations} onChange={(e) => setObservations(e.target.value)} maxLength={1000} rows={2} />
        </div>
      </div>

      <div className="space-y-3 rounded-md border p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <Label htmlFor="job-notify" className="font-medium">Aviso por correo cuando falle</Label>
            <p className="text-xs text-muted-foreground">Se avisa al llegar al número de fallos seguidos indicado, y cuando la tarea se recupera.</p>
          </div>
          <Switch id="job-notify" checked={notify} onCheckedChange={setNotify} aria-label="Aviso por correo cuando falle" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="job-emails">Correos (separados por «;»)</Label>
            <Input id="job-emails" value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="nombre@uta.edu.ec; otro@uta.edu.ec" disabled={!notify && emails === ""} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="job-notify-after">Fallos seguidos</Label>
            <Input id="job-notify-after" type="number" min={1} max={100} value={notifyAfter} onChange={(e) => setNotifyAfter(e.target.value)} />
          </div>
        </div>
        {notify && emails.trim() === "" && <p className="text-xs text-destructive">Indique al menos un correo para activar el aviso.</p>}
        <p className="text-xs text-muted-foreground">Último aviso enviado: {job.lastNotifiedAt ? formatDateTime(job.lastNotifiedAt) : "ninguno"}</p>
      </div>

      {(needsReason || reason) && (
        <div className="space-y-2">
          <Label htmlFor="job-reason">Motivo del cambio {needsReason ? "(obligatorio)" : ""}</Label>
          <Input id="job-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
        </div>
      )}
      {needsConfirm && (
        <div className="flex items-center gap-2">
          <Checkbox id="job-confirm" checked={confirmCritical} onCheckedChange={(v) => setConfirmCritical(v === true)} />
          <Label htmlFor="job-confirm">Confirmo el cambio en esta tarea crítica</Label>
        </div>
      )}

      <div className="grid grid-cols-1 gap-1 rounded-md bg-muted/40 p-3 text-xs text-muted-foreground sm:grid-cols-2">
        <div>Última activación: {job.activatedAt ? `${formatDateTime(job.activatedAt)} · ${who(job.activatedBy)}` : "—"}</div>
        <div>
          Última inactivación: {job.deactivatedAt ? `${formatDateTime(job.deactivatedAt)} · ${who(job.deactivatedBy)}` : "—"}
          {job.deactivationReason ? ` (${job.deactivationReason})` : ""}
        </div>
        <div>Última ejecución correcta: {job.lastSuccessAt ? formatDateTime(job.lastSuccessAt) : "—"}</div>
        <div>Fallos seguidos: {job.consecutiveFailures}</div>
      </div>

      <div className="flex justify-end">
        <Button onClick={() => save.mutate()} disabled={!canSave}>
          Guardar cambios
        </Button>
      </div>
    </div>
  );
}

function RunsPanel({ jobKey }: { jobKey: string }) {
  const { employeesMap } = useEmployeeLookupMap();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["/api/v1/rh/scheduled-jobs", jobKey, "executions", page, status, from, to],
    queryFn: () => ScheduledJobsAPI.getExecutions(jobKey, { status: status === "ALL" ? undefined : status, from: from || undefined, to: to || undefined, page, pageSize: PAGE_SIZE }),
  });
  const result = data?.status === "success" ? data.data : undefined;
  const total = result?.total ?? 0;

  const sourceLabel = useMemo(
    () => (src: string, by?: number | null) => (src === "Manual" ? `Manual${by ? ` · ${employeesMap[by]?.fullName ?? `#${by}`}` : ""}` : "Programada"),
    [employeesMap],
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label>Estado</Label>
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
            <SelectTrigger aria-label="Filtrar por estado"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos</SelectItem>
              <SelectItem value="Success">Correctas</SelectItem>
              <SelectItem value="Failed">Con error</SelectItem>
              <SelectItem value="Started">En curso</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="runs-from">Desde</Label>
          <Input id="runs-from" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="runs-to">Hasta</Label>
          <Input id="runs-to" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
        </div>
      </div>

      {isLoading ? (
        <div className="py-6 text-center text-muted-foreground">Cargando…</div>
      ) : !result || result.items.length === 0 ? (
        <div className="py-6 text-center text-muted-foreground">No hay ejecuciones registradas con esos filtros.</div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Inicio</TableHead>
                <TableHead>Duración</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Origen</TableHead>
                <TableHead>Resultado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((r) => {
                const st = RUN_STATUS[r.status] ?? { label: r.status, tone: "neutral" as StatusTone };
                return (
                  <TableRow key={r.id}>
                    <TableCell>{formatDateTime(r.startedAt)}</TableCell>
                    <TableCell>{fmtMs(r.durationMs)}</TableCell>
                    <TableCell><StatusBadge tone={st.tone}>{st.label}</StatusBadge></TableCell>
                    <TableCell>{sourceLabel(r.source, r.triggeredBy)}</TableCell>
                    <TableCell className="max-w-[320px]">
                      {r.errorMessage ? <span className="text-destructive">{r.errorMessage}</span> : r.resultSummary ?? "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {total > PAGE_SIZE && (
        <DataPagination
          page={page}
          totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          totalCount={total}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          onPageSizeChange={() => undefined}
          pageSizeOptions={[PAGE_SIZE]}
          hasPreviousPage={page > 1}
          hasNextPage={page * PAGE_SIZE < total}
        />
      )}
    </div>
  );
}

function HistoryPanel({ jobKey }: { jobKey: string }) {
  const { employeesMap } = useEmployeeLookupMap();
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["/api/v1/rh/scheduled-jobs", jobKey, "history", page],
    queryFn: () => ScheduledJobsAPI.getHistory(jobKey, page, PAGE_SIZE),
  });
  const result = data?.status === "success" ? data.data : undefined;
  const total = result?.total ?? 0;

  return (
    <div className="space-y-3">
      {isLoading ? (
        <div className="py-6 text-center text-muted-foreground">Cargando…</div>
      ) : !result || result.items.length === 0 ? (
        <div className="py-6 text-center text-muted-foreground">Esta tarea no tiene cambios de configuración registrados.</div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Quién</TableHead>
                <TableHead>Campo</TableHead>
                <TableHead>Antes</TableHead>
                <TableHead>Después</TableHead>
                <TableHead>Motivo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((h) => (
                <TableRow key={h.id}>
                  <TableCell>{formatDateTime(h.changedAt)}</TableCell>
                  <TableCell>{h.changedBy ? employeesMap[h.changedBy]?.fullName ?? `#${h.changedBy}` : "—"}</TableCell>
                  <TableCell>{FIELD_LABELS[h.fieldName] ?? h.fieldName}</TableCell>
                  <TableCell className="font-mono text-xs">{fmtValue(h.fieldName, h.oldValue)}</TableCell>
                  <TableCell className="font-mono text-xs">{fmtValue(h.fieldName, h.newValue)}</TableCell>
                  <TableCell>{h.reason ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {total > PAGE_SIZE && (
        <DataPagination
          page={page}
          totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
          totalCount={total}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
          onPageSizeChange={() => undefined}
          pageSizeOptions={[PAGE_SIZE]}
          hasPreviousPage={page > 1}
          hasNextPage={page * PAGE_SIZE < total}
        />
      )}
    </div>
  );
}
