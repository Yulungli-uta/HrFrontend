import { useEffect, useRef, useState } from "react";
import { BarChart3, ChevronLeft, ChevronRight, Eye, EyeOff, ListOrdered, Minimize, PieChart, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatTime } from "@/lib/clock";
import { cn } from "@/lib/utils";
import type { ResultOption, ResultQuestion, VotingWindow } from "@/features/voting/types";
import { useServerCountdown } from "@/features/voting/countdown";
import { LiveVotingPanel, type VoteSample } from "@/components/voting/LiveVotingPanel";
import { ResultOptionsChart } from "@/components/voting/ResultOptionsChart";

const formatNumber = (value: number, maximumFractionDigits = 2): string =>
  value.toLocaleString("es-EC", { minimumFractionDigits: 0, maximumFractionDigits });

type ViewKind = "ranking" | "bars" | "pie";

const VIEWS: { kind: ViewKind; label: string; icon: typeof BarChart3 }[] = [
  { kind: "bars", label: "Barras", icon: BarChart3 },
  { kind: "pie", label: "Pastel", icon: PieChart },
  { kind: "ranking", label: "Ranking", icon: ListOrdered },
];

/** El pastel solo tiene sentido si cada persona elige una opción (las porciones suman 100%). */
const pieAllowed = (q: ResultQuestion) => q.questionType === "SingleChoice" || q.questionType === "YesNo";

interface ResultsPresentationProps {
  eventName: string;
  isTest: boolean;
  /** Hora en que el servidor generó los resultados (se refresca cada 3 s durante la presentación). */
  updatedAt: string;
  questions: ResultQuestion[];
  /** Ventanas de votación del alcance (real o prueba): de aquí sale la ventana abierta y su tiempo restante. */
  windows: VotingWindow[];
  totalSubmissions: number;
  /** Cambia con cada respuesta del servidor (dataUpdatedAt): sincroniza el cronómetro y la curva de votos. */
  syncKey: number;
  index: number;
  onIndexChange: (index: number) => void;
  onExit: () => void;
  /** Texto del botón de salida (por defecto "Salir de la presentación"). */
  exitLabel?: string;
  /** Empieza con los resultados visibles (sin pedir "Revelar resultados"). */
  startRevealed?: boolean;
}

/** Opciones ordenadas por votos y las ganadoras (más de una si hay empate; ninguna si nadie votó). */
function rankOptions(question: ResultQuestion): { ranked: ResultOption[]; winners: ResultOption[] } {
  const ranked = [...(question.options ?? [])].sort((a, b) => b.votes - a.votes || a.number - b.number);
  const top = ranked[0]?.votes ?? 0;
  const winners = top > 0 ? ranked.filter((o) => o.votes === top) : [];
  return { ranked, winners };
}

const MAX_SAMPLES = 600;

/**
 * Presentación de resultados para proyectar, en dos fases:
 * 1) votación abierta: cronómetro, votos recibidos y curva de participación, sin decir quién va ganando
 *    (salvo que la comisión active "Mostrar conteo por grupo");
 * 2) votación cerrada: la comisión pulsa "Revelar resultados" y se ve una pregunta por pantalla con la ganadora.
 * Se navega entre preguntas con los botones o con las flechas del teclado.
 */
export function ResultsPresentation({
  eventName, isTest, updatedAt, questions, windows, totalSubmissions, syncKey, index, onIndexChange, onExit,
  exitLabel = "Salir de la presentación", startRevealed = false,
}: ResultsPresentationProps) {
  const total = questions.length;
  const current = Math.min(Math.max(index, 0), Math.max(total - 1, 0));
  const question = questions[current];
  const hasPrev = current > 0;
  const hasNext = current < total - 1;
  const [view, setView] = useState<ViewKind>("bars");

  // Fase de la votación con la hora del servidor (secondsRemaining), nunca con el reloj del equipo.
  const openWindow = windows.find((w) => w.closedAt === null && w.secondsRemaining > 0) ?? null;
  const remaining = useServerCountdown(openWindow ? openWindow.secondsRemaining : null, syncKey);
  const isVoting = openWindow !== null && (remaining ?? 0) > 0;
  const latestWindowId = windows.reduce((max, w) => Math.max(max, w.windowId), 0);

  const [revealed, setRevealed] = useState(startRevealed);
  const [showLive, setShowLive] = useState(false);
  const [samples, setSamples] = useState<VoteSample[]>([]);
  const startedAt = useRef(performance.now());

  // Cada ventana nueva (después de abrir la presentación) vuelve a ocultar los resultados y reinicia la curva.
  const lastWindowRef = useRef(latestWindowId);
  useEffect(() => {
    if (lastWindowRef.current === latestWindowId) return;
    lastWindowRef.current = latestWindowId;
    setRevealed(false);
    setSamples([]);
    startedAt.current = performance.now();
  }, [latestWindowId]);

  useEffect(() => {
    const second = Math.round((performance.now() - startedAt.current) / 1000);
    setSamples((prev) => [...prev, { second, total: totalSubmissions }].slice(-MAX_SAMPLES));
  }, [syncKey, totalSubmissions]);

  const resultsVisible = isVoting ? showLive : revealed;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown"].includes(e.key) && hasNext) {
        e.preventDefault();
        onIndexChange(current + 1);
      } else if (["ArrowLeft", "PageUp"].includes(e.key) && hasPrev) {
        e.preventDefault();
        onIndexChange(current - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, hasNext, hasPrev, onIndexChange]);

  if (!question) {
    return <p className="text-center text-2xl text-muted-foreground">Este evento no tiene preguntas.</p>;
  }

  const { ranked, winners } = rankOptions(question);
  const winnerIds = new Set(winners.map((w) => w.optionId));
  const hasScore = question.weightPercent !== null && question.scoreMethod !== null;
  const canPie = pieAllowed(question);
  const effectiveView: ViewKind = view === "pie" && !canPie ? "bars" : view;
  const hasOptions = !!question.options && question.options.length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 sm:gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="break-words text-base text-muted-foreground sm:text-xl">{eventName}</p>
          <p className="text-sm font-medium text-primary sm:text-lg">
            {resultsVisible ? `Pregunta ${current + 1} de ${total}` : isVoting ? "Votación en curso" : windows.length > 0 ? "Votación cerrada" : "Votación sin abrir"}
            <span className="ml-3 text-xs font-normal text-muted-foreground sm:text-sm">
              Actualizado a las {formatTime(updatedAt)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isTest && <StatusBadge tone="warning">RESULTADOS DE PRUEBA</StatusBadge>}
          {isVoting && (
            <Button type="button" variant="outline" aria-pressed={showLive} onClick={() => setShowLive((v) => !v)}>
              {showLive ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              {showLive ? "Ocultar conteo por grupo" : "Mostrar conteo por grupo"}
            </Button>
          )}
          {resultsVisible && hasOptions && (
            <div className="flex flex-wrap items-center gap-1 rounded-md border border-border p-1" role="group" aria-label="Forma de mostrar los resultados">
              {VIEWS.map(({ kind, label, icon: Icon }) => (
                <Button
                  key={kind}
                  type="button"
                  size="sm"
                  variant={effectiveView === kind ? "default" : "ghost"}
                  aria-pressed={effectiveView === kind}
                  disabled={kind === "pie" && !canPie}
                  title={kind === "pie" && !canPie ? "En selección múltiple cada persona elige varias opciones: las porciones no suman 100%." : undefined}
                  onClick={() => setView(kind)}
                >
                  <Icon aria-hidden="true" /> {label}
                </Button>
              ))}
            </div>
          )}
          <Button type="button" variant="outline" onClick={onExit}>
            <Minimize aria-hidden="true" /> {exitLabel}
          </Button>
        </div>
      </header>

      {(isVoting || !revealed) && (
        <LiveVotingPanel remaining={isVoting ? remaining : 0} totalVotes={totalSubmissions} samples={samples} showsLiveResults={isVoting && showLive} hasOpened={windows.length > 0} />
      )}

      {!isVoting && !revealed && (
        <div className="flex justify-center">
          <Button type="button" size="lg" className="h-auto px-8 py-4 text-xl sm:text-2xl" onClick={() => setRevealed(true)}>
            <Eye className="h-6 w-6" aria-hidden="true" /> Revelar resultados
          </Button>
        </div>
      )}

      {resultsVisible && (
      <>
      <section aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-4 sm:gap-6">
        <h2 className="break-words text-2xl font-bold sm:text-4xl">{question.text}</h2>

        {question.options && question.options.length > 0 ? (
          <>
            {winners.length === 0 ? (
              <p className="rounded-lg border border-border bg-card p-6 text-center text-2xl font-semibold text-muted-foreground sm:text-4xl">
                Sin votos registrados
              </p>
            ) : effectiveView !== "ranking" ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border-2 border-success bg-success/10 px-4 py-3 sm:px-6">
                <Trophy className="h-6 w-6 shrink-0 text-success sm:h-8 sm:w-8" aria-hidden="true" />
                <p className="text-base font-semibold uppercase tracking-wide text-success sm:text-xl">
                  {winners.length > 1 ? "Empate" : "Gana"}
                </p>
                <p className="min-w-0 break-words text-2xl font-bold sm:text-4xl">{winners.map((w) => w.name).join(" · ")}</p>
                <p className="text-xl tabular-nums text-muted-foreground sm:text-3xl">
                  {formatNumber(winners[0].percent)}% · {winners[0].votes} {winners[0].votes === 1 ? "voto" : "votos"}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border-2 border-success bg-success/10 p-4 sm:p-6">
                <p className="flex items-center gap-2 text-base font-semibold uppercase tracking-wide text-success sm:text-xl">
                  <Trophy className="h-5 w-5 sm:h-7 sm:w-7" aria-hidden="true" />
                  {winners.length > 1 ? `Empate entre ${winners.length} opciones` : "Opción ganadora"}
                </p>
                <div className="mt-2 space-y-3">
                  {winners.map((w) => (
                    <div key={w.optionId} className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
                      <div className="min-w-0">
                        <p className={cn("break-words font-bold", winners.length === 1 ? "text-3xl sm:text-6xl" : "text-2xl sm:text-4xl")}>{w.name}</p>
                        {w.subtitle && <p className="break-words text-base text-muted-foreground sm:text-2xl">{w.subtitle}</p>}
                      </div>
                      <div className="shrink-0 sm:text-right">
                        <p className="text-3xl font-bold tabular-nums sm:text-5xl">{formatNumber(w.percent)}%</p>
                        <p className="text-base text-muted-foreground sm:text-xl">
                          {w.votes} {w.votes === 1 ? "voto" : "votos"}
                          {hasScore && w.score !== null ? ` · ${formatNumber(w.score)} puntos` : ""}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {effectiveView !== "ranking" ? (
              <ResultOptionsChart kind={effectiveView} ranked={ranked} winnerIds={winnerIds} />
            ) : (
            <ol className="space-y-3">
              {ranked.map((o, i) => {
                const isWinner = winnerIds.has(o.optionId);
                return (
                  <li key={o.optionId} className={cn("rounded-md border border-border bg-card p-3", isWinner && "border-success")}>
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                      <p className="min-w-0 break-words text-lg font-medium sm:text-2xl">
                        <span className="mr-2 text-muted-foreground tabular-nums">{i + 1}.</span>
                        {o.name}
                        {o.subtitle && <span className="ml-2 text-sm text-muted-foreground sm:text-lg">{o.subtitle}</span>}
                      </p>
                      <p className="shrink-0 text-lg tabular-nums sm:text-2xl">
                        <span className="font-semibold">{formatNumber(o.percent)}%</span>
                        <span className="ml-2 text-muted-foreground">({o.votes})</span>
                      </p>
                    </div>
                    <Progress
                      value={Math.min(100, Math.max(0, o.percent))}
                      className="mt-2 h-3 sm:h-4"
                      aria-label={`${o.name}: ${formatNumber(o.percent)}%`}
                    />
                  </li>
                );
              })}
            </ol>
            )}
            {view === "pie" && !canPie && (
              <p className="text-sm text-muted-foreground sm:text-lg">
                Esta pregunta es de selección múltiple: se muestra en barras porque las porciones de un pastel no sumarían 100%.
              </p>
            )}
            <p className="pb-4 text-sm text-muted-foreground sm:text-lg">{question.answeredCount} respuestas a esta pregunta.</p>
          </>
        ) : question.numeric ? (
          <div className="rounded-lg border border-border bg-card p-6 text-center">
            <p className="text-base text-muted-foreground sm:text-xl">Promedio de {question.numeric.count} respuestas</p>
            <p className="text-5xl font-bold tabular-nums sm:text-7xl">{formatNumber(question.numeric.avg, 4)}</p>
            <p className="mt-2 text-base text-muted-foreground sm:text-xl">
              Mínimo {formatNumber(question.numeric.min, 4)} · Máximo {formatNumber(question.numeric.max, 4)}
            </p>
          </div>
        ) : (
          <p className="rounded-lg border border-border bg-card p-6 text-center text-xl text-muted-foreground sm:text-3xl">
            {question.textCount ? `${question.textCount} respuestas de texto (voto secreto: solo se muestra la cantidad).` : "Sin respuestas todavía."}
          </p>
        )}
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" size="lg" onClick={() => onIndexChange(current - 1)} disabled={!hasPrev}>
          <ChevronLeft aria-hidden="true" /> Anterior
        </Button>
        <div className="flex flex-wrap items-center justify-center gap-1.5" role="tablist" aria-label="Preguntas">
          {questions.map((q, i) => (
            <button
              key={q.questionId}
              type="button"
              role="tab"
              aria-selected={i === current}
              aria-label={`Ir a la pregunta ${i + 1}`}
              onClick={() => onIndexChange(i)}
              className={cn("h-3 w-3 rounded-full bg-muted-foreground/40", i === current && "bg-primary")}
            />
          ))}
        </div>
        <Button type="button" size="lg" onClick={() => onIndexChange(current + 1)} disabled={!hasNext}>
          Siguiente <ChevronRight aria-hidden="true" />
        </Button>
      </footer>
      </>
      )}
    </div>
  );
}
