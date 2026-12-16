import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { FormGrid } from "@/components/ui/form-grid";
import { ActionBar } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { useSaveQuestion } from "@/features/voting/hooks";
import {
  emptyQuestionForm,
  isChoiceType,
  questionFormSchema,
  toQuestionSave,
  type QuestionFormValues,
} from "@/features/voting/schemas";
import { QUESTION_TYPE_LABEL, QUESTION_TYPE_OPTION_LABEL, SCORE_METHOD_LABEL, VALUE_FORMAT_LABEL } from "@/features/voting/labels";
import type { QuestionType, ScoreMethod, ValueFormat, VotingQuestion } from "@/features/voting/types";

interface QuestionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: number;
  /** Pregunta a editar; null para crear una nueva. */
  question: VotingQuestion | null;
  /** Hay envíos reales: no se cambia tipo, "no repetible" ni rangos. */
  locked: boolean;
}

const NONE = "none";
const QUESTION_TYPES = Object.keys(QUESTION_TYPE_LABEL) as QuestionType[];

const valuesFrom = (q: VotingQuestion): QuestionFormValues => ({
  text: q.text,
  helpText: q.helpText ?? "",
  questionType: q.questionType,
  isRequired: q.isRequired,
  isUnique: q.isUnique,
  isParticipantData: q.isParticipantData,
  valueFormat: q.valueFormat ?? "",
  minSelections: String(q.minSelections),
  maxSelections: String(q.maxSelections),
  maxLength: q.maxLength === null ? "" : String(q.maxLength),
  minValue: q.minValue === null ? "" : String(q.minValue),
  maxValue: q.maxValue === null ? "" : String(q.maxValue),
  decimalPlaces: q.decimalPlaces === null ? "" : String(q.decimalPlaces),
  weightPercent: q.weightPercent === null ? "" : String(q.weightPercent),
  scoreMethod: q.scoreMethod ?? "",
});

/** Crear o editar una pregunta. Solo se muestran los campos que aplican al tipo elegido. */
export function QuestionFormDialog({ open, onOpenChange, eventId, question, locked }: QuestionFormDialogProps) {
  const { toast } = useToast();
  const isEdit = question !== null;
  const [serverError, setServerError] = useState<string | null>(null);
  const save = useSaveQuestion(eventId);

  const form = useForm<QuestionFormValues>({ resolver: zodResolver(questionFormSchema), defaultValues: emptyQuestionForm() });
  const type = useWatch({ control: form.control, name: "questionType" });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    form.reset(question ? valuesFrom(question) : emptyQuestionForm());
  }, [open, question, form]);

  const busy = save.isPending;
  const frozen = isEdit && locked;
  const answersFrozen = frozen || (isEdit && question.hasAnswers);
  const hasOptions = isEdit && question.options.length > 0;
  const swappableChoice = hasOptions && (question.questionType === "SingleChoice" || question.questionType === "MultipleChoice");
  const typeFrozen = answersFrozen || (hasOptions && !swappableChoice);
  const isTypeLocked = (t: QuestionType) => swappableChoice && t !== "SingleChoice" && t !== "MultipleChoice";
  const isChoice = isChoiceType(type);
  const isNumeric = type === "Integer" || type === "Decimal";

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    save.mutate(
      { questionId: question?.questionId ?? null, data: toQuestionSave(values) },
      {
        onSuccess: () => {
          toast({ title: isEdit ? "Pregunta actualizada" : "Pregunta creada" });
          onOpenChange(false);
        },
        onError: (error) => setServerError(parseApiError(error, "No se pudo guardar la pregunta.")),
      }
    );
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar pregunta" : "Nueva pregunta"}</DialogTitle>
          <DialogDescription>El formulario muestra solo los campos del tipo de pregunta elegido.</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form id="voting-question-form" onSubmit={onSubmit} noValidate className="min-w-0 space-y-4">
            {frozen && <p className="alert-info text-sm">Hay envíos reales: no se puede cambiar el tipo, «no repetible» ni los rangos.</p>}

            <FormField
              control={form.control}
              name="text"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>Enunciado</FormLabel>
                  <FormControl>
                    <Textarea {...field} rows={2} maxLength={500} disabled={busy} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="helpText"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Texto de ayuda</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={500} disabled={busy} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormGrid columns={2}>
              <FormField
                control={form.control}
                name="questionType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>Tipo de pregunta</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={busy || typeFrozen}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {QUESTION_TYPES.map((t) => (
                          <SelectItem key={t} value={t} disabled={isTypeLocked(t)}>
                            {QUESTION_TYPE_OPTION_LABEL[t]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {hasOptions && !answersFrozen && (
                      <FormDescription>
                        {swappableChoice
                          ? "Con opciones cargadas solo se puede alternar entre Opción única y Selección múltiple; las opciones se conservan."
                          : "Una pregunta con opciones no puede cambiar de tipo: borre primero las opciones."}
                      </FormDescription>
                    )}
                    {type === "YesNo" && <FormDescription>Las opciones «Sí» y «No» se crean solas y no se editan.</FormDescription>}
                    <FormMessage />
                  </FormItem>
                )}
              />

              {type === "MultipleChoice" && (
                <>
                  <FormField
                    control={form.control}
                    name="minSelections"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>Mínimo de selecciones</FormLabel>
                        <FormControl>
                          <Input {...field} inputMode="numeric" disabled={busy} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="maxSelections"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>Máximo de selecciones</FormLabel>
                        <FormControl>
                          <Input {...field} inputMode="numeric" disabled={busy} />
                        </FormControl>
                        <FormDescription>Al menos 2 y no más que las opciones activas.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}

              {type === "Text" && (
                <>
                  <FormField
                    control={form.control}
                    name="maxLength"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>Longitud máxima</FormLabel>
                        <FormControl>
                          <Input {...field} inputMode="numeric" disabled={busy} />
                        </FormControl>
                        <FormDescription>Entre 1 y 2000 caracteres.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="valueFormat"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Formato esperado</FormLabel>
                        <Select
                          value={field.value === "" ? NONE : field.value}
                          onValueChange={(v) => field.onChange(v === NONE ? "" : (v as ValueFormat))}
                          disabled={busy}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={NONE}>Texto libre</SelectItem>
                            {(Object.keys(VALUE_FORMAT_LABEL) as ValueFormat[]).map((f) => (
                              <SelectItem key={f} value={f}>
                                {VALUE_FORMAT_LABEL[f]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}

              {isNumeric && (
                <>
                  <FormField
                    control={form.control}
                    name="minValue"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Valor mínimo</FormLabel>
                        <FormControl>
                          <Input {...field} inputMode="decimal" disabled={busy || frozen} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="maxValue"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Valor máximo</FormLabel>
                        <FormControl>
                          <Input {...field} inputMode="decimal" disabled={busy || frozen} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}

              {type === "Decimal" && (
                <FormField
                  control={form.control}
                  name="decimalPlaces"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required>Decimales permitidos</FormLabel>
                      <FormControl>
                        <Input {...field} inputMode="numeric" disabled={busy || frozen} />
                      </FormControl>
                      <FormDescription>Entre 1 y 4.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </FormGrid>

            {isChoice && (
              <div className="space-y-3 rounded-md border border-border p-3">
                <p className="text-sm font-medium">Puntaje (opcional)</p>
                <FormGrid columns={2}>
                  <FormField
                    control={form.control}
                    name="weightPercent"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Peso (%)</FormLabel>
                        <FormControl>
                          <Input {...field} inputMode="decimal" disabled={busy} />
                        </FormControl>
                        <FormDescription>Entre 0 y 100. Va junto con el método.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="scoreMethod"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Método</FormLabel>
                        <Select
                          value={field.value === "" ? NONE : field.value}
                          onValueChange={(v) => field.onChange(v === NONE ? "" : (v as ScoreMethod))}
                          disabled={busy}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={NONE}>Sin puntaje</SelectItem>
                            {(Object.keys(SCORE_METHOD_LABEL) as ScoreMethod[]).map((m) => (
                              <SelectItem key={m} value={m}>
                                {SCORE_METHOD_LABEL[m]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </FormGrid>
              </div>
            )}

            <div className="space-y-3 rounded-md border border-border p-3">
              <p className="text-sm font-medium">Reglas de respuesta</p>
              <FormField
                control={form.control}
                name="isRequired"
                render={({ field }) => (
                  <FormItem className="flex items-center gap-2 space-y-0">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} disabled={busy} />
                    </FormControl>
                    <FormLabel className="font-normal">Respuesta obligatoria</FormLabel>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="isUnique"
                render={({ field }) => (
                  <FormItem className="flex items-start gap-2 space-y-0">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} disabled={busy || frozen} />
                    </FormControl>
                    <div className="space-y-1">
                      <FormLabel className="font-normal">No repetible</FormLabel>
                      <FormDescription>Cada valor u opción solo puede registrarse una vez (cupos).</FormDescription>
                    </div>
                  </FormItem>
                )}
              />
              {(type === "Text" || type === "Integer" || type === "Decimal") && (
                <FormField
                  control={form.control}
                  name="isParticipantData"
                  render={({ field }) => (
                    <FormItem className="flex items-start gap-2 space-y-0">
                      <FormControl>
                        <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} disabled={busy} />
                      </FormControl>
                      <div className="space-y-1">
                        <FormLabel className="font-normal">Dato del participante</FormLabel>
                        <FormDescription>
                          Cédula, nombre, correo…: se lista en Participantes, nunca junto a la opción votada.
                        </FormDescription>
                      </div>
                    </FormItem>
                  )}
                />
              )}
            </div>

            {serverError && (
              <p role="alert" className="alert-error text-sm">
                {serverError}
              </p>
            )}
          </form>
        </Form>

        <DialogFooter>
          <ActionBar className="sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button type="submit" form="voting-question-form" disabled={busy}>
              {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
              Guardar
            </Button>
          </ActionBar>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
