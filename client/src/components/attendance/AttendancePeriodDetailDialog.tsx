import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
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
import { unwrapServerMessage } from "@/lib/api";
import { AttendancePeriodsAPI } from "@/lib/api/services/attendanceControl";
import { MONTH_NAMES, dmy, dmyHm, errorText } from "@/lib/attendanceControlFormat";

interface AttendancePeriodDetailDialogProps {
  period: { year: number; month: number } | null;
  onOpenChange: (open: boolean) => void;
  canClose: boolean;
  canReopen: boolean;
  onRequestClose: (year: number, month: number) => void;
  onRequestReopen: (year: number, month: number) => void;
}

const EVENT_LABELS: Record<string, string> = {
  CREATED: "Creado",
  CLOSED: "Cerrado",
  REOPENED: "Reabierto",
  CLOSE_SKIPPED: "Cierre omitido por pendientes",
};

/** Detalle de un mes de asistencia: estado, fecha de cierre, pendientes e historial. */
export function AttendancePeriodDetailDialog({
  period,
  onOpenChange,
  canClose,
  canReopen,
  onRequestClose,
  onRequestReopen,
}: AttendancePeriodDetailDialogProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["attendance-periods", "detail", period?.year, period?.month],
    queryFn: async () => unwrapServerMessage(await AttendancePeriodsAPI.detail(period!.year, period!.month)),
    enabled: period !== null,
  });

  const isClosed = data?.status === "CLOSED";

  return (
    <Dialog open={period !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>
            {period ? `${MONTH_NAMES[period.month - 1]} ${period.year}` : "Mes de asistencia"}
          </DialogTitle>
          <DialogDescription>Estado del mes, pendientes que impiden el cierre e historial.</DialogDescription>
        </DialogHeader>

        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando…
          </div>
        )}

        {error && (
          <div className="alert-error rounded-md border p-3 text-sm" role="alert">
            {errorText(error)}
          </div>
        )}

        {data && period && (
          <div className="max-h-[65dvh] min-h-0 space-y-5 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Estado</p>
                <StatusBadge tone={isClosed ? "neutral" : "success"}>{isClosed ? "Cerrado" : "Abierto"}</StatusBadge>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Fecha de cierre (día hábil)</p>
                <p className="text-sm">{dmy(data.closeDueDate)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Pendientes actuales</p>
                <p className="text-sm">{data.pendingCount}</p>
              </div>
              {data.period?.closedAt ? (
                <div>
                  <p className="text-xs text-muted-foreground">Cerrado el</p>
                  <p className="text-sm">{dmyHm(data.period.closedAt)}</p>
                </div>
              ) : null}
              {data.period?.reopenedAt ? (
                <div className="sm:col-span-2">
                  <p className="text-xs text-muted-foreground">Reabierto el</p>
                  <p className="text-sm break-words">
                    {dmyHm(data.period.reopenedAt)}
                    {data.period.reopenReason ? ` · ${data.period.reopenReason}` : ""}
                  </p>
                </div>
              ) : null}
            </div>

            {!isClosed && data.pendingCount > 0 && (
              <div className="alert-warning rounded-md border p-3 text-sm" role="status">
                Hay {data.pendingCount} pendientes de reprocesar con días de este mes. El cierre se rechaza mientras existan.
              </div>
            )}

            <div>
              <h3 className="mb-2 text-sm font-semibold">Historial</h3>
              {data.history.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin eventos registrados.</p>
              ) : (
                <ol className="space-y-3 border-l border-border pl-4">
                  {data.history.map((event) => (
                    <li key={event.historyId} className="relative">
                      <span className="absolute -left-[1.3rem] top-1.5 h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                      <span className="text-sm font-medium">{EVENT_LABELS[event.eventType] ?? event.eventType}</span>
                      <p className="text-xs text-muted-foreground">
                        {dmyHm(event.eventAt)}
                        {event.eventBy ? ` · Usuario ${event.eventBy}` : ""}
                        {event.pendingCount !== null && event.pendingCount !== undefined ? ` · ${event.pendingCount} pendientes` : ""}
                      </p>
                      {event.reason ? <p className="text-sm break-words">Motivo: {event.reason}</p> : null}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar ventana
          </Button>
          {data && period && !isClosed && canClose && (
            <Button type="button" onClick={() => onRequestClose(period.year, period.month)}>
              Cerrar mes
            </Button>
          )}
          {data && period && isClosed && canReopen && (
            <Button type="button" variant="destructive" onClick={() => onRequestReopen(period.year, period.month)}>
              Reabrir mes
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
