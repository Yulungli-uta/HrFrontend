// Votaciones > Proyector: QR grande y cuenta regresiva para mostrar en pantalla. Sin conteos.
import { useEffect, useMemo, useState } from "react";
import { Presentation } from "lucide-react";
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

      {state && (
        <section aria-live="polite" className="flex flex-1 flex-col items-center justify-center gap-4 text-center sm:gap-6">
          <h2 className="break-words text-2xl font-bold sm:text-4xl">{state.name}</h2>
          {state.location && <p className="text-base text-muted-foreground sm:text-xl">{state.location}</p>}

          {isOpen && remaining !== null ? (
            <div className="flex flex-col items-center gap-2">
              {current?.isTest && <StatusBadge tone="warning">VOTACIÓN DE PRUEBA</StatusBadge>}
              <p className="text-lg font-medium sm:text-2xl">Tiempo para votar</p>
              <CountdownClock seconds={remaining} size="xl" />
              <p className="text-sm text-muted-foreground sm:text-lg">Duración de cada votación: {formatDuration(state.durationSeconds)}</p>
            </div>
          ) : ended ? (
            <p className="text-3xl font-bold sm:text-6xl">Votaciones cerradas</p>
          ) : closed ? (
            <p className="text-3xl font-bold sm:text-6xl">Votación cerrada</p>
          ) : notStarted ? (
            <p className="text-2xl font-bold sm:text-5xl">La votación inicia el {formatEventDateTime(state.startsAt)}</p>
          ) : (
            <p className="text-3xl font-bold sm:text-5xl">Escanea para votar</p>
          )}

          {!closed && (
            <div className="flex w-full flex-col items-center gap-3">
              {qrSrc ? (
                <div className="w-full max-w-[min(80vw,28rem)] rounded-lg border border-border bg-white p-3">
                  <img src={qrSrc} alt="Código QR para votar" className="h-auto w-full" />
                </div>
              ) : (
                <p className="alert-warning text-sm">No hay QR disponible: falta configurar la URL pública de votaciones.</p>
              )}
              {state.publicUrl && <p className="break-all text-lg font-semibold sm:text-3xl">{state.publicUrl}</p>}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
