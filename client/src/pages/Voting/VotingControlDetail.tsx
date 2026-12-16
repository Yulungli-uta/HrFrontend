// Votaciones > Control > evento: panel para abrir y cerrar la votación de un evento. No muestra conteos (son exclusivos de la comisión).
import { Link } from "wouter";
import { ArrowLeft, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EventControlPanel } from "@/components/voting/EventControlPanel";

export default function VotingControlDetailPage({ id }: { id?: string }) {
  const eventId = Number(id);
  const validId = Number.isInteger(eventId) && eventId > 0;

  return (
    <div className="container mx-auto space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Control del evento"
        description="Abra y cierre la votación. El conteo de votos lo ve solo la comisión en Resultados."
        icon={<SlidersHorizontal className="h-6 w-6" aria-hidden="true" />}
        actions={
          <Button variant="outline" asChild>
            <Link href="/voting/control">
              <ArrowLeft aria-hidden="true" /> Volver a la lista
            </Link>
          </Button>
        }
      />
      {validId ? (
        <EventControlPanel eventId={eventId} />
      ) : (
        <p role="alert" className="alert-error text-sm">El identificador del evento no es válido.</p>
      )}
    </div>
  );
}
