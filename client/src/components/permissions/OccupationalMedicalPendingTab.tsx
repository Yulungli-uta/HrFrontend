// src/components/permissions/OccupationalMedicalPendingTab.tsx
// Solicitudes del médico ocupacional que aún no tienen aprobación completa de jefe y médico (solo consulta).
// Cuando ambos aprueban, el permiso aparece solo en la lista de permisos.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/ui/DataPagination";
import PermissionRecordCell from "@/components/permissions/PermissionRecordCell";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OccupationalMedicalAPI } from "@/lib/api";
import { useEmployeeLookupMap } from "@/hooks/useEmployeeLookupMap";
import { formatDateTime } from "@/lib/clock";

const REASONS: Record<string, { label: string; tone: StatusTone }> = {
  PENDING_BOSS: { label: "Pendiente del jefe", tone: "warning" },
  BOSS_REJECTED: { label: "Rechazada por el jefe", tone: "danger" },
  PENDING_MEDICAL: { label: "Pendiente del médico", tone: "warning" },
  MEDICAL_REJECTED: { label: "No procede (médico)", tone: "danger" },
};

const PAGE_SIZE = 20;

const fmtDay = (s?: string | null) => (s ? s.slice(0, 10) : "—");

export default function OccupationalMedicalPendingTab() {
  const [page, setPage] = useState(1);
  const { employeesMap } = useEmployeeLookupMap();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["/api/v1/rh/occupational-medical/pending-requests", page],
    queryFn: () => OccupationalMedicalAPI.getPendingRequests(page, PAGE_SIZE),
  });

  const result = data?.status === "success" ? data.data : undefined;
  const items = result?.items ?? [];
  const total = result?.total ?? 0;

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <p className="text-sm text-muted-foreground">
          Solicitudes del sistema del médico ocupacional que todavía no están aprobadas por el jefe y el médico. Son solo de consulta:
          cuando ambos aprueban, el permiso se crea automáticamente en la lista de permisos.
        </p>
        {isLoading ? (
          <div className="py-8 text-center text-muted-foreground">Cargando…</div>
        ) : isError ? (
          <div className="py-8 text-center text-destructive">No se pudieron cargar las solicitudes.</div>
        ) : items.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground">No hay solicitudes en trámite.</div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Registro</TableHead>
                  <TableHead>Empleado</TableHead>
                  <TableHead>Desde</TableHead>
                  <TableHead>Hasta</TableHead>
                  <TableHead>Enviada</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((r) => {
                  const emp = r.employeeId ? employeesMap[r.employeeId] : undefined;
                  const reason = REASONS[r.reason] ?? { label: r.reason, tone: "neutral" as StatusTone };
                  return (
                    <TableRow key={r.externalRequestId}>
                      <TableCell>
                        <PermissionRecordCell kind="request" id={r.externalRequestId} source="OCC_MED" />
                      </TableCell>
                      <TableCell>{emp?.fullName ?? (r.employeeId ? `#${r.employeeId}` : "No identificado")}</TableCell>
                      <TableCell>{fmtDay(r.startDate)}</TableCell>
                      <TableCell>{fmtDay(r.endDate)}</TableCell>
                      <TableCell>{r.submittedAt ? formatDateTime(r.submittedAt) : "—"}</TableCell>
                      <TableCell>
                        <StatusBadge tone={reason.tone}>{reason.label}</StatusBadge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        {total > PAGE_SIZE && (
          <DataPagination
            page={page}
            totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
            totalCount={total}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            onPageSizeChange={() => undefined}
            pageSizeOptions={[PAGE_SIZE]}
            hasPreviousPage={page > 1}
            hasNextPage={page * PAGE_SIZE < total}
          />
        )}
      </CardContent>
    </Card>
  );
}
