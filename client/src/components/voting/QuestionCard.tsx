import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ActionIconButton } from "@/components/ui/action-icon-button";
import { RowAction } from "@/components/ui/row-action";
import { StatusBadge } from "@/components/ui/status-badge";
import { SCORE_METHOD_LABEL, QUESTION_TYPE_LABEL, VALUE_FORMAT_LABEL } from "@/features/voting/labels";
import { isChoiceType } from "@/features/voting/schemas";
import type { VotingOption, VotingQuestion } from "@/features/voting/types";

interface QuestionCardProps {
  question: VotingQuestion;
  position: number;
  total: number;
  /** El evento está en borrador: se puede editar la configuración. */
  editable: boolean;
  busy: boolean;
  onMove: (direction: -1 | 1) => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddOption: () => void;
  onEditOption: (option: VotingOption) => void;
  onDeleteOption: (option: VotingOption) => void;
}

function rulesSummary(q: VotingQuestion): string[] {
  const rules: string[] = [];
  if (q.questionType === "MultipleChoice") rules.push(`Selecciones: ${q.minSelections} a ${q.maxSelections}`);
  if (q.questionType === "Text") {
    rules.push(`Hasta ${q.maxLength} caracteres`);
    if (q.valueFormat) rules.push(`Formato: ${VALUE_FORMAT_LABEL[q.valueFormat]}`);
  }
  if (q.questionType === "Integer" || q.questionType === "Decimal") {
    if (q.minValue !== null || q.maxValue !== null) rules.push(`Rango: ${q.minValue ?? "—"} a ${q.maxValue ?? "—"}`);
    if (q.questionType === "Decimal") rules.push(`${q.decimalPlaces} decimales`);
  }
  if (q.weightPercent !== null && q.scoreMethod !== null) rules.push(`Peso ${q.weightPercent}% · ${SCORE_METHOD_LABEL[q.scoreMethod]}`);
  return rules;
}

/** Tarjeta de una pregunta con sus opciones, orden con flechas y acciones. */
export function QuestionCard({
  question: q,
  position,
  total,
  editable,
  busy,
  onMove,
  onEdit,
  onDelete,
  onAddOption,
  onEditOption,
  onDeleteOption,
}: QuestionCardProps) {
  const hasOptions = isChoiceType(q.questionType);
  const fixedOptions = q.questionType === "YesNo";
  const rules = rulesSummary(q);

  return (
    <Card>
      <CardContent className="space-y-3 pt-4">
        <div className="flex flex-wrap items-start gap-3">
          <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
            {position}
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="break-words font-semibold leading-snug">{q.text}</p>
            {q.helpText && <p className="break-words text-sm text-muted-foreground">{q.helpText}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="primary">{QUESTION_TYPE_LABEL[q.questionType]}</StatusBadge>
              <StatusBadge tone={q.isRequired ? "info" : "neutral"}>{q.isRequired ? "Obligatoria" : "Opcional"}</StatusBadge>
              {q.isUnique && <StatusBadge tone="warning">No repetible</StatusBadge>}
              {q.isParticipantData && <StatusBadge tone="info">Dato del participante</StatusBadge>}
              {q.hasAnswers && <StatusBadge tone="neutral">Con respuestas</StatusBadge>}
            </div>
            {rules.length > 0 && <p className="break-words text-xs text-muted-foreground">{rules.join(" · ")}</p>}
          </div>
          {editable && (
            <div className="flex flex-wrap items-center gap-1">
              <ActionIconButton icon={ArrowUp} label="Subir pregunta" onClick={() => onMove(-1)} disabled={busy || position === 1} />
              <ActionIconButton icon={ArrowDown} label="Bajar pregunta" onClick={() => onMove(1)} disabled={busy || position === total} />
              <RowAction action="edit" label="Editar pregunta" onClick={onEdit} disabled={busy} />
              <RowAction action="delete" label="Eliminar pregunta" onClick={onDelete} disabled={busy} />
            </div>
          )}
        </div>

        {hasOptions && (
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">Opciones ({q.options.length})</p>
              {editable && !fixedOptions && (
                <Button type="button" size="sm" variant="outline" onClick={onAddOption} disabled={busy}>
                  <Plus aria-hidden="true" /> Agregar opción
                </Button>
              )}
            </div>
            {q.options.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aún no hay opciones. Se necesitan al menos 2 activas para pasar a Listo.</p>
            ) : (
              <ul className="grid gap-2">
                {q.options.map((o) => (
                  <li key={o.optionId} className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2">
                    <span className="w-8 shrink-0 text-sm font-semibold text-muted-foreground">#{o.number}</span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-medium">{o.name}</p>
                      {o.subtitle && <p className="break-words text-xs text-muted-foreground">{o.subtitle}</p>}
                      {o.performanceSeconds !== null && <p className="text-xs text-muted-foreground">Presentación: {o.performanceSeconds} s</p>}
                    </div>
                    {!o.isActive && <StatusBadge tone="neutral">Inactiva</StatusBadge>}
                    {editable && !fixedOptions && (
                      <div className="flex items-center gap-1">
                        <RowAction action="edit" label="Editar opción" onClick={() => onEditOption(o)} disabled={busy} />
                        <RowAction
                          action="delete"
                          label={o.hasAnswers ? "Desactivar opción (tiene respuestas)" : "Eliminar opción"}
                          onClick={() => onDeleteOption(o)}
                          disabled={busy}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
