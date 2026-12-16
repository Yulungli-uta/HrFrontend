// Votaciones > Temporizador: cronómetro de escenario por grupo. Es local: no afecta la votación.
import { useEffect, useMemo, useState } from "react";
import { Pause, Play, Plus, RotateCcw, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ActionBar, PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { useControlEvents, useVotingEvent } from "@/features/voting/hooks";
import { useFullscreen } from "@/features/voting/useFullscreen";
import { useStageTimer } from "@/features/voting/useStageTimer";
import { CountdownClock } from "@/components/voting/CountdownClock";
import { EventPicker } from "@/components/voting/EventPicker";
import { FullscreenToggle } from "@/components/voting/FullscreenToggle";

const EXTRA_SECONDS = 30;

interface GroupChoice {
  optionId: number;
  label: string;
  seconds: number;
}

export default function VotingTimerPage() {
  const [eventId, setEventId] = useState<number | null>(null);
  const [optionId, setOptionId] = useState<number | null>(null);
  const fullscreen = useFullscreen<HTMLDivElement>();

  const events = useControlEvents();
  const list = events.data ?? [];
  const detail = useVotingEvent(eventId);

  const groups = useMemo<GroupChoice[]>(() => {
    const questions = [...(detail.data?.questions ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
    return questions.flatMap((q) =>
      [...q.options]
        .filter((o) => o.isActive && o.performanceSeconds !== null)
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((o) => ({ optionId: o.optionId, label: `#${o.number} ${o.name}`, seconds: o.performanceSeconds as number }))
    );
  }, [detail.data]);

  useEffect(() => {
    setOptionId(null);
  }, [eventId]);
  useEffect(() => {
    if (optionId === null && groups.length > 0) setOptionId(groups[0].optionId);
  }, [optionId, groups]);

  const selected = groups.find((g) => g.optionId === optionId) ?? null;
  const timer = useStageTimer(selected?.seconds ?? 0);
  const disabled = selected === null;

  return (
    <div ref={fullscreen.ref} className={fullscreen.active ? "flex min-h-dvh flex-col gap-4 overflow-y-auto bg-background p-4 sm:p-8" : "container mx-auto space-y-4 p-4 sm:p-6"}>
      {fullscreen.active ? (
        <div className="flex justify-end">
          <FullscreenToggle active supported={fullscreen.supported} onToggle={fullscreen.toggle} />
        </div>
      ) : (
        <>
          <PageHeader
            title="Temporizador"
            description="Cronómetro de escenario para cada grupo. Solo marca el tiempo de presentación: no afecta la votación."
            icon={<Timer className="h-6 w-6" aria-hidden="true" />}
            actions={<FullscreenToggle active={false} supported={fullscreen.supported} onToggle={fullscreen.toggle} />}
          />
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <EventPicker id="voting-timer-event" events={list} value={eventId} onChange={setEventId} disabled={events.isLoading} />
            <div className="space-y-1.5 sm:min-w-[18rem]">
              <Label htmlFor="voting-timer-group">Grupo</Label>
              <Select value={optionId === null ? "" : String(optionId)} onValueChange={(v) => setOptionId(Number(v))} disabled={groups.length === 0}>
                <SelectTrigger id="voting-timer-group">
                  <SelectValue placeholder={eventId === null ? "Primero elija un evento" : "No hay grupos con tiempo de presentación"} />
                </SelectTrigger>
                <SelectContent>
                  {groups.map((g) => (
                    <SelectItem key={g.optionId} value={String(g.optionId)}>
                      {g.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {events.isError && <p role="alert" className="alert-error text-sm">{parseApiError(events.error, "No se pudieron cargar los eventos.")}</p>}
          {detail.isError && <p role="alert" className="alert-error text-sm">{parseApiError(detail.error, "No se pudieron cargar los grupos del evento.")}</p>}
          {eventId !== null && !detail.isLoading && !detail.isError && groups.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Ninguna opción de este evento tiene «tiempo de presentación». Configúrelo en el detalle del evento.
            </p>
          )}
        </>
      )}

      <section className="flex flex-1 flex-col items-center justify-center gap-4 py-6 text-center sm:gap-6">
        <p className="break-words text-xl font-semibold sm:text-4xl">{selected ? selected.label : "Sin grupo seleccionado"}</p>
        <CountdownClock seconds={timer.seconds} size="xl" />
        <p aria-live="polite" className="min-h-6 text-lg font-medium">
          {timer.finished && selected ? "Tiempo cumplido" : ""}
        </p>
        <ActionBar className="justify-center" stackOnMobile={false}>
          {timer.running ? (
            <Button onClick={timer.pause}>
              <Pause aria-hidden="true" /> Pausar
            </Button>
          ) : (
            <Button onClick={timer.start} disabled={disabled || timer.finished}>
              <Play aria-hidden="true" /> Iniciar
            </Button>
          )}
          <Button variant="outline" onClick={timer.reset} disabled={disabled}>
            <RotateCcw aria-hidden="true" /> Reiniciar
          </Button>
          <Button variant="outline" onClick={() => timer.addSeconds(EXTRA_SECONDS)} disabled={disabled}>
            <Plus aria-hidden="true" /> {EXTRA_SECONDS} s
          </Button>
        </ActionBar>
      </section>
    </div>
  );
}
