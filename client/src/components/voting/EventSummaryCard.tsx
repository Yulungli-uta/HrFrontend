import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDateTime } from "@/lib/clock";
import { VOTER_MODE_LABEL, formatDuration, formatEventDateTime } from "@/features/voting/labels";
import type { EventDetail } from "@/features/voting/types";
import { VotingStatusBadge } from "./VotingStatusBadge";

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm">{children}</dd>
    </div>
  );
}

/** Datos generales y reglas de participación del evento. */
export function EventSummaryCard({ event: e }: { event: EventDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Resumen del evento</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Item label="Estado">
            <VotingStatusBadge status={e.status} />
          </Item>
          <Item label="Inicio">{formatEventDateTime(e.startsAt)}</Item>
          <Item label="Cierre">{formatEventDateTime(e.endsAt)}</Item>
          <Item label="Lugar">{e.location ?? "—"}</Item>
          <Item label="Duración de cada votación">{formatDuration(e.durationSeconds)}</Item>
          <Item label="Modo de votante">{VOTER_MODE_LABEL[e.voterMode]} · voto secreto</Item>
          <Item label="Código público">
            <span className="font-mono">{e.publicCode}</span>
          </Item>
          <Item label="Límites">
            <span className="flex flex-wrap gap-1">
              <StatusBadge tone="success">Un voto por dispositivo</StatusBadge>
              {e.enforceIpLimit && <StatusBadge tone="info">Un voto por IP</StatusBadge>}
            </span>
          </Item>
          <Item label="Consentimiento">
            {e.requiresConsent ? (
              <span className="flex flex-wrap gap-1">
                <StatusBadge tone="info">Requerido</StatusBadge>
                {e.consentVersion && <StatusBadge tone="neutral">{`Versión ${e.consentVersion}`}</StatusBadge>}
                {e.consentText && <StatusBadge tone="neutral">Con texto</StatusBadge>}
                {e.consentDocument && <StatusBadge tone="neutral">{`PDF: ${e.consentDocument.fileName}`}</StatusBadge>}
              </span>
            ) : (
              "No requerido"
            )}
          </Item>
          <Item label="Retención de datos">{e.dataRetentionDays === null ? "Sin definir" : `${e.dataRetentionDays} días`}</Item>
          {e.description && (
            <div className="min-w-0 sm:col-span-2 lg:col-span-3">
              <dt className="text-xs font-medium text-muted-foreground">Descripción</dt>
              <dd className="break-words text-sm">{e.description}</dd>
            </div>
          )}
          <Item label="Creado">
            {formatDateTime(e.createdAt)} · {e.createdBy}
          </Item>
          {e.updatedAt && (
            <Item label="Última modificación">
              {formatDateTime(e.updatedAt)} · {e.updatedBy ?? "—"}
            </Item>
          )}
        </dl>
      </CardContent>
    </Card>
  );
}
