import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TimePlanningsAPI, unwrapServerMessage, type MyTimePlanDto } from "@/lib/api";
import { formatDateOnly } from "@/lib/dateOnly";
import { formatClock, formatMinutes } from "@/components/planning/planningFormat";

type Props = {
  plan: MyTimePlanDto | null;
  onClose: () => void;
};

/** Ejecuciones del propio empleado en un plan (solo lectura; se calculan con sus picadas). */
export default function MyOvertimeExecutionsDialog({ plan, onClose }: Props) {
  const planEmployeeId = plan?.planEmployeeId ?? 0;

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["my-time-plan-executions", planEmployeeId],
    queryFn: async () => unwrapServerMessage(await TimePlanningsAPI.getMineExecutions(planEmployeeId)),
    enabled: planEmployeeId > 0,
    staleTime: 30_000,
  });

  const rows = data ?? [];

  return (
    <Dialog open={!!plan} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-[820px]">
        <DialogHeader>
          <DialogTitle>Ejecución — {plan?.title}</DialogTitle>
          <DialogDescription>
            Las horas ejecutadas se calculan automáticamente con tus picadas.
          </DialogDescription>
        </DialogHeader>

        {isLoading && <Skeleton className="h-24 w-full" />}
        {isError && (
          <p className="alert-error text-sm">{error instanceof Error ? error.message : "No se pudieron cargar las ejecuciones."}</p>
        )}
        {!isLoading && !isError && rows.length === 0 && (
          <p className="text-sm text-muted-foreground">Aún no hay ejecuciones registradas para este plan.</p>
        )}

        {rows.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Inicio</TableHead>
                <TableHead>Fin</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Feriado</TableHead>
                <TableHead className="text-right">Fuera de horario</TableHead>
                <TableHead>Comentarios</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.executionId}>
                  <TableCell>{formatDateOnly(r.workDate)}</TableCell>
                  <TableCell>{formatClock(r.startTime)}</TableCell>
                  <TableCell>{formatClock(r.endTime)}</TableCell>
                  <TableCell className="text-right">{formatMinutes(r.totalMinutes)}</TableCell>
                  <TableCell className="text-right">{formatMinutes(r.holidayMinutes)}</TableCell>
                  <TableCell className="text-right">{formatMinutes(r.exceededMinutes ?? 0)}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{r.comments || "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
