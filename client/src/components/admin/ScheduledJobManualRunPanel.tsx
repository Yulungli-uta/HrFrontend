// src/components/admin/ScheduledJobManualRunPanel.tsx
// Ejecución manual de una tarea desde su detalle. Las tareas que piden datos (rango de fechas, período, persona) muestran su formulario;
// el resultado inmediato se ve aquí. Las demás se ejecutan con el icono de reproducir del listado.
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AttendanceCalculationAPI, ScheduledJobsAPI } from "@/lib/api";
import type { ScheduledJobInfo } from "@/lib/api";
import { parseApiError } from "@/lib/error-handling";
import { todayEcuador } from "@/lib/clock";

/** Tareas que se ejecutan a mano con datos adicionales (el resto usa el icono de reproducir del listado). */
export const MANUAL_FORM_JOBS = new Set([
  "DailyAttendanceCalculationJob",
  "DailyContractExpirationJob",
  "DailyStudentEnrollmentSyncJob",
  "DinardapSenescytSyncJob",
  "LegacyPunchSyncJob",
  "LegacyLeaveSyncJob",
  "OccupationalMedicalSyncJob",
]);

const WARNING_RANGE_DAYS = 3;

interface Result {
  ok: boolean;
  text: string;
}

export default function ScheduledJobManualRunPanel({ job }: { job: ScheduledJobInfo }) {
  const [result, setResult] = useState<Result | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; description: string; run: () => void } | null>(null);

  // Asistencia
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  // Matrículas
  const [periodCode, setPeriodCode] = useState("");
  const [previousPeriod, setPreviousPeriod] = useState("");
  // SENESCYT / DINARDAP
  const [personId, setPersonId] = useState("");
  // Sincronización con el legado (el rango sale de fromDate/toDate)
  const isLegacy = job.key === "LegacyPunchSyncJob" || job.key === "LegacyLeaveSyncJob" || job.key === "OccupationalMedicalSyncJob";

  const rangeDays = useMemo(() => {
    if (!fromDate || !toDate) return 0;
    const from = new Date(`${fromDate}T00:00:00`);
    const to = new Date(`${toDate}T00:00:00`);
    return Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) ? 0 : Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
  }, [fromDate, toDate]);
  const rangeValid = rangeDays >= 1;

  const run = useMutation({
    mutationFn: async (simulateOnly?: boolean): Promise<Result> => {
      switch (job.key) {
        case "LegacyPunchSyncJob":
        case "LegacyLeaveSyncJob":
        case "OccupationalMedicalSyncJob": {
          const body = { fromDate: fromDate || undefined, toDate: toDate || undefined, simulateOnly: simulateOnly === true };
          const res =
            job.key === "LegacyPunchSyncJob"
              ? await ScheduledJobsAPI.runLegacyPunchSync(body)
              : job.key === "LegacyLeaveSyncJob"
                ? await ScheduledJobsAPI.runLegacyLeaveSync(body)
                : await ScheduledJobsAPI.runOccupationalMedicalSync(body);
          return res.status === "success"
            ? { ok: true, text: res.data.text }
            : { ok: false, text: res.error?.message ?? "Error al ejecutar la sincronización." };
        }
        case "DailyAttendanceCalculationJob": {
          const res = await AttendanceCalculationAPI.processAttendanceRange({
            fromDate,
            toDate,
            employeeId: employeeId ? parseInt(employeeId, 10) : undefined,
          });
          return res.status === "success"
            ? { ok: true, text: res.data?.message ?? "El procesamiento de asistencia se ejecutó correctamente." }
            : { ok: false, text: res.error?.message ?? "Ocurrió un error al procesar la asistencia." };
        }
        case "DailyContractExpirationJob": {
          const res = await ScheduledJobsAPI.runContractExpiration();
          return res.status === "success"
            ? { ok: true, text: res.data?.message ?? "Proceso completado." }
            : { ok: false, text: res.error?.message ?? "Ocurrió un error al ejecutar el proceso." };
        }
        case "DailyStudentEnrollmentSyncJob": {
          const res = await ScheduledJobsAPI.runStudentEnrollmentSync(periodCode.trim(), previousPeriod.trim() || undefined);
          return res.status === "success"
            ? { ok: true, text: res.data?.message ?? `${res.data.provisioned} aprovisionado(s), ${res.data.disabled} deshabilitado(s).` }
            : { ok: false, text: res.error?.message ?? "Error al ejecutar la sincronización." };
        }
        default: {
          const res = await ScheduledJobsAPI.runDinardapSenescytSync(personId.trim() ? parseInt(personId, 10) : undefined);
          return res.status === "success"
            ? { ok: true, text: res.data?.message ?? "Sincronización completada." }
            : { ok: false, text: res.error?.message ?? "Error al ejecutar la sincronización." };
        }
      }
    },
    onMutate: () => setResult(null),
    onSuccess: setResult,
    onError: (err) => setResult({ ok: false, text: parseApiError(err).message }),
  });

  if (!MANUAL_FORM_JOBS.has(job.key)) {
    return (
      <p className="text-sm text-muted-foreground">
        Esta tarea no necesita datos adicionales: se ejecuta con el icono de reproducir del listado y su resultado queda en la pestaña Ejecuciones.
      </p>
    );
  }

  const ask = (title: string, description: string) => setConfirm({ title, description, run: () => run.mutate(undefined) });

  return (
    <div className="space-y-4">
      {job.observations && <p className="rounded-md bg-muted/40 p-3 text-sm text-muted-foreground">{job.observations}</p>}

      {job.key === "DailyAttendanceCalculationJob" && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="mr-from">Fecha desde *</Label>
              <Input id="mr-from" type="date" max={toDate || undefined} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mr-to">Fecha hasta *</Label>
              <Input id="mr-to" type="date" min={fromDate || undefined} value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mr-emp">ID de empleado (opcional)</Label>
              <Input id="mr-emp" inputMode="numeric" value={employeeId} onChange={(e) => setEmployeeId(e.target.value.replace(/\D/g, ""))} placeholder="Vacío = todos" />
            </div>
          </div>
          {fromDate && toDate && !rangeValid && <p className="text-xs text-destructive">La fecha desde debe ser menor o igual a la fecha hasta.</p>}
          {rangeDays > WARNING_RANGE_DAYS && <p className="text-xs text-warning">Rango de {rangeDays} días: el proceso puede tardar bastante en responder.</p>}
          <Button
            disabled={!rangeValid || run.isPending}
            onClick={() =>
              ask("¿Procesar la asistencia del rango?", `Se recalcula la asistencia del ${fromDate} al ${toDate}${employeeId ? ` del empleado ${employeeId}` : " de todos los empleados"}. Se ejecuta sobre datos reales.`)
            }
          >
            Procesar rango
          </Button>
        </>
      )}

      {isLegacy && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="mr-lfrom">Fecha desde</Label>
              <Input id="mr-lfrom" type="date" value={fromDate} max={toDate || undefined} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mr-lto">Fecha hasta</Label>
              <Input id="mr-lto" type="date" value={toDate} min={fromDate || undefined} max={job.key === "LegacyPunchSyncJob" ? todayEcuador() : undefined} onChange={(e) => setToDate(e.target.value)} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {job.key === "OccupationalMedicalSyncJob"
              ? "Si deja las fechas vacías se revisan todas las solicitudes (solo se tocan las que cambiaron)."
              : "Si deja las fechas vacías se sincroniza solo el día anterior."}{" "}
            Solo se crean o actualizan los registros que faltan, sin duplicar lo ya cargado. Al terminar se muestra el número de registros creados. «Simular» no guarda nada y le dice cuántos registros crearía; «Ejecutar de verdad» sí los guarda.
            Aquí usted elige en cada ejecución: el modo guardado de la tarea solo gobierna las ejecuciones automáticas.
          </p>
          {fromDate && toDate && fromDate > toDate && <p className="text-xs text-destructive">La fecha desde debe ser menor o igual a la fecha hasta.</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={run.isPending || (!!fromDate && !!toDate && fromDate > toDate)} onClick={() => run.mutate(true)}>
              Simular
            </Button>
            <Button
              disabled={run.isPending || (!!fromDate && !!toDate && fromDate > toDate)}
              onClick={() =>
                setConfirm({
                  title: "¿Ejecutar de verdad?",
                  description: `Rango: ${fromDate || toDate ? `${fromDate || "inicio"} a ${toDate || "lo último del legado"}` : "el día anterior"}. Se GUARDAN en la base solo los registros que faltan, sin duplicar. Se ejecuta sobre datos reales; se recomienda simular antes.`,
                  run: () => run.mutate(false),
                })
              }
            >
              Ejecutar de verdad
            </Button>
          </div>
        </>
      )}

      {job.key === "DailyContractExpirationJob" && (
        <Button disabled={run.isPending} onClick={() => ask("¿Procesar contratos vencidos?", "Marca como VENCIDO los contratos vigentes vencidos y deshabilita sus cuentas AD. La deshabilitación no se puede deshacer desde esta pantalla.")}>
          Procesar contratos vencidos
        </Button>
      )}

      {job.key === "DailyStudentEnrollmentSyncJob" && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="mr-period">Período *</Label>
              <Input id="mr-period" value={periodCode} onChange={(e) => setPeriodCode(e.target.value)} placeholder="Ej.: 2024-I" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mr-prev">Período anterior (opcional)</Label>
              <Input id="mr-prev" value={previousPeriod} onChange={(e) => setPreviousPeriod(e.target.value)} placeholder="Si se indica, se deshabilitan los no re-matriculados" />
            </div>
          </div>
          <Button disabled={!periodCode.trim() || run.isPending} onClick={() => ask("¿Sincronizar matrículas?", `Se procesa el período ${periodCode.trim()}${previousPeriod.trim() ? ` contra el anterior ${previousPeriod.trim()}` : ""}: crea cuentas AD para nuevos matriculados.`)}>
            Sincronizar matrículas
          </Button>
        </>
      )}

      {job.key === "DinardapSenescytSyncJob" && (
        <>
          <div className="space-y-1 sm:max-w-xs">
            <Label htmlFor="mr-person">ID de persona (opcional)</Label>
            <Input id="mr-person" inputMode="numeric" value={personId} onChange={(e) => setPersonId(e.target.value.replace(/\D/g, ""))} placeholder="Vacío = todos los activos" />
          </div>
          <Button disabled={run.isPending} onClick={() => ask("¿Sincronizar títulos?", personId.trim() ? `Se consulta a la persona ${personId}.` : "Se consultan todos los empleados activos; puede tardar varios minutos.")}>
            {personId.trim() ? "Sincronizar esta persona" : "Sincronizar todos los activos"}
          </Button>
        </>
      )}

      {run.isPending && (
        <div className="flex items-center gap-2 text-sm text-primary">
          <Loader2 className="h-4 w-4 animate-spin" /> Ejecutando…
        </div>
      )}
      {result && <div className={result.ok ? "alert-success rounded-md border p-3 text-sm" : "alert-danger rounded-md border p-3 text-sm"}>{result.text}</div>}

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                confirm?.run();
                setConfirm(null);
              }}
            >
              Ejecutar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
