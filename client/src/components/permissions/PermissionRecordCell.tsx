// src/components/permissions/PermissionRecordCell.tsx
// Identifica un registro de la lista de permisos: qué es (Permiso o Solicitud), su número y de qué sistema proviene.
import { StatusBadge } from "@/components/ui/status-badge";

export type RecordSource = "HR" | "OCC_MED";

interface PermissionRecordCellProps {
  /** Tipo de registro: permiso de HR o solicitud del sistema del médico ocupacional aún en trámite. */
  kind: "permission" | "request";
  /** Número del registro (ID del permiso en HR o N° de solicitud en el sistema de origen). */
  id?: number | null;
  /** Sistema del que proviene el registro. */
  source: RecordSource;
  /** N° de la solicitud en el sistema del médico, cuando un permiso de HR fue creado a partir de ella. */
  externalRequestId?: number | null;
}

export const SOURCE_LABELS: Record<RecordSource, string> = {
  HR: "RRHH",
  OCC_MED: "Médico ocupacional",
};

export default function PermissionRecordCell({ kind, id, source, externalRequestId }: PermissionRecordCellProps) {
  const title = kind === "request" ? "Solicitud" : "Permiso";
  return (
    <div className="flex flex-col gap-1">
      <span className="font-medium">
        {title} N° {id ?? "—"}
      </span>
      <span className="flex flex-wrap items-center gap-1">
        <StatusBadge tone={source === "OCC_MED" ? "info" : "neutral"}>Origen: {SOURCE_LABELS[source]}</StatusBadge>
        {kind === "permission" && externalRequestId ? (
          <span className="text-xs text-muted-foreground">Solicitud médica N° {externalRequestId}</span>
        ) : null}
      </span>
    </div>
  );
}
