// src/components/admin/ScheduledJobEditDialog.tsx
// Edición de una tarea: activa/inactiva, horario (cron) en caliente, observaciones y aviso por correo. Al final, el historial de cambios.
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import ScheduledJobChangesPanel from "@/components/admin/ScheduledJobChangesPanel";
import { JOBS_QUERY_KEY } from "@/components/admin/scheduledJobsShared";
import { useEmployeeLookupMap } from "@/hooks/useEmployeeLookupMap";
import { useToast } from "@/hooks/use-toast";
import { ScheduledJobsAPI } from "@/lib/api";
import type { ScheduledJobInfo } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";
import { parseApiError } from "@/lib/error-handling";

interface Props {
  job: ScheduledJobInfo | null;
  onClose: () => void;
}

export default function ScheduledJobEditDialog({ job, onClose }: Props) {
  return (
    <Dialog open={job !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        {job && (
          <>
            <DialogHeader>
              <DialogTitle>Editar: {job.name}</DialogTitle>
              <DialogDescription>
                {job.category} · {job.description}
              </DialogDescription>
            </DialogHeader>
            <ConfigForm key={`${job.key}-${job.concurrencyStamp}`} job={job} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ConfigForm({ job }: { job: ScheduledJobInfo }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { employeesMap } = useEmployeeLookupMap();

  const [enabled, setEnabled] = useState(job.isEnabled);
  const hasMode = job.mode === "ON" || job.mode === "OFF";
  const [modeOn, setModeOn] = useState(job.mode === "ON");
  const [cron, setCron] = useState(job.cronExpression ?? "");
  const [observations, setObservations] = useState(job.observations ?? "");
  const [notify, setNotify] = useState(job.notifyOnFailure);
  const [notifyAfter, setNotifyAfter] = useState(String(job.notifyAfterFailures));
  const [emails, setEmails] = useState(job.notificationEmails ?? "");
  const [reason, setReason] = useState("");
  const [confirmCritical, setConfirmCritical] = useState(false);
  const [showChanges, setShowChanges] = useState(false);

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
        mode: hasMode ? (modeOn ? "ON" : "OFF") : null,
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

      {hasMode && (
        <div className="flex items-center justify-between gap-3 rounded-md border p-3">
          <div>
            <Label htmlFor="job-mode" className="font-medium">Ejecuciones automáticas: {modeOn ? "Real (guarda los cambios)" : "Simulación (no guarda nada)"}</Label>
            <p className="text-xs text-muted-foreground">
              Solo afecta a lo que la tarea hace sola en su horario. Real = guarda los registros en la base. Simulación = solo calcula e informa qué haría.
              Al ejecutar a mano usted elige en ese momento entre Simular y Ejecutar de verdad.
            </p>
          </div>
          <Switch id="job-mode" checked={modeOn} onCheckedChange={setModeOn} aria-label="Modo real (activado) o simulación" />
        </div>
      )}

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

      <div className="border-t pt-3">
        <Button variant="ghost" size="sm" onClick={() => setShowChanges((v) => !v)} aria-expanded={showChanges}>
          {showChanges ? "Ocultar cambios" : "Ver cambios de configuración"}
        </Button>
        {showChanges && (
          <div className="mt-3">
            <ScheduledJobChangesPanel jobKey={job.key} />
          </div>
        )}
      </div>
    </div>
  );
}
