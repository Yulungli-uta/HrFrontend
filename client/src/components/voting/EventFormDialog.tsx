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
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { useSaveEvent, useVotingEvent } from "@/features/voting/hooks";
import { emptyEventForm, eventFormSchema, splitDuration, toEventSave, type EventFormValues } from "@/features/voting/schemas";
import type { EventDetail } from "@/features/voting/types";
import { ConsentDocumentField } from "./ConsentDocumentField";

interface EventFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Evento a editar; null para crear uno nuevo. */
  eventId: number | null;
  onSaved?: (event: EventDetail) => void;
}

const toInputDateTime = (value: string): string => value.slice(0, 16);

const valuesFrom = (e: EventDetail): EventFormValues => ({
  name: e.name,
  description: e.description ?? "",
  location: e.location ?? "",
  startsAt: toInputDateTime(e.startsAt),
  endsAt: toInputDateTime(e.endsAt),
  durationMinutes: String(splitDuration(e.durationSeconds).minutes),
  durationSeconds: String(splitDuration(e.durationSeconds).seconds),
  enforceIpLimit: e.enforceIpLimit,
  requiresConsent: e.requiresConsent,
  consentText: e.consentText ?? "",
  consentVersion: e.consentVersion ?? "",
  dataRetentionDays: e.dataRetentionDays === null ? "" : String(e.dataRetentionDays),
});

/** Crear o editar la configuración general de un evento (solo en borrador). */
export function EventFormDialog({ open, onOpenChange, eventId, onSaved }: EventFormDialogProps) {
  const { toast } = useToast();
  const isEdit = eventId !== null;
  const [serverError, setServerError] = useState<string | null>(null);

  const detail = useVotingEvent(open ? eventId : null);
  const existing = detail.data ?? null;
  const save = useSaveEvent(eventId);

  const form = useForm<EventFormValues>({ resolver: zodResolver(eventFormSchema), defaultValues: emptyEventForm() });

  useEffect(() => {
    if (!open) return;
    setServerError(null);
    if (!isEdit) form.reset(emptyEventForm());
  }, [open, isEdit, form]);

  useEffect(() => {
    if (open && existing) form.reset(valuesFrom(existing));
  }, [open, existing, form]);

  const readOnly = isEdit && existing !== null && existing.status !== "Draft";
  const consentFrozen = existing?.isLocked === true;
  const requiresConsent = form.watch("requiresConsent");
  const busy = save.isPending;
  const loading = isEdit && detail.isLoading;

  const onSubmit = form.handleSubmit((values) => {
    setServerError(null);
    save.mutate(toEventSave(values), {
      onSuccess: (saved) => {
        toast({ title: isEdit ? "Evento actualizado" : "Evento creado" });
        onOpenChange(false);
        onSaved?.(saved);
      },
      onError: (error) => setServerError(parseApiError(error, "No se pudo guardar el evento.")),
    });
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar evento" : "Nuevo evento de votación"}</DialogTitle>
          <DialogDescription>Datos generales y reglas de participación. Los campos con * son obligatorios.</DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando evento…
          </p>
        ) : isEdit && detail.isError ? (
          <p role="alert" className="alert-error text-sm">{parseApiError(detail.error, "No se pudo cargar el evento.")}</p>
        ) : (
          <Form {...form}>
            <form id="voting-event-form" onSubmit={onSubmit} noValidate className="min-w-0 space-y-4">
              {readOnly && (
                <p className="alert-warning text-sm">La configuración solo se edita mientras el evento está en borrador. Vuelva a borrador para modificarla.</p>
              )}
              {consentFrozen && !readOnly && (
                <p className="alert-info text-sm">Hay envíos reales: el consentimiento (requisito, texto, versión y PDF) queda congelado.</p>
              )}

              <fieldset disabled={readOnly || busy} className="min-w-0 space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel required>Nombre</FormLabel>
                      <FormControl>
                        <Input {...field} maxLength={200} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormGrid columns={2}>
                  <FormField
                    control={form.control}
                    name="startsAt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>Inicio del evento</FormLabel>
                        <FormControl>
                          <Input {...field} type="datetime-local" />
                        </FormControl>
                        <FormDescription>Hora de Ecuador. Antes de esta hora no se puede abrir la votación.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="endsAt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel required>Cierre del evento</FormLabel>
                        <FormControl>
                          <Input {...field} type="datetime-local" />
                        </FormControl>
                        <FormDescription>Después de esta hora el QR indica que las votaciones están cerradas.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </FormGrid>

                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Lugar</FormLabel>
                      <FormControl>
                        <Input {...field} maxLength={200} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Descripción</FormLabel>
                      <FormControl>
                        <Textarea {...field} rows={2} maxLength={1000} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormGrid columns={2}>
                  <div className="space-y-2">
                    <p className="text-sm font-medium leading-none">
                      Duración de la votación <span className="text-destructive" aria-hidden="true">*</span>
                    </p>
                    <FormGrid columns={2}>
                      <FormField
                        control={form.control}
                        name="durationMinutes"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-normal text-muted-foreground">Minutos</FormLabel>
                            <FormControl>
                              <Input {...field} inputMode="numeric" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="durationSeconds"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-normal text-muted-foreground">Segundos</FormLabel>
                            <FormControl>
                              <Input {...field} inputMode="numeric" />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </FormGrid>
                    <p className="text-xs text-muted-foreground">
                      Entre 30 s y 24 h. Es el tiempo que queda abierta cada votación; nunca pasa del cierre del evento.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="voting-voter-mode">Modo de votante</Label>
                    <Select value="Anonymous">
                      <SelectTrigger id="voting-voter-mode">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Anonymous">Anónimo</SelectItem>
                        <SelectItem value="Roster" disabled>
                          Padrón — Próximamente
                        </SelectItem>
                        <SelectItem value="Institutional" disabled>
                          Institucional — Próximamente
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Voto secreto y un voto por dispositivo.</p>
                  </div>
                </FormGrid>

                <div className="space-y-3 rounded-md border border-border p-3">
                  <p className="text-sm font-medium">Límites de participación</p>
                  <FormField
                    control={form.control}
                    name="enforceIpLimit"
                    render={({ field }) => (
                      <FormItem className="flex items-start gap-2 space-y-0">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
                        </FormControl>
                        <div className="space-y-1">
                          <FormLabel className="font-normal">Limitar un voto por dirección IP</FormLabel>
                          <FormDescription>Equipos que comparten red pública pueden contar como una sola IP.</FormDescription>
                        </div>
                      </FormItem>
                    )}
                  />
                  <div className="flex items-start gap-2">
                    <Checkbox id="voting-mac-limit" checked={false} disabled aria-describedby="voting-mac-note" />
                    <div className="space-y-1">
                      <Label htmlFor="voting-mac-limit" className="font-normal">
                        Limitar un voto por MAC
                      </Label>
                      <p id="voting-mac-note" className="text-xs text-muted-foreground">
                        Requiere integración con Redes (pendiente).
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 rounded-md border border-border p-3">
                  <p className="text-sm font-medium">Consentimiento</p>
                  <FormField
                    control={form.control}
                    name="requiresConsent"
                    render={({ field }) => (
                      <FormItem className="flex items-start gap-2 space-y-0">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} disabled={consentFrozen} />
                        </FormControl>
                        <div className="space-y-1">
                          <FormLabel className="font-normal">Requiere consentimiento</FormLabel>
                          <FormDescription>
                            El votante debe leer y aceptar el consentimiento (texto y/o PDF) antes de ver el formulario.
                          </FormDescription>
                        </div>
                      </FormItem>
                    )}
                  />
                  {requiresConsent && (
                    <>
                      <FormField
                        control={form.control}
                        name="consentText"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Texto de consentimiento</FormLabel>
                            <FormControl>
                              <Textarea {...field} rows={4} maxLength={2000} disabled={consentFrozen} />
                            </FormControl>
                            <FormDescription>Escriba el texto, cargue el PDF o ambos: al menos uno es obligatorio para pasar a Listo.</FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="consentVersion"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Versión del consentimiento</FormLabel>
                            <FormControl>
                              <Input {...field} maxLength={20} disabled={consentFrozen} />
                            </FormControl>
                            <FormDescription>Obligatoria si hay texto (p. ej. 1.0). Queda registrada con cada voto.</FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <ConsentDocumentField eventId={eventId} document={existing?.consentDocument ?? null} disabled={readOnly || consentFrozen} />
                    </>
                  )}
                </div>

                <FormField
                  control={form.control}
                  name="dataRetentionDays"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Retención de datos (días)</FormLabel>
                      <FormControl>
                        <Input {...field} inputMode="numeric" />
                      </FormControl>
                      <FormDescription>Opcional, entre 1 y 3650.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </fieldset>

              {serverError && (
                <p role="alert" className="alert-error text-sm">
                  {serverError}
                </p>
              )}
            </form>
          </Form>
        )}

        <DialogFooter>
          <ActionBar className="sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button type="submit" form="voting-event-form" disabled={busy || loading || readOnly}>
              {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
              Guardar
            </Button>
          </ActionBar>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
