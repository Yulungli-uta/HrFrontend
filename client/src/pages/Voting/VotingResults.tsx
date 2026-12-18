// Votaciones > Resultados: solo comisión. Totales, resultados por pregunta, rechazos, descarga del acta
// y presentación en pantalla completa (una pregunta por pantalla con la opción ganadora).
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { BarChart3, DoorOpen, FileSpreadsheet, FileText, Loader2, Presentation, ShieldX, Users, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ActionBar, PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { downloadBlob } from "@/lib/api";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { formatDateTime } from "@/lib/clock";
import { useExportResults, useResultEvents, useResults } from "@/features/voting/hooks";
import { rejectReasonLabel } from "@/features/voting/labels";
import type { ExportFormat, ResultsScope } from "@/features/voting/types";
import { EventSearchPicker } from "@/components/voting/EventSearchPicker";
import { ResultQuestionCard } from "@/components/voting/ResultQuestionCard";
import { WindowHistory } from "@/components/voting/WindowHistory";
import { ResultsPresentation } from "@/components/voting/ResultsPresentation";
import { useFullscreen } from "@/features/voting/useFullscreen";

export default function VotingResultsPage() {
  const { toast } = useToast();
  const [eventId, setEventId] = useState<number | null>(null);
  const [scope, setScope] = useState<ResultsScope>("real");
  const fullscreen = useFullscreen<HTMLDivElement>();
  // La presentación se abre siempre; la pantalla completa se intenta encima. Si el navegador no la admite
  // (p. ej. iPhone) o la rechaza, la presentación ocupa la página igual.
  const [presenting, setPresenting] = useState(false);
  const [slide, setSlide] = useState(0);
  // Al salir de pantalla completa con Esc se cierra también la presentación.
  const wasFullscreen = useRef(false);
  useEffect(() => {
    if (wasFullscreen.current && !fullscreen.active) setPresenting(false);
    wasFullscreen.current = fullscreen.active;
  }, [fullscreen.active]);

  const events = useResultEvents();
  const list = events.data ?? [];
  useEffect(() => {
    if (eventId === null && list.length === 1) setEventId(list[0].eventId);
  }, [eventId, list]);

  const results = useResults(eventId, scope, presenting);
  const data = results.data ?? null;
  const exporter = useExportResults();

  const totalRejected = data?.rejectedByReason.reduce((sum, r) => sum + r.count, 0) ?? 0;

  const download = (format: ExportFormat) => {
    if (eventId === null) return;
    exporter.mutate(
      { eventId, scope, format },
      {
        onSuccess: ({ blob }) => downloadBlob(blob, `acta-votacion-${eventId}-${scope === "real" ? "real" : "prueba"}.${format}`),
        onError: (error) =>
          toast({ title: "No se pudo descargar el acta", description: parseApiError(error, "Intente de nuevo más tarde."), variant: "destructive" }),
      }
    );
  };

  const startPresentation = () => {
    setSlide(0);
    setPresenting(true);
    if (fullscreen.supported && !fullscreen.active) void fullscreen.toggle();
  };
  const exitPresentation = () => {
    setPresenting(false);
    if (fullscreen.active) void fullscreen.toggle();
  };

  if (presenting && data) {
    return (
      <div ref={fullscreen.ref} className="flex min-h-dvh flex-col overflow-y-auto bg-background p-4 sm:p-10">
        <ResultsPresentation
          eventName={data.name}
          isTest={scope === "test"}
          updatedAt={data.generatedAt}
          windows={data.windows}
          totalSubmissions={data.totalSubmissions}
          syncKey={results.dataUpdatedAt}
          questions={data.questions}
          index={slide}
          onIndexChange={setSlide}
          onExit={exitPresentation}
        />
      </div>
    );
  }

  return (
    <div ref={fullscreen.ref} className="container mx-auto space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Resultados"
        description="Conteo y puntaje por pregunta. Solo la comisión tiene acceso."
        icon={<BarChart3 className="h-6 w-6" aria-hidden="true" />}
      />

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <EventSearchPicker events={list} value={eventId} onChange={setEventId} isLoading={events.isLoading} />
            <div className="space-y-1.5 sm:w-52">
              <Label htmlFor="voting-results-scope">Alcance</Label>
              <Select value={scope} onValueChange={(v) => setScope(v as ResultsScope)}>
                <SelectTrigger id="voting-results-scope">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="real">Votación real</SelectItem>
                  <SelectItem value="test">Votación de prueba</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <ActionBar stackOnMobile={false} className="sm:ml-auto">
              {data && data.questions.length > 0 && (
                <Button onClick={startPresentation}>
                  <Presentation aria-hidden="true" /> Presentar resultados
                </Button>
              )}
              {data?.hasParticipantData && eventId !== null && (
                <Button variant="outline" asChild>
                  <Link href={`/voting/events/${eventId}/participants?scope=${scope}`}>
                    <Users aria-hidden="true" /> Participantes
                  </Link>
                </Button>
              )}
              <Button variant="outline" disabled={eventId === null || exporter.isPending} onClick={() => download("pdf")}>
                {exporter.isPending && exporter.variables?.format === "pdf" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileText aria-hidden="true" />}
                Descargar acta PDF
              </Button>
              <Button variant="outline" disabled={eventId === null || exporter.isPending} onClick={() => download("xlsx")}>
                {exporter.isPending && exporter.variables?.format === "xlsx" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <FileSpreadsheet aria-hidden="true" />}
                Descargar Excel
              </Button>
            </ActionBar>
          </div>
          {events.isError && (
            <p role="alert" className="alert-error text-sm">{parseApiError(events.error, "No se pudieron cargar los eventos.")}</p>
          )}
          {eventId === null && !events.isLoading && !events.isError && (
            <p className="text-sm text-muted-foreground">
              {list.length === 0 ? "Aún no hay eventos con votaciones abiertas." : "Seleccione un evento para ver sus resultados."}
            </p>
          )}
        </CardContent>
      </Card>

      {eventId !== null && results.isLoading && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando resultados…
        </p>
      )}
      {results.isError && (
        <p role="alert" className="alert-error text-sm">{parseApiError(results.error, "No se pudieron cargar los resultados.")}</p>
      )}

      {data && (
        <>
          {scope === "test" && <p role="status" className="alert-warning text-sm">Está viendo resultados de PRUEBA: no son los votos reales.</p>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Envíos válidos" value={data.totalSubmissions} icon={Users} tone="primary" />
            <StatCard label="Envíos rechazados" value={totalRejected} icon={ShieldX} tone={totalRejected > 0 ? "warning" : "success"} />
            <StatCard label="Ventanas de votación" value={data.windows.length} icon={DoorOpen} tone="info" />
            <StatCard label="Preguntas" value={data.questions.length} icon={ListChecks} tone="cat-1" />
          </div>
          <p className="text-xs text-muted-foreground">
            Generado el {formatDateTime(data.generatedAt)}
            {data.windows.some((w) => w.closedAt === null && w.secondsRemaining > 0) ? " · se actualiza cada 3 s mientras la votación esté abierta" : ""}
          </p>

          <div className="grid gap-3">
            {data.questions.map((q) => (
              <ResultQuestionCard key={q.questionId} question={q} />
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Rechazos por motivo</CardTitle>
            </CardHeader>
            <CardContent>
              {data.rejectedByReason.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hubo envíos rechazados.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Motivo</TableHead>
                      <TableHead>Cantidad</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.rejectedByReason.map((r) => (
                      <TableRow key={r.reason}>
                        <TableCell>{rejectReasonLabel(r.reason)}</TableCell>
                        <TableCell>{r.count}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ventanas incluidas</CardTitle>
            </CardHeader>
            <CardContent>
              <WindowHistory windows={data.windows} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
