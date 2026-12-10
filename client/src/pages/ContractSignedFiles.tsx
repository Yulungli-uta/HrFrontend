// pages/ContractSignedFiles.tsx
// Contratos que tienen archivo firmado registrado. Al visualizar, el backend lee el PDF del servidor de archivos.
// La pantalla es común con acciones (SignedFilesList); aquí solo va lo propio de contratos.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { StatusBadge, type StatusTone } from "@/components/shared/StatusBadge";
import { SignedFilesList, type SignedFilesColumn, type SignedFilesFilters } from "@/components/documents/SignedFilesList";
import { SignedFileTrackingAPI } from "@/lib/api/services/signedFileTracking";
import { ContractTypeAPI } from "@/lib/api/services/contracts";
import { unwrapApiResponse } from "@/lib/api/utils/error-handling";
import { REF_TYPE_CATEGORIES } from "@/features/refTypeCategories";
import { useRefTypesByCategory } from "@/hooks/useRefTypes";
import { formatDate } from "@/lib/clock";
import type { ContractSignedFile } from "@/types/signedFileTracking";

const STATUS_TONE: Record<string, StatusTone> = {
  VIGENTE: "success",
  FIRMADO_CARGADO: "primary",
  FINALIZADO: "primary",
  ANULADO: "destructive",
  RENUNCIA: "warning",
  VENCIDO: "muted",
};

const statusLabel = (name: string | null) => (name ? name.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : "—");

type ContractTypeItem = { contractTypeId?: number; contractTypeID?: number; id?: number; name?: string };

const COLUMNS: SignedFilesColumn<ContractSignedFile>[] = [
  { header: "N.º de contrato", className: "whitespace-nowrap font-mono text-sm", cell: (c) => c.contractCode ?? "—" },
  {
    header: "Persona",
    className: "",
    cell: (c) => (
      <>
        <div className="font-medium">{c.personName || "—"}</div>
        <div className="text-xs text-muted-foreground">{c.personIdCard ?? ""}</div>
      </>
    ),
  },
  { header: "Departamento", cell: (c) => c.departmentName ?? "—" },
  { header: "Tipo", cell: (c) => c.contractTypeName ?? "—" },
  {
    header: "Estado",
    className: "",
    cell: (c) => <StatusBadge label={statusLabel(c.statusName)} tone={STATUS_TONE[c.statusName ?? ""] ?? "muted"} />,
  },
  { header: "Vigencia", className: "whitespace-nowrap text-sm", cell: (c) => `${formatDate(c.startDate)} – ${formatDate(c.endDate)}` },
  { header: "Realizado por", cell: (c) => c.createdByName || "—" },
];

const fetchPage = async (f: SignedFilesFilters) =>
  unwrapApiResponse(
    await SignedFileTrackingAPI.listContracts({
      search: f.search,
      statusTypeId: f.status ? Number(f.status) : undefined,
      contractTypeId: f.typeId ? Number(f.typeId) : undefined,
      departmentId: f.departmentId,
      startDate: f.startDate,
      endDate: f.endDate,
      page: f.page,
      pageSize: f.pageSize,
    })
  );

export default function ContractSignedFilesPage() {
  const { data: statusTypes } = useRefTypesByCategory(REF_TYPE_CATEGORIES.CONTRACT_STATUS);
  const types = useQuery({
    queryKey: ["contract-types", "all"],
    queryFn: async () => unwrapApiResponse(await ContractTypeAPI.list()) as ContractTypeItem[],
    staleTime: 5 * 60 * 1000,
  });

  const typeOptions = useMemo(
    () =>
      (types.data ?? []).flatMap((t) => {
        const id = t.contractTypeId ?? t.contractTypeID ?? t.id;
        return id == null ? [] : [{ value: String(id), label: t.name ?? String(id) }];
      }),
    [types.data]
  );
  const statusOptions = useMemo(
    () => statusTypes.map((s) => ({ value: String(s.typeID ?? s.typeId), label: statusLabel(s.name) })),
    [statusTypes]
  );

  return (
    <SignedFilesList<ContractSignedFile>
      title="Contratos con archivo firmado"
      subtitle="Contratos que tienen un archivo firmado registrado"
      emptyTitle="Sin contratos con archivo firmado"
      itemLabel="contratos"
      searchPlaceholder="Cédula, nombre o N.º de contrato"
      typeLabel="Tipo de contrato"
      typeOptions={typeOptions}
      statusOptions={statusOptions}
      dateLabels={{ from: "Inicio desde", to: "Inicio hasta" }}
      queryKeyBase="contracts"
      fetchPage={fetchPage}
      fetchFile={SignedFileTrackingAPI.contractFile}
      getId={(c) => c.contractId}
      getFileTitle={(c) => c.contractCode ?? `Contrato ${c.contractId}`}
      columns={COLUMNS}
    />
  );
}
