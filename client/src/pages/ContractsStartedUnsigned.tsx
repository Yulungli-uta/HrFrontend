// pages/ContractsStartedUnsigned.tsx
// Seguimiento para Talento Humano: contratos cuya fecha de inicio ya se cumplió y siguen sin firmado cargado
// (BORRADOR, GENERADO o PENDIENTE_FIRMAS). Solo lectura: cada fila enlaza al detalle del contrato.
import { useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { AlarmClock, RefreshCw, Search } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { RecordAvatar, RecordCard } from "@/components/ui/RecordCard";
import { RowAction } from "@/components/ui/row-action";
import { StatusBadge as ToneBadge } from "@/components/ui/status-badge";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataPagination } from "@/components/ui/DataPagination";
import { usePaged } from "@/hooks/pagination/usePaged";
import { ContractsRHAPI } from "@/lib/api/services/contracts";
import { workflowStatusLabel, workflowStatusTone } from "@/lib/workflowStatus";
import { formatDate } from "@/lib/clock";
import { parseApiError } from "@/lib/error-handling";
import type { ContractStartedUnsigned } from "@/types/contract";

const QUERY_KEY = "contracts-started-unsigned";
/** Desde cuántos días de atraso la fila se marca como crítica. */
const CRITICAL_DAYS = 30;

const dmy = (value: string) => formatDate(value, "es-EC", { day: "2-digit", month: "2-digit", year: "numeric" });

function DaysBadge({ days }: { days: number }) {
  const label = days === 0 ? "Inicia hoy" : `${days} ${days === 1 ? "día" : "días"} de atraso`;
  return <ToneBadge tone={days >= CRITICAL_DAYS ? "danger" : days > 0 ? "warning" : "neutral"}>{label}</ToneBadge>;
}

export default function ContractsStartedUnsignedPage() {
  const [, navigate] = useLocation();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");

  const {
    items,
    isLoading,
    isError,
    errorMessage,
    page,
    pageSize,
    totalCount,
    totalPages,
    hasPreviousPage,
    hasNextPage,
    goToPage,
    setPageSize,
    setSearch,
    infinite,
  } = usePaged<ContractStartedUnsigned>({
    queryKey: QUERY_KEY,
    queryFn: (params) => ContractsRHAPI.listStartedUnsigned(params),
    initialPageSize: 20,
  });

  const open = (c: ContractStartedUnsigned) => navigate(`/contracts/${c.contractId}`);
  const reload = () => queryClient.invalidateQueries({ queryKey: [QUERY_KEY] });

  return (
    <div className="container mx-auto space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Contratos con inicio cumplido sin firmado"
        description="Contratos cuya fecha de inicio ya llegó y todavía no tienen el documento firmado cargado. Revíselos para cargar el firmado o anularlos."
        icon={<AlarmClock className="h-6 w-6 text-primary" aria-hidden="true" />}
      />

      <Card className="max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader>
          <div className="flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <CardTitle>Pendientes de firma</CardTitle>
              <CardDescription>{totalCount} en total</CardDescription>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <div className="relative flex-1 sm:flex-none">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <Input
                  placeholder="Buscar por código, cédula o nombre..."
                  aria-label="Buscar contratos"
                  className="pl-8"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setSearch(e.target.value);
                  }}
                />
              </div>
              <Button variant="outline" size="icon" onClick={reload} aria-label="Actualizar">
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="max-md:p-0">
          {isError ? (
            <div className="alert-error rounded-md border p-3 text-sm" role="alert">
              {errorMessage || parseApiError(null).message}
            </div>
          ) : items.length > 0 ? (
            <ResponsiveDataView
              items={items}
              getKey={(c) => c.contractId}
              renderCard={(c) => (
                <RecordCard
                  tone={c.daysSinceStart >= CRITICAL_DAYS ? "danger" : "warning"}
                  leading={<RecordAvatar name={c.personFullName} seed={c.personIdCard || String(c.contractId)} />}
                  title={<span className="break-words">{c.personFullName}</span>}
                  subtitle={<span className="font-mono">{c.contractCode}</span>}
                  onClick={() => open(c)}
                  badges={
                    <>
                      <StatusBadge label={workflowStatusLabel(c.status)} tone={workflowStatusTone(c.status)} />
                      <DaysBadge days={c.daysSinceStart} />
                    </>
                  }
                  meta={[
                    { label: "Cédula", value: c.personIdCard || "—" },
                    { label: "Tipo", value: c.contractTypeName },
                    { label: "Inicio", value: dmy(c.startDate) },
                    { label: "Departamento", value: c.departmentName ?? "—" },
                  ]}
                  actions={<RowAction action="view" label="Ver contrato" touch onClick={() => open(c)} />}
                />
              )}
              renderTable={() => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Contrato</TableHead>
                      <TableHead>Persona</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Inicio</TableHead>
                      <TableHead>Atraso</TableHead>
                      <TableHead>Departamento</TableHead>
                      <TableHead>Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((c) => (
                      <TableRow key={c.contractId}>
                        <TableCell className="font-mono text-sm font-medium">{c.contractCode}</TableCell>
                        <TableCell>
                          <div className="font-medium">{c.personFullName}</div>
                          <div className="text-xs text-muted-foreground">{c.personIdCard}</div>
                        </TableCell>
                        <TableCell>{c.contractTypeName}</TableCell>
                        <TableCell>
                          <StatusBadge label={workflowStatusLabel(c.status)} tone={workflowStatusTone(c.status)} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{dmy(c.startDate)}</TableCell>
                        <TableCell>
                          <DaysBadge days={c.daysSinceStart} />
                        </TableCell>
                        <TableCell>{c.departmentName ?? "—"}</TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            <RowAction action="view" label="Ver contrato" onClick={() => open(c)} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            />
          ) : (
            !isLoading && (
              <div className="empty-state">
                <AlarmClock className="empty-state-icon" aria-hidden="true" />
                <p className="empty-state-title">No hay contratos pendientes de firma con inicio cumplido.</p>
              </div>
            )
          )}

          <DataPagination
            infinite={infinite}
            itemLabel="contratos"
            page={page}
            totalPages={totalPages}
            totalCount={totalCount}
            pageSize={pageSize}
            hasPreviousPage={hasPreviousPage}
            hasNextPage={hasNextPage}
            onPageChange={goToPage}
            onPageSizeChange={setPageSize}
            disabled={isLoading}
          />
        </CardContent>
      </Card>
    </div>
  );
}
