// Votaciones > Eventos > detalle: configuración, preguntas y opciones, estado, QR y datos de prueba.
import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Eraser, Pencil, Plus, QrCode, RefreshCw, SlidersHorizontal, Users, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/hooks/use-toast";
import { parseApiError } from "@/lib/api/utils/error-handling";
import {
  useChangeEventStatus,
  useDeleteOption,
  useDeleteQuestion,
  useDeleteTestData,
  useEventQr,
  useRegeneratePublicCode,
  useReorderQuestions,
  useVotingEvent,
} from "@/features/voting/hooks";
import { STATUS_TRANSITIONS, formatEventRange, type StatusTransition } from "@/features/voting/labels";
import type { VotingOption, VotingQuestion } from "@/features/voting/types";
import { ConfirmActionDialog } from "@/components/voting/ConfirmActionDialog";
import { EventFormDialog } from "@/components/voting/EventFormDialog";
import { EventQrPanel } from "@/components/voting/EventQrPanel";
import { EventSummaryCard } from "@/components/voting/EventSummaryCard";
import { OptionFormDialog } from "@/components/voting/OptionFormDialog";
import { QuestionCard } from "@/components/voting/QuestionCard";
import { QuestionFormDialog } from "@/components/voting/QuestionFormDialog";

type Pending =
  | { kind: "status"; transition: StatusTransition }
  | { kind: "regenerate" }
  | { kind: "testData" }
  | { kind: "deleteQuestion"; question: VotingQuestion }
  | { kind: "deleteOption"; option: VotingOption };

interface QuestionDialog {
  question: VotingQuestion | null;
}

interface OptionDialog {
  question: VotingQuestion;
  option: VotingOption | null;
}

export default function VotingEventDetailPage({ id }: { id?: string }) {
  const eventId = Number(id);
  const validId = Number.isInteger(eventId) && eventId > 0;
  const { toast } = useToast();

  const query = useVotingEvent(validId ? eventId : null);
  const event = query.data ?? null;
  const qr = useEventQr(validId ? eventId : null, event !== null);

  const changeStatus = useChangeEventStatus(eventId);
  const regenerate = useRegeneratePublicCode(eventId);
  const deleteTestData = useDeleteTestData(eventId);
  const deleteQuestion = useDeleteQuestion(eventId);
  const deleteOption = useDeleteOption(eventId);
  const reorder = useReorderQuestions(eventId);

  const [editOpen, setEditOpen] = useState(false);
  const [questionDialog, setQuestionDialog] = useState<QuestionDialog | null>(null);
  const [optionDialog, setOptionDialog] = useState<OptionDialog | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  const fail = (title: string) => (error: unknown) =>
    toast({ title, description: parseApiError(error, "Intente de nuevo más tarde."), variant: "destructive" });

  if (!validId) {
    return (
      <div className="container mx-auto p-4 sm:p-6">
        <p role="alert" className="alert-error text-sm">El identificador del evento no es válido.</p>
      </div>
    );
  }

  if (query.isLoading) {
    return (
      <div className="container mx-auto space-y-4 p-4 sm:p-6">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (query.isError || !event) {
    return (
      <div className="container mx-auto space-y-4 p-4 sm:p-6">
        <p role="alert" className="alert-error text-sm">{parseApiError(query.error, "No se pudo cargar el evento.")}</p>
        <Button variant="outline" asChild>
          <Link href="/voting/events">
            <ArrowLeft aria-hidden="true" /> Volver a eventos
          </Link>
        </Button>
      </div>
    );
  }

  const editable = event.status === "Draft";
  // Con resultados (reales o de prueba) el evento no vuelve a borrador; el backend lo exige igual
  const hasResults = event.hasRealSubmissions || event.hasTestData;
  const transitions = STATUS_TRANSITIONS[event.status].filter((t) => !(t.to === "Draft" && hasResults));
  const questions = [...event.questions].sort((a, b) => a.displayOrder - b.displayOrder);
  const mutating = changeStatus.isPending || regenerate.isPending || deleteTestData.isPending || deleteQuestion.isPending || deleteOption.isPending || reorder.isPending;

  const move = (index: number, direction: -1 | 1) => {
    const ids = questions.map((q) => q.questionId);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorder.mutate(ids, { onError: fail("No se pudo cambiar el orden") });
  };

  const runPending = () => {
    if (!pending) return;
    const done = () => setPending(null);
    switch (pending.kind) {
      case "status":
        changeStatus.mutate(pending.transition.to, {
          onSuccess: () => toast({ title: "Estado actualizado" }),
          onError: fail("No se pudo cambiar el estado"),
          onSettled: done,
        });
        break;
      case "regenerate":
        regenerate.mutate(undefined, {
          onSuccess: () => toast({ title: "Código público regenerado", description: "El QR y el enlace anteriores dejan de funcionar." }),
          onError: fail("No se pudo regenerar el código"),
          onSettled: done,
        });
        break;
      case "testData":
        deleteTestData.mutate(undefined, {
          onSuccess: (r) =>
            toast({
              title: "Datos de prueba borrados",
              description: `Envíos: ${r.deletedSubmissions} · Ventanas: ${r.deletedWindows} · Rechazos: ${r.deletedRejected}`,
            }),
          onError: fail("No se pudieron borrar los datos de prueba"),
          onSettled: done,
        });
        break;
      case "deleteQuestion":
        deleteQuestion.mutate(pending.question.questionId, {
          onSuccess: () => toast({ title: "Pregunta eliminada" }),
          onError: fail("No se pudo eliminar la pregunta"),
          onSettled: done,
        });
        break;
      case "deleteOption":
        deleteOption.mutate(pending.option.optionId, {
          onSuccess: () => toast({ title: pending.option.hasAnswers ? "Opción desactivada" : "Opción eliminada" }),
          onError: fail("No se pudo eliminar la opción"),
          onSettled: done,
        });
        break;
    }
  };

  const confirmCopy = (() => {
    if (!pending) return { title: "", description: "", label: "" };
    switch (pending.kind) {
      case "status":
        return { title: `${pending.transition.label}?`, description: pending.transition.confirm, label: pending.transition.label };
      case "regenerate":
        return {
          title: "¿Regenerar el código público?",
          description: "El enlace y el QR actuales dejarán de funcionar y habrá que volver a mostrar el nuevo. No es posible con una votación abierta.",
          label: "Regenerar",
        };
      case "testData":
        return {
          title: "¿Borrar los datos de prueba?",
          description: "Se eliminan las ventanas, envíos, respuestas y rechazos de prueba. Los datos reales no se tocan. No es posible con una ventana abierta.",
          label: "Borrar datos de prueba",
        };
      case "deleteQuestion":
        return {
          title: "¿Eliminar la pregunta?",
          description: `Se eliminará «${pending.question.text}» con sus opciones. Solo es posible si no tiene respuestas.`,
          label: "Eliminar",
        };
      case "deleteOption":
        return {
          title: pending.option.hasAnswers ? "¿Desactivar la opción?" : "¿Eliminar la opción?",
          description: pending.option.hasAnswers
            ? `«${pending.option.name}» ya tiene respuestas: se desactivará en lugar de eliminarse.`
            : `Se eliminará «${pending.option.name}».`,
          label: pending.option.hasAnswers ? "Desactivar" : "Eliminar",
        };
    }
  })();

  return (
    <div className="container mx-auto space-y-4 p-4 sm:p-6">
      <PageHeader
        title={event.name}
        description={[formatEventRange(event.startsAt, event.endsAt), event.location].filter(Boolean).join(" · ") || undefined}
        icon={<Vote className="h-6 w-6" aria-hidden="true" />}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/voting/events">
                <ArrowLeft aria-hidden="true" /> Volver
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/voting/events/${event.eventId}/qr`}>
                <QrCode aria-hidden="true" /> Generar QR
              </Link>
            </Button>
            {event.questions.some((q) => q.isParticipantData) && (
              <Button variant="outline" asChild>
                <Link href={`/voting/events/${event.eventId}/participants`}>
                  <Users aria-hidden="true" /> Participantes
                </Link>
              </Button>
            )}
            {event.status === "Ready" && (
              <Button variant="outline" asChild>
                <Link href={`/voting/control/${event.eventId}`}>
                  <SlidersHorizontal aria-hidden="true" /> Ir al control
                </Link>
              </Button>
            )}
            <Button onClick={() => setEditOpen(true)}>
              <Pencil aria-hidden="true" /> Editar evento
            </Button>
          </>
        }
      />

      {event.isLocked && (
        <p role="status" className="alert-warning text-sm">
          Hay envíos reales: no se puede cambiar el tipo de las preguntas, «no repetible», los rangos ni borrar preguntas u opciones con respuestas, y la
          versión del consentimiento queda congelada. El evento no puede volver a borrador.
        </p>
      )}
      {!editable && !event.isLocked && (
        <p role="status" className="alert-info text-sm">
          {event.hasTestData
            ? "La configuración solo se edita en borrador. Hay resultados de prueba: use «Borrar datos de prueba» para poder volver a borrador."
            : "La configuración solo se edita en borrador. Use «Volver a borrador» para modificarla."}
        </p>
      )}
      {event.status === "Draft" && !event.publicUrl && (
        <p role="status" className="alert-warning text-sm">
          No hay URL pública configurada (parámetro VOTING_PUBLIC_BASE_URL vacío): no se podrá pasar a Listo ni generar el QR.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {transitions.map((t) => (
          <Button key={t.to} variant={t.to === "Draft" ? "outline" : "default"} disabled={mutating} onClick={() => setPending({ kind: "status", transition: t })}>
            {t.label}
          </Button>
        ))}
        <Button variant="outline" disabled={mutating} onClick={() => setPending({ kind: "regenerate" })}>
          <RefreshCw aria-hidden="true" /> Regenerar código
        </Button>
        {event.hasTestData && (
          <Button variant="destructive" disabled={mutating} onClick={() => setPending({ kind: "testData" })}>
            <Eraser aria-hidden="true" /> Borrar datos de prueba
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <EventSummaryCard event={event} />
        <EventQrPanel
          publicUrl={event.publicUrl}
          qrSvg={qr.data?.qrSvg ?? null}
          noQrMessage={qr.isError ? parseApiError(qr.error, "No se pudo obtener el QR.") : "Cargando QR…"}
        />
      </div>

      <section className="space-y-3" aria-labelledby="voting-questions-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="voting-questions-title" className="text-lg font-semibold">
            Preguntas ({questions.length})
          </h2>
          {editable && (
            <Button onClick={() => setQuestionDialog({ question: null })} disabled={mutating}>
              <Plus aria-hidden="true" /> Nueva pregunta
            </Button>
          )}
        </div>

        {questions.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {editable ? "Aún no hay preguntas. Agregue la primera con «Nueva pregunta»." : "Este evento no tiene preguntas."}
          </p>
        ) : (
          <div className="grid gap-3">
            {questions.map((q, index) => (
              <QuestionCard
                key={q.questionId}
                question={q}
                position={index + 1}
                total={questions.length}
                editable={editable}
                busy={mutating}
                onMove={(direction) => move(index, direction)}
                onEdit={() => setQuestionDialog({ question: q })}
                onDelete={() => setPending({ kind: "deleteQuestion", question: q })}
                onAddOption={() => setOptionDialog({ question: q, option: null })}
                onEditOption={(option) => setOptionDialog({ question: q, option })}
                onDeleteOption={(option) => setPending({ kind: "deleteOption", option })}
              />
            ))}
          </div>
        )}
      </section>

      <EventFormDialog open={editOpen} onOpenChange={setEditOpen} eventId={eventId} />
      <QuestionFormDialog
        open={questionDialog !== null}
        onOpenChange={(open) => !open && setQuestionDialog(null)}
        eventId={eventId}
        question={questionDialog?.question ?? null}
        locked={event.isLocked}
      />
      {optionDialog && (
        <OptionFormDialog
          open
          onOpenChange={(open) => !open && setOptionDialog(null)}
          eventId={eventId}
          question={questions.find((q) => q.questionId === optionDialog.question.questionId) ?? optionDialog.question}
          option={optionDialog.option}
        />
      )}
      <ConfirmActionDialog
        open={pending !== null}
        title={confirmCopy.title}
        description={confirmCopy.description}
        confirmLabel={confirmCopy.label}
        busy={mutating}
        onConfirm={runPending}
        onCancel={() => setPending(null)}
      />
    </div>
  );
}
