import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { FormGrid } from "@/components/ui/form-grid";
import { ActionBar } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { useSaveOption } from "@/features/voting/hooks";
import { emptyOptionForm, optionFormSchema, toOptionSave, type OptionFormValues } from "@/features/voting/schemas";
import type { VotingOption, VotingQuestion } from "@/features/voting/types";

interface OptionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: number;
  question: VotingQuestion;
  /** Opción a editar; null para crear una nueva. */
  option: VotingOption | null;
}

const valuesFrom = (o: VotingOption): OptionFormValues => ({
  number: String(o.number),
  name: o.name,
  subtitle: o.subtitle ?? "",
  performanceSeconds: o.performanceSeconds === null ? "" : String(o.performanceSeconds),
  displayOrder: String(o.displayOrder),
  isActive: o.isActive,
});

/** Crear o editar una opción (grupo, candidato, cupo). */
export function OptionFormDialog({ open, onOpenChange, eventId, question, option }: OptionFormDialogProps) {
  const { toast } = useToast();
  const isEdit = option !== null;
  const [serverError, setServerError] = useState<string | null>(null);
  const save = useSaveOption(eventId);
  const form = useForm<OptionFormValues>({ resolver: zodResolver(optionFormSchema), defaultValues: emptyOptionForm(1, 1) });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    if (option) {
      form.reset(valuesFrom(option));
      return;
    }
    const nextNumber = question.options.reduce((max, o) => Math.max(max, o.number), 0) + 1;
    const nextOrder = question.options.reduce((max, o) => Math.max(max, o.displayOrder), 0) + 1;
    form.reset(emptyOptionForm(nextNumber, nextOrder));
  }, [open, option, question, form]);

  const busy = save.isPending;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    save.mutate(
      { questionId: question.questionId, optionId: option?.optionId ?? null, data: toOptionSave(values) },
      {
        onSuccess: () => {
          toast({ title: isEdit ? "Opción actualizada" : "Opción creada" });
          onOpenChange(false);
        },
        onError: (error) => setServerError(parseApiError(error, "No se pudo guardar la opción.")),
      }
    );
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar opción" : "Nueva opción"}</DialogTitle>
          <DialogDescription className="break-words">Pregunta: {question.text}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form id="voting-option-form" onSubmit={onSubmit} noValidate className="min-w-0 space-y-4">
            <FormGrid columns={2}>
              <FormField
                control={form.control}
                name="number"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>Número</FormLabel>
                    <FormControl>
                      <Input {...field} inputMode="numeric" disabled={busy} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="displayOrder"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel required>Orden</FormLabel>
                    <FormControl>
                      <Input {...field} inputMode="numeric" disabled={busy} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </FormGrid>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>Nombre</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={200} disabled={busy} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="subtitle"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Subtítulo</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={200} disabled={busy} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="performanceSeconds"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tiempo de presentación (segundos)</FormLabel>
                  <FormControl>
                    <Input {...field} inputMode="numeric" disabled={busy} />
                  </FormControl>
                  <FormDescription>Opcional, entre 10 y 7200. Lo usa el Temporizador.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2 space-y-0">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} disabled={busy} />
                  </FormControl>
                  <FormLabel className="font-normal">Opción activa</FormLabel>
                </FormItem>
              )}
            />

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
            <Button type="submit" form="voting-option-form" disabled={busy}>
              {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
              Guardar
            </Button>
          </ActionBar>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
