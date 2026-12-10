// pages/PersonnelActionSignedFiles.tsx
// Acciones de personal que tienen archivo firmado registrado. Al visualizar, el backend lee el PDF del servidor de archivos.
// La pantalla es común con contratos (SignedFilesList); aquí solo va lo propio de acciones.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { StatusBadge, type StatusTone } from "@/components/shared/StatusBadge";
import { SignedFilesList, type SignedFilesColumn, type SignedFilesFilters } from "@/components/documents/SignedFilesList";
import { SignedFileTrackingAPI } from "@/lib/api/services/signedFileTracking";
import { PersonnelActionTypeAPI } from "@/lib/api/services/contracts";
import { unwrapApiResponse } from "@/lib/api/utils/error-handling";
import { formatDate } from "@/lib/clock";
import type { PersonnelActionSignedFile } from "@/types/signedFileTracking";

const STATUS_OPTIONS = [
  { value: "BORRADOR", label: "Borrador" },
  { value: "GENERADO", label: "Generado" },
  { value: "VIGENTE", label: "Vigente" },
  { value: "FINALIZADO", label: "Finalizado" },
  { value: "ANULADO", label: "Anulado" },
];

const STATUS_TONE: Record<string, StatusTone> = {
  VIGENTE: "success",
  FINALIZADO: "primary",
  ANULADO: "destructive",
  GENERADO: "warning",
};

const COLUMNS: SignedFilesColumn<PersonnelActionSignedFile>[] = [
  { header: "N.º de acción", className: "whitespace-nowrap font-mono text-sm", cell: (a) => a.actionNumber ?? "—" },
  {
    header: "Persona",
    className: "",
    cell: (a) => (
      <>
        <div className="font-medium">{a.personName || "—"}</div>
        <div className="text-xs text-muted-foreground">{a.personIdCard ?? ""}</div>
      </>
    ),
  },
  { header: "Departamento", cell: (a) => a.departmentName ?? "—" },
  { header: "Tipo", cell: (a) => a.actionTypeName ?? "—" },
  {
    header: "Estado",
    className: "",
    cell: (a) => (
      <StatusBadge
        label={STATUS_OPTIONS.find((o) => o.value === a.status)?.label ?? a.status ?? "—"}
        tone={STATUS_TONE[a.status ?? ""] ?? "muted"}
      />
    ),
  },
  {
    header: "Vigencia",
    className: "whitespace-nowrap text-sm",
    cell: (a) => `${a.effectiveDate ? formatDate(a.effectiveDate) : "—"}${a.endDate ? ` – ${formatDate(a.endDate)}` : ""}`,
  },
  { header: "Realizada por", cell: (a) => a.elaboratorName || "—" },
];

const fetchPage = async (f: SignedFilesFilters) =>
  unwrapApiResponse(
    await SignedFileTrackingAPI.listActions({
      search: f.search,
      status: f.status,
      actionTypeId: f.typeId ? Number(f.typeId) : undefined,
      departmentId: f.departmentId,
      startDate: f.startDate,
      endDate: f.endDate,
      page: f.page,
      pageSize: f.pageSize,
    })
  );

export default function PersonnelActionSignedFilesPage() {
  const types = useQuery({
    queryKey: ["personnel-action-types", "all"],
    queryFn: async () => unwrapApiResponse(await PersonnelActionTypeAPI.getAll()),
    staleTime: 5 * 60 * 1000,
  });

  const typeOptions = useMemo(
    () => (types.data ?? []).map((t) => ({ value: String(t.personnelActionTypeId), label: t.name })),
    [types.data]
  );

  return (
    <SignedFilesList<PersonnelActionSignedFile>
      title="Acciones con archivo firmado"
      subtitle="Acciones de personal que tienen un archivo firmado registrado"
      emptyTitle="Sin acciones con archivo firmado"
      itemLabel="acciones"
      searchPlaceholder="Cédula, nombre o N.º de acción"
      typeLabel="Tipo de acción"
      typeOptions={typeOptions}
      statusOptions={STATUS_OPTIONS}
      dateLabels={{ from: "Desde", to: "Hasta" }}
      queryKeyBase="personnel-actions"
      fetchPage={fetchPage}
      fetchFile={SignedFileTrackingAPI.actionFile}
      getId={(a) => a.actionId}
      getFileTitle={(a) => a.actionNumber ?? `Acción ${a.actionId}`}
      columns={COLUMNS}
    />
  );
}
