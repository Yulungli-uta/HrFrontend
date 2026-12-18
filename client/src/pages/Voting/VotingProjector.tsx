// Votaciones > Proyector: QR grande y cuenta regresiva para mostrar en pantalla. Sin conteos.
import { useEffect, useMemo, useState } from "react";
import { BarChart3, Presentation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHasRouteAccess } from "@/hooks/usePermission";
import { EventResultsPresentation } from "@/components/voting/EventResultsPresentation";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { parseServerDateTime } from "@/lib/clock";
import { useServerCountdown } from "@/features/voting/countdown";
import { formatDuration, formatEventDateTime } from "@/features/voting/labels";
import { useFullscreen } from "@/features/voting/useFullscreen";
import { useDisplayEvents, useDisplayState } from "@/features/voting/hooks";
import { CountdownClock } from "@/components/voting/CountdownClock";
import { EventPicker } from "@/components/voting/EventPicker";
import { svgToDataUrl } from "@/components/voting/qrExport";
import { FullscreenToggle } from "@/components/voting/FullscreenToggle";

export default function VotingProjectorPage() {
  const [eventId, setEventId] = useState<number | null>(null);
  const [seenOpen, setSeenOpen] = useState(false);
  const fullscreen = useFullscreen<HTMLDivElement>();

  const events = useDisplayEvents();
  const list = events.data ?? [];
  useEffect(() => {
    if (eventId === null && list.length === 1) setEventId(list[0].eventId);
  }, [eventId, list]);

  const display = useDisplayState(eventId);
  const state = display.data ?? null;
  const current = state?.currentWindow ?? null;
  const isOpen = current !== null && current.closedAt === null && current.secondsRemaining > 0;
  const remaining = useServerCountdown(isOpen ? current.secondsRemaining : null, display.dataUpdatedAt);

  // Al terminar el conteo, quien tiene acceso a Resultados los ve aquí mismo (conserva la pantalla completa).
  // El backend vuelve a exigir VOTING.RESULTS; ocultar el botón es solo usabilidad.
  const canSeeResults = useHasRouteAccess("/voting/results");
  const [showResults, setShowResults] = useState(false);
  // Alcance de la última ventana vista (prueba o real), para abrir los resultados que corresponden.
  const [lastWasTest, setLastWasTest] = useState(false);
  useEffect(() => {
    if (current) setLastWasTest(current.isTest);
  }, [current]);
  useEffect(() => {
    setShowResults(false);
  }, [eventId]);
  // Si se abre otra votación, se vuelve al QR.
  useEffect(() => {
    if (isOpen) setShowResults(false);
  }, [isOpen]);

  // Si el servidor deja de informar la ventana al cerrarse, se recuerda que hubo una abierta para decir "cerrada".
  useEffect(() => {
    setSeenOpen(false);
  }, [eventId]);
  useEffect(() => {
    if (isOpen) setSeenOpen(true);
  }, [isOpen]);
  // La fase del evento se decide con la hora del servidor que llega en cada lectura, no con el reloj del equipo.
  const serverNow = parseServerDateTime(state?.serverNow);
  const startsAt = parseServerDateTime(state?.startsAt);
  const endsAt = parseServerDateTime(state?.endsAt);
  const ended = serverNow !== null && endsAt !== null && serverNow >= endsAt;
  const notStarted = !ended && serverNow !== null && startsAt !== null && serverNow < startsAt;
  const closed = ended || (!isOpen && (seenOpen || current !== null));

  const qrSrc = useMemo(() => (state?.qrSvg ? svgToDataUrl(state.qrSvg) : null), [state?.qrSvg]);
  const loadError = display.isError ? parseApiError(display.error, "No se pudo leer el estado del proyector.") : null;

  return (
    <div ref={fullscreen.ref} className={fullscreen.active ? "flex min-h-dvh flex-col gap-4 overflow-y-auto bg-background p-4 sm:p-8" : "container mx-auto space-y-4 p-4 sm:p-6"}>
      {fullscreen.active ? (
        <div className="flex justify-end">
          <FullscreenToggle active supported={fullscreen.supported} onToggle={fullscreen.toggle} />
        </div>
      ) : (
        <>
          <PageHeader
            title="Proyector"
            description="Muestre esta pantalla al público: QR para votar y cuenta regresiva. No muestra conteos."
            icon={<Presentation className="h-6 w-6" aria-hidden="true" />}
            actions={<FullscreenToggle active={false} supported={fullscreen.supported} onToggle={fullscreen.toggle} />}
          />
          <EventPicker id="voting-projector-event" events={list} value={eventId} onChange={setEventId} disabled={events.isLoading} />
          {events.isError && <p role="alert" className="alert-error text-sm">{parseApiError(events.error, "No se pudieron cargar los eventos.")}</p>}
          {eventId === null && !events.isLoading && !events.isError && (
            <p className="text-sm text-muted-foreground">{list.length === 0 ? "No hay eventos en estado Listo." : "Seleccione un evento."}</p>
          )}
        </>
      )}

      {loadError && <p role="alert" className="alert-error text-sm">{loadError}</p>}

      {state && showResults && eventId !== null && (
        <EventResultsPresentation
          eventId={eventId}
          scope={lastWasTest ? "test" : "real"}
          onExit={() => setShowResults(false)}
          exitLabel="Volver al QR"
          startRevealed
        />
      )}

      {state && !showResults && (
        <section aria-live="polite" className="flex flex-1 flex-col items-center justify-center gap-4 text-center sm:gap-6">
          <div>
            <h2 className="break-words text-2xl font-bold sm:text-4xl">{state.name}</h2>
            {state.location && <p className="text-base text-muted-foreground sm:text-xl">{state.location}</p>}
          </div>

          {ended || closed ? (
            <div className="flex flex-col items-center gap-6">
              <p className="text-3xl font-bold sm:text-6xl">{ended ? "Votaciones cerradas" : "Votación cerrada"}</p>
              {canSeeResults && (
                <Button type="button" size="lg" className="h-auto px-8 py-4 text-xl sm:text-2xl" onClick={() => setShowResults(true)}>
                  <BarChart3 className="h-6 w-6" aria-hidden="true" /> Ver resultados
                  {lastWasTest ? " de la prueba" : ""}
                </Button>
              )}
            </div>
          ) : (
            // Proyector apaisado: QR a la izquierda y cronómetro a la derecha; en vertical se apilan (QR primero).
            <div className="grid w-full flex-1 grid-cols-1 items-center gap-6 lg:grid-cols-2 lg:gap-10">
              <div className="flex flex-col items-center gap-2">
                {qrSrc ? (
                  <div className="w-full max-w-[min(85vw,62dvh)] rounded-lg border border-border bg-white p-3">
                    <img src={qrSrc} alt="Código QR para votar" className="h-auto w-full" />
                  </div>
                ) : (
                  <p className="alert-warning text-sm">No hay QR disponible: falta configurar la URL pública de votaciones.</p>
                )}
                {state.publicUrl && <p className="break-all text-xs text-muted-foreground sm:text-sm">{state.publicUrl}</p>}
              </div>

              <div className="flex flex-col items-center gap-3">
                {isOpen && remaining !== null ? (
                  <>
                    {current?.isTest && <StatusBadge tone="warning">VOTACIÓN DE PRUEBA</StatusBadge>}
                    <p className="text-xl font-medium sm:text-3xl">Tiempo para votar</p>
                    <CountdownClock seconds={remaining} size="lg" />
                    <p className="text-lg text-muted-foreground sm:text-2xl">Escanea el código con la cámara de tu celular</p>
                  </>
                ) : notStarted ? (
                  <p className="text-2xl font-bold sm:text-5xl">La votación inicia el {formatEventDateTime(state.startsAt)}</p>
                ) : (
                  <>
                    <p className="text-3xl font-bold sm:text-5xl">Escanea para votar</p>
                    <p className="text-lg text-muted-foreground sm:text-2xl">
                      La votación se habilita al término de las presentaciones · {formatDuration(state.durationSeconds)} para votar
                    </p>
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
