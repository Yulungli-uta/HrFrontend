// pages/AttendanceControl.tsx
// Empleados sin horario: empleados activos que marcan picadas pero no tienen horario vigente ni planificación de guardias.
import { useEffect, useState } from "react";
import { UserX } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/DataPagination";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RecordAvatar, RecordCard } from "@/components/ui/RecordCard";
import { ResponsiveDataView } from "@/components/ui/responsive-data-view";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePaged } from "@/hooks/pagination/usePaged";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { AttendanceControlAPI } from "@/lib/api/services/attendanceControl";
import { dmy } from "@/lib/attendanceControlFormat";
import type { EmployeeWithoutSchedule } from "@/types/attendanceControl";

const DAY_OPTIONS = [7, 15, 30, 45, 60, 90] as const;
const DEFAULT_DAYS = 45;

export default function AttendanceControlPage() {
  const [days, setDays] = useState<number>(DEFAULT_DAYS);
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput.trim(), 350);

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
    infinite,
  } = usePaged<EmployeeWithoutSchedule>({
    queryKey: ["attendance-control", "employees-without-schedule", days, search],
    queryFn: (params) =>
      AttendanceControlAPI.employeesWithoutSchedule({ days, search: search || undefined, page: params.page, pageSize: params.pageSize }),
    initialPageSize: 50,
  });

  useEffect(() => {
    goToPage(1);
  }, [search, goToPage]);

  return (
    <div className="container mx-auto space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Empleados sin horario"
        description="Personas que marcan en el reloj pero no tienen horario vigente hoy ni planificación de guardias. Sin horario sus picadas no se calculan (atrasos, faltas, permisos): asígnele un horario o confirme que no debe marcar."
        icon={<UserX className="h-6 w-6 text-primary" aria-hidden="true" />}
      />

      <Card className="max-md:border-0 max-md:bg-transparent max-md:shadow-none">
        <CardHeader>
          <CardTitle>Empleados con picadas y sin horario</CardTitle>
          <CardDescription>{totalCount} en total</CardDescription>
          <FilterBar className="pt-2">
            <div className="space-y-1 sm:w-80">
              <Label htmlFor="control-search">Buscar</Label>
              <Input
                id="control-search"
                type="search"
                placeholder="Nombre o cédula"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>
            <div className="space-y-1 sm:w-56">
              <Label htmlFor="control-days">Picadas de los últimos</Label>
              <Select
                value={String(days)}
                onValueChange={(v) => {
                  setDays(Number(v));
                  goToPage(1);
                }}
              >
                <SelectTrigger id="control-days">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAY_OPTIONS.map((d) => (
                    <SelectItem key={d} value={String(d)}>
                      {d} días
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </FilterBar>
        </CardHeader>

        <CardContent className="max-md:p-0">
          {isError ? (
            <div className="alert-error rounded-md border p-3 text-sm" role="alert">
              {errorMessage || "No se pudo cargar el reporte."}
            </div>
          ) : (
            <ResponsiveDataView
              items={items}
              getKey={(e) => e.employeeId}
              empty={
                isLoading ? null : (
                  <div className="empty-state">
                    <UserX className="empty-state-icon" aria-hidden="true" />
                    <p className="empty-state-title">Ningún empleado con picadas está sin horario en este período.</p>
                  </div>
                )
              }
              renderCard={(e) => (
                <RecordCard
                  tone="warning"
                  leading={<RecordAvatar name={e.employeeName} seed={e.idCard || String(e.employeeId)} />}
                  title={<span className="break-words">{e.employeeName ?? `Empleado ${e.employeeId}`}</span>}
                  subtitle={e.idCard ?? undefined}
                  meta={[
                    { label: "Picadas", value: e.punchCount },
                    { label: "Primera", value: dmy(e.firstPunchDate) },
                    { label: "Última", value: dmy(e.lastPunchDate) },
                  ]}
                />
              )}
              renderTable={() => (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Empleado</TableHead>
                      <TableHead>Cédula</TableHead>
                      <TableHead>Picadas</TableHead>
                      <TableHead>Primera picada</TableHead>
                      <TableHead>Última picada</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((e) => (
                      <TableRow key={e.employeeId}>
                        <TableCell className="font-medium">{e.employeeName ?? `Empleado ${e.employeeId}`}</TableCell>
                        <TableCell>{e.idCard ?? "—"}</TableCell>
                        <TableCell>{e.punchCount}</TableCell>
                        <TableCell className="whitespace-nowrap">{dmy(e.firstPunchDate)}</TableCell>
                        <TableCell className="whitespace-nowrap">{dmy(e.lastPunchDate)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            />
          )}

          <DataPagination
            infinite={infinite}
            itemLabel="empleados"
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
