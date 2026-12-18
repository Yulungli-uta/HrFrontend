import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { unwrapServerMessage } from "@/lib/api";
import { ScheduleChangePlansAPI } from "@/lib/api/services/planning";
import { dmy, errorText } from "@/lib/attendanceControlFormat";
import type { ScheduleChangePlanExecutionResult } from "@/types/attendanceControl";

/**
 * Botón "Simular ejecución" con su diálogo de resultado. Solo simula (dryRun=true): no escribe nada.
 * El permiso SCHEDULE_CHANGE_PLANS.MANAGE lo exige el servidor; la pantalla solo oculta el botón.
 */
export function ScheduleChangePlanExecutionDialog() {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<ScheduleChangePlanExecutionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const simulateMutation = useMutation({
    mutationFn: async () => unwrapServerMessage(await ScheduleChangePlansAPI.execute(true)),
    onSuccess: (data) => {
      setResult(data);
      setError(null);
    },
    onError: (err: unknown) => {
      setResult(null);
      setError(errorText(err));
    },
  });

  const start = () => {
    setResult(null);
    setError(null);
    setOpen(true);
    simulateMutation.mutate();
  };

  const rows = result?.rows ?? [];

  return (
    <>
      <Button type="button" variant="outline" onClick={start}>
        <PlayCircle className="mr-2 h-4 w-4" aria-hidden="true" />
        Simular ejecución
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[820px]">
          <DialogHeader>
            <DialogTitle>Simulación de ejecución de planes</DialogTitle>
            <DialogDescription>
              Muestra qué cambios de horario se aplicarían hoy con los planes aprobados. No modifica ningún dato.
            </DialogDescription>
          </DialogHeader>

          {simulateMutation.isPending && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Simulando…
            </div>
          )}

          {error && (
            <div className="alert-error rounded-md border p-3 text-sm" role="alert">
              {error}
            </div>
          )}

          {result && (
            <div className="max-h-[65dvh] min-h-0 space-y-4 overflow-y-auto pr-1">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="info">Simulación</StatusBadge>
                <StatusBadge tone="neutral">Modo: {result.mode}</StatusBadge>
                <StatusBadge tone="primary">Total: {result.total}</StatusBadge>
                <StatusBadge tone="success">Se aplicarían: {result.applied}</StatusBadge>
                <StatusBadge tone="warning">Omitidos: {result.omitted}</StatusBadge>
                <StatusBadge tone={result.errors > 0 ? "danger" : "neutral"}>Errores: {result.errors}</StatusBadge>
              </div>

              {rows.length === 0 ? (
                <div className="empty-state">
                  <p className="empty-state-title">No hay planes aprobados pendientes de ejecutar.</p>
                </div>
              ) : (
                <Table mobile="scroll">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Plan</TableHead>
                      <TableHead>Empleado</TableHead>
                      <TableHead>Acción</TableHead>
                      <TableHead>Fecha efectiva</TableHead>
                      <TableHead>Detalle</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row, index) => (
                      <TableRow key={`${row.planId ?? "p"}-${row.detailId ?? index}`}>
                        <TableCell>{row.planId ?? "—"}</TableCell>
                        <TableCell>{row.employeeId ?? "—"}</TableCell>
                        <TableCell>{row.action}</TableCell>
                        <TableCell className="whitespace-nowrap">{dmy(row.effectiveApplyDate ?? row.effectiveDate)}</TableCell>
                        <TableCell className="break-words">{row.message ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          )}

          <DialogFooter className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
