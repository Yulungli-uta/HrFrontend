// Panel de control de un evento: estado, abrir (prueba/real) y cerrar la votación, cuenta regresiva e historial. Sin conteos de votos.
import { useState } from "react";
import { Loader2, Play, Square, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionBar } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { useToast } from "@/hooks/use-toast";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { useServerCountdown } from "@/features/voting/countdown";
import { formatDuration, formatEventRange } from "@/features/voting/labels";
import { useCloseWindow, useControlState, useOpenWindow } from "@/features/voting/hooks";
import { CountdownClock } from "@/components/voting/CountdownClock";
import { ConfirmActionDialog } from "@/components/voting/ConfirmActionDialog";
import { VotingStatusBadge } from "@/components/voting/VotingStatusBadge";
import { WindowHistory } from "@/components/voting/WindowHistory";

interface EventControlPanelProps {
  eventId: number;
}

export function EventControlPanel({ eventId }: EventControlPanelProps) {
  const { toast } = useToast();
  const [confirmReal, setConfirmReal] = useState(false);

  const control = useControlState(eventId);
  const state = control.data ?? null;
  const current = state?.currentWindow ?? null;
  const isOpen = current !== null && current.closedAt === null && current.secondsRemaining > 0;
  const remaining = useServerCountdown(isOpen ? current.secondsRemaining : null, control.dataUpdatedAt);

  const open = useOpenWindow(eventId);
  const close = useCloseWindow(eventId);
  const busy = open.isPending || close.isPending;
  const canOpen = state?.canOpen === true && !isOpen;
  const blockedReason = !isOpen && state?.canOpen === false ? state.openBlockedReason : null;

  const fail = (title: string) => (error: unknown) =>
    toast({ title, description: parseApiError(error, "Intente de nuevo más tarde."), variant: "destructive" });

  const openWindow = (isTest: boolean) =>
    open.mutate(isTest, {
      onSuccess: () => toast({ title: isTest ? "Votación de prueba abierta" : "Votación real abierta" }),
      onError: fail("No se pudo abrir la votación"),
      onSettled: () => setConfirmReal(false),
    });

  return (
    <>
      {control.isLoading && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando estado…
        </p>
      )}
      {control.isError && (
        <p role="alert" className="alert-error text-sm">{parseApiError(control.error, "No se pudo leer el estado del evento.")}</p>
      )}

      {state && (
        <>
          <Card>
            <CardHeader className="space-y-2">
              <CardTitle className="break-words text-lg">{state.name}</CardTitle>
              <p className="text-sm text-muted-foreground">{formatEventRange(state.startsAt, state.endsAt)}</p>
              <div className="flex flex-wrap items-center gap-2">
                <VotingStatusBadge status={state.status} />
                {isOpen && current ? (
                  <StatusBadge tone={current.isTest ? "warning" : "success"}>
                    {current.isTest ? "Votación de PRUEBA abierta" : "Votación real abierta"}
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">Votación cerrada</StatusBadge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col items-center gap-1 py-2" aria-live="polite">
                {isOpen && remaining !== null ? (
                  <>
                    <CountdownClock seconds={remaining} />
                    <p className="text-sm text-muted-foreground">Tiempo restante (calculado por el servidor)</p>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {state.status === "Ready" ? "No hay una votación abierta." : "Solo se abre votación en eventos en estado Listo."}
                  </p>
                )}
              </div>

              {blockedReason && (
                <p role="status" className="alert-warning text-center text-sm">
                  {blockedReason}
                </p>
              )}

              <ActionBar className="sm:justify-center">
                <Button variant="outline" disabled={!canOpen || busy} onClick={() => openWindow(true)}>
                  <FlaskConical aria-hidden="true" /> Abrir votación de prueba
                </Button>
                <Button disabled={!canOpen || busy} onClick={() => setConfirmReal(true)}>
                  <Play aria-hidden="true" /> Abrir votación real
                </Button>
                <Button
                  variant="destructive"
                  disabled={!isOpen || busy}
                  onClick={() =>
                    close.mutate(undefined, {
                      onSuccess: () => toast({ title: "Votación cerrada" }),
                      onError: fail("No se pudo cerrar la votación"),
                    })
                  }
                >
                  <Square aria-hidden="true" /> Cerrar ahora
                </Button>
              </ActionBar>
              <p className="text-center text-xs text-muted-foreground">
                Cada apertura dura {formatDuration(state.durationSeconds)} (configuración del evento) y nunca pasa del cierre del evento.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Historial de ventanas</CardTitle>
            </CardHeader>
            <CardContent>
              <WindowHistory windows={state.windows} />
            </CardContent>
          </Card>
        </>
      )}

      <ConfirmActionDialog
        open={confirmReal}
        title="¿Abrir la votación real?"
        description="Los votos que se reciban cuentan en los resultados y bloquean la edición del evento. Use la votación de prueba para ensayar."
        confirmLabel="Abrir votación real"
        busy={open.isPending}
        onConfirm={() => openWindow(false)}
        onCancel={() => setConfirmReal(false)}
      />
    </>
  );
}
