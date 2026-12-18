import { useState } from "react";
import { Loader2 } from "lucide-react";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { useResults } from "@/features/voting/hooks";
import type { ResultsScope } from "@/features/voting/types";
import { ResultsPresentation } from "@/components/voting/ResultsPresentation";

interface EventResultsPresentationProps {
  eventId: number;
  scope: ResultsScope;
  onExit: () => void;
  exitLabel?: string;
  /** Mostrar los resultados de inmediato (p. ej. desde el Proyector, al terminar el conteo). */
  startRevealed?: boolean;
}

/** Presentación de resultados de un evento con su propia consulta en vivo (cada 3 s). La usan Resultados y Proyector. */
export function EventResultsPresentation({ eventId, scope, onExit, exitLabel, startRevealed = false }: EventResultsPresentationProps) {
  const [slide, setSlide] = useState(0);
  const results = useResults(eventId, scope, true);
  const data = results.data ?? null;

  if (results.isError) {
    return (
      <p role="alert" className="alert-error text-sm">
        {parseApiError(results.error, "No se pudieron cargar los resultados.")}
      </p>
    );
  }
  if (!data) {
    return (
      <p className="flex items-center justify-center gap-2 text-lg text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Cargando resultados…
      </p>
    );
  }
  return (
    <ResultsPresentation
      eventName={data.name}
      isTest={scope === "test"}
      updatedAt={data.generatedAt}
      questions={data.questions}
      windows={data.windows}
      totalSubmissions={data.totalSubmissions}
      syncKey={results.dataUpdatedAt}
      index={slide}
      onIndexChange={setSlide}
      onExit={onExit}
      exitLabel={exitLabel}
      startRevealed={startRevealed}
    />
  );
}
