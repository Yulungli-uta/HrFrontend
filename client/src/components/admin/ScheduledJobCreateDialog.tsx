// src/components/admin/ScheduledJobCreateDialog.tsx
// Alta de una tarea que ya existe en el código pero todavía no está configurada: elegir la tarea, ajustar nombre y horario, y decidir si nace activa.
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { JOBS_QUERY_KEY } from "@/components/admin/ScheduledJobDetailDialog";
import { useToast } from "@/hooks/use-toast";
import { ScheduledJobsAPI } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";
import { parseApiError } from "@/lib/error-handling";

export const AVAILABLE_QUERY_KEY = ["/api/v1/rh/scheduled-jobs/available"];

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function ScheduledJobCreateDialog({ open, onClose }: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({ queryKey: AVAILABLE_QUERY_KEY, queryFn: () => ScheduledJobsAPI.getAvailable(), enabled: open });
  const available = data?.status === "success" ? data.data : [];

  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [cron, setCron] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [observations, setObservations] = useState("");
  const selected = available.find((d) => d.key === key);

  useEffect(() => {
    if (!open) {
      setKey("");
      setName("");
      setCron("");
      setEnabled(false);
      setObservations("");
    }
  }, [open]);

  const choose = (value: string) => {
    setKey(value);
    const def = available.find((d) => d.key === value);
    setName(def?.name ?? "");
    setCron(def?.defaultCron ?? "");
  };

  const [debouncedCron, setDebouncedCron] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedCron(cron.trim()), 400);
    return () => window.clearTimeout(t);
  }, [cron]);
  const { data: previewRes } = useQuery({
    queryKey: ["/api/v1/rh/scheduled-jobs/cron-preview", debouncedCron],
    queryFn: () => ScheduledJobsAPI.previewCron(debouncedCron),
    enabled: open && debouncedCron.length > 0,
  });
  const preview = previewRes?.status === "success" ? previewRes.data : undefined;
  const cronInvalid = cron.trim().length > 0 && preview !== undefined && !preview.valid;

  const create = useMutation({
    mutationFn: () =>
      ScheduledJobsAPI.create({ key, name: name.trim() || null, cronExpression: cron.trim() || null, isEnabled: enabled, observations: observations.trim() || null }),
    onSuccess: (res) => {
      if (res.status === "success") {
        toast({ title: "Tarea creada", description: enabled ? "Quedó activa y programada." : "Quedó inactiva: actívela cuando quiera que empiece a correr." });
        queryClient.invalidateQueries({ queryKey: JOBS_QUERY_KEY });
        queryClient.invalidateQueries({ queryKey: AVAILABLE_QUERY_KEY });
        onClose();
      } else {
        toast({ title: "No se pudo crear", description: parseApiError(res.error).message, variant: "destructive" });
      }
    },
    onError: (err) => toast({ title: "No se pudo crear", description: parseApiError(err).message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nueva tarea programada</DialogTitle>
          <DialogDescription>Configure una tarea que ya existe en el código del sistema: su horario y si empieza activa.</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-6 text-center text-muted-foreground">Cargando…</div>
        ) : available.length === 0 ? (
          <div className="space-y-2 py-4 text-sm text-muted-foreground">
            <p>No hay tareas nuevas por configurar: todas las tareas del código ya están en el listado.</p>
            <p>Una tarea nueva primero la programa el equipo de desarrollo (una clase de trabajo marcada como tarea programada); al publicarse aparece aquí.</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Tarea disponible</Label>
              <Select value={key} onValueChange={choose}>
                <SelectTrigger aria-label="Tarea disponible">
                  <SelectValue placeholder="Seleccione una tarea" />
                </SelectTrigger>
                <SelectContent>
                  {available.map((d) => (
                    <SelectItem key={d.key} value={d.key}>
                      {d.name} · {d.category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selected?.description && <p className="text-xs text-muted-foreground">{selected.description}</p>}
              {selected?.isCritical && <p className="text-xs text-warning">Tarea crítica: cambiarla o inactivarla después exigirá motivo y confirmación.</p>}
            </div>

            {selected && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="new-job-name">Nombre</Label>
                  <Input id="new-job-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={150} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-job-cron">Horario (cron de Quartz)</Label>
                  <Input id="new-job-cron" value={cron} onChange={(e) => setCron(e.target.value)} placeholder="Vacío = solo manual. Ej.: 0 0 7 * * ?" className="font-mono" />
                  <p className="text-xs text-muted-foreground">Frecuencia mínima: {selected.minIntervalSeconds} s. Hora de Ecuador.</p>
                  {cronInvalid && <p className="text-xs text-destructive">{preview?.error}</p>}
                  {preview?.valid && <p className="text-xs text-muted-foreground">Próximas: {preview.nextRuns.map((d) => formatDateTime(d)).join(" · ")}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-job-obs">Observaciones</Label>
                  <Textarea id="new-job-obs" value={observations} onChange={(e) => setObservations(e.target.value)} maxLength={1000} rows={2} />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-md border p-3">
                  <div>
                    <Label htmlFor="new-job-enabled" className="font-medium">Crear activa</Label>
                    <p className="text-xs text-muted-foreground">Si queda inactiva, no se dispara sola hasta que la active desde su detalle.</p>
                  </div>
                  <Switch id="new-job-enabled" checked={enabled} onCheckedChange={setEnabled} aria-label="Crear activa" />
                </div>
                <div className="flex justify-end">
                  <Button onClick={() => create.mutate()} disabled={cronInvalid || create.isPending}>
                    Crear tarea
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
