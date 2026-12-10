// src/components/documents/SignedFilesList.tsx
// Pantalla común "… con archivo firmado" (contratos y acciones de personal): encabezado, filtros,
// tabla (tarjetas en móvil), paginación y vista previa del PDF firmado. Cada página solo aporta su
// configuración (datos, filtros de estado/tipo y columnas).
// Solo consulta: permisos y alcance por departamento los aplica el backend.
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, FileCheck, Loader2, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionIconButton } from "@/components/ui/action-icon-button";
import { DataPagination } from "@/components/ui/DataPagination";
import { useMobileInfiniteList, withMobileList } from "@/hooks/pagination/useMobileInfiniteList";
import { DepartmentSelect } from "@/components/departments/DepartmentSelect";
import { PdfPreviewModal } from "@/components/reports/PdfPreviewModal";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useSignedFilePreview } from "@/hooks/useSignedFilePreview";
import type { ApiResponse } from "@/lib/api/core/fetch";
import type { PagedResult } from "@/lib/api/core/pagination";

/** Valor de los filtros de selección que significa "todos". */
export const SIGNED_FILES_ALL = "__all__";

export type SignedFilesFilters = {
  search?: string;
  /** Valor elegido en el filtro de estado (undefined = todos). */
  status?: string;
  /** Valor elegido en el filtro de tipo (undefined = todos). */
  typeId?: string;
  departmentId?: number;
  startDate?: string;
  endDate?: string;
  page: number;
  pageSize: number;
};

export type SignedFilesOption = { value: string; label: string };

export type SignedFilesColumn<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
};

type Props<T> = {
  title: string;
  subtitle: string;
  emptyTitle: string;
  /** Plural para la paginación: "contratos", "acciones". */
  itemLabel: string;
  searchPlaceholder: string;
  typeLabel: string;
  typeOptions: SignedFilesOption[];
  statusOptions: SignedFilesOption[];
  dateLabels: { from: string; to: string };
  /** Primer elemento de la clave de consulta ("contracts", "personnel-actions"). */
  queryKeyBase: string;
  fetchPage: (filters: SignedFilesFilters) => Promise<PagedResult<T>>;
  fetchFile: (id: number) => Promise<ApiResponse<Blob>>;
  getId: (row: T) => number;
  getFileTitle: (row: T) => string;
  columns: SignedFilesColumn<T>[];
};

export function SignedFilesList<T>({
  title,
  subtitle,
  emptyTitle,
  itemLabel,
  searchPlaceholder,
  typeLabel,
  typeOptions,
  statusOptions,
  dateLabels,
  queryKeyBase,
  fetchPage,
  fetchFile,
  getId,
  getFileTitle,
  columns,
}: Props<T>) {
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput.trim(), 400);
  const [status, setStatus] = useState(SIGNED_FILES_ALL);
  const [typeId, setTypeId] = useState(SIGNED_FILES_ALL);
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const fetchList = (pg: number, size: number) =>
    fetchPage({
      search: search || undefined,
      status: status === SIGNED_FILES_ALL ? undefined : status,
      typeId: typeId === SIGNED_FILES_ALL ? undefined : typeId,
      departmentId: departmentId ?? undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      page: pg,
      pageSize: size,
    });
  const listFilters = ["signed-files", queryKeyBase, search, status, typeId, departmentId, startDate, endDate];
  const mobile = useMobileInfiniteList<T>({
    queryKey: listFilters,
    fetchPage: fetchList,
    pageSize,
    getKey: getId,
  });
  const listQuery = useQuery({
    queryKey: [...listFilters, page, pageSize],
    queryFn: () => fetchList(page, pageSize),
    placeholderData: (prev) => prev,
    enabled: !mobile.active,
  });
  const list = withMobileList(listQuery, mobile);
  const data = list.data;

  const { open, close, loadingId, preview } = useSignedFilePreview(fetchFile);

  const resetPage = () => setPage(1);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div>
        <h1 className="page-title">
          <FileCheck className="h-6 w-6" aria-hidden="true" /> {title}
        </h1>
        <p className="page-subtitle">{subtitle}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="sr-only">Filtros</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <Input
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  resetPage();
                }}
                placeholder={searchPlaceholder}
                aria-label="Buscar"
                className="pl-8"
              />
            </div>
            <Select
              value={typeId}
              onValueChange={(v) => {
                setTypeId(v);
                resetPage();
              }}
            >
              <SelectTrigger className="w-full sm:w-56" aria-label={typeLabel}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SIGNED_FILES_ALL}>Todos los tipos</SelectItem>
                {typeOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v);
                resetPage();
              }}
            >
              <SelectTrigger className="w-full sm:w-48" aria-label="Estado">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SIGNED_FILES_ALL}>Todos los estados</SelectItem>
                {statusOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <DepartmentSelect
              value={departmentId}
              onChange={(v) => {
                setDepartmentId(v);
                resetPage();
              }}
              placeholder="Departamento"
              className="w-full sm:w-64"
            />
            <Input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => {
                setStartDate(e.target.value);
                resetPage();
              }}
              aria-label={dateLabels.from}
              title={dateLabels.from}
              className="w-full sm:w-40"
            />
            <Input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => {
                setEndDate(e.target.value);
                resetPage();
              }}
              aria-label={dateLabels.to}
              title={dateLabels.to}
              className="w-full sm:w-40"
            />
          </div>
        </CardHeader>
        <CardContent>
          {list.isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Cargando" />
            </div>
          ) : list.isError ? (
            <p className="alert-error text-sm" role="alert">
              {(list.error as Error).message}
            </p>
          ) : (data?.items.length ?? 0) === 0 ? (
            <div className="empty-state">
              <FileCheck className="empty-state-icon" aria-hidden="true" />
              <p className="empty-state-title">{emptyTitle}</p>
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    {columns.map((c) => (
                      <TableHead key={c.header}>{c.header}</TableHead>
                    ))}
                    <TableHead className="text-right">Archivo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data!.items.map((row) => {
                    const id = getId(row);
                    return (
                      <TableRow key={id}>
                        {columns.map((c) => (
                          <TableCell key={c.header} className={c.className ?? "text-sm"}>
                            {c.cell(row)}
                          </TableCell>
                        ))}
                        <TableCell className="text-right">
                          {loadingId === id ? (
                            <Loader2 className="ml-auto h-4 w-4 animate-spin text-muted-foreground" aria-label="Abriendo archivo" />
                          ) : (
                            <ActionIconButton
                              icon={Eye}
                              label="Visualizar archivo firmado"
                              touch
                              onClick={() => open(id, getFileTitle(row))}
                            />
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <DataPagination
                infinite={mobile.infinite}
                itemLabel={itemLabel}
                page={data!.page}
                totalPages={data!.totalPages}
                totalCount={data!.totalCount}
                pageSize={data!.pageSize}
                hasPreviousPage={data!.hasPreviousPage}
                hasNextPage={data!.hasNextPage}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                  setPageSize(s);
                  setPage(1);
                }}
                pageSizeOptions={[10, 20, 50]}
              />
            </>
          )}
        </CardContent>
      </Card>

      <PdfPreviewModal
        isOpen={preview !== null}
        onClose={close}
        base64Data={preview?.base64 ?? null}
        reportName={preview?.title ?? ""}
        description="Archivo firmado registrado."
      />
    </div>
  );
}
