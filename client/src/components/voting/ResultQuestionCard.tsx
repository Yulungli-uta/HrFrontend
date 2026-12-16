import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { QUESTION_TYPE_LABEL, SCORE_METHOD_LABEL } from "@/features/voting/labels";
import type { ResultQuestion } from "@/features/voting/types";

const formatNumber = (value: number, maximumFractionDigits = 2): string =>
  value.toLocaleString("es-EC", { minimumFractionDigits: 0, maximumFractionDigits });

/** Resultado de una pregunta: tabla ordenada por votos con barra de porcentaje y puntaje, o resumen numérico / de texto. */
export function ResultQuestionCard({ question: q }: { question: ResultQuestion }) {
  const options = [...(q.options ?? [])].sort((a, b) => b.votes - a.votes || a.number - b.number);
  const hasScore = q.weightPercent !== null && q.scoreMethod !== null;

  return (
    <Card>
      <CardHeader className="space-y-2">
        <CardTitle className="break-words text-base">{q.text}</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="primary">{QUESTION_TYPE_LABEL[q.questionType]}</StatusBadge>
          <StatusBadge tone="neutral">{q.answeredCount} respuestas</StatusBadge>
          {hasScore && q.scoreMethod && (
            <StatusBadge tone="info">
              Peso {formatNumber(q.weightPercent ?? 0)}% · {SCORE_METHOD_LABEL[q.scoreMethod]}
            </StatusBadge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {options.length > 0 ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>N.º</TableHead>
                <TableHead>Opción</TableHead>
                <TableHead>Votos</TableHead>
                <TableHead>Porcentaje</TableHead>
                {hasScore && <TableHead>Puntaje</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {options.map((o) => (
                <TableRow key={o.optionId}>
                  <TableCell>{o.number}</TableCell>
                  <TableCell className="break-words">
                    <span className="font-medium">{o.name}</span>
                    {o.subtitle && <span className="block text-xs text-muted-foreground">{o.subtitle}</span>}
                  </TableCell>
                  <TableCell>{o.votes}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Progress value={Math.min(100, Math.max(0, o.percent))} className="h-2 min-w-24 flex-1" aria-label={`${o.name}: ${formatNumber(o.percent)}%`} />
                      <span className="w-14 shrink-0 text-right text-sm tabular-nums">{formatNumber(o.percent)}%</span>
                    </div>
                  </TableCell>
                  {hasScore && <TableCell className="tabular-nums">{o.score === null ? "—" : formatNumber(o.score)}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : q.numeric ? (
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Respuestas</dt>
              <dd className="text-lg font-semibold">{q.numeric.count}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Mínimo</dt>
              <dd className="text-lg font-semibold">{formatNumber(q.numeric.min, 4)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Máximo</dt>
              <dd className="text-lg font-semibold">{formatNumber(q.numeric.max, 4)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Promedio</dt>
              <dd className="text-lg font-semibold">{formatNumber(q.numeric.avg, 4)}</dd>
            </div>
          </dl>
        ) : q.textCount !== null && q.textCount !== undefined ? (
          <p className="text-sm text-muted-foreground">
            {q.textCount} respuestas de texto. Por ser voto secreto solo se muestra la cantidad.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Sin respuestas todavía.</p>
        )}
      </CardContent>
    </Card>
  );
}
