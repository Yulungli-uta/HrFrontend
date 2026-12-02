// src/components/admin/ScheduledJobChangesPanel.tsx
// Historial de cambios de configuración de una tarea (paginado).
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { DataPagination } from "@/components/ui/DataPagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FIELD_LABELS, PAGE_SIZE, fmtValue } from "@/components/admin/scheduledJobsShared";
import { useEmployeeLookupMap } from "@/hooks/useEmployeeLookupMap";
import { ScheduledJobsAPI } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";

export default function ScheduledJobChangesPanel({ jobKey }: { jobKey: string }) {
  const { employeesMap } = useEmployeeLookupMap();
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["/api/v1/rh/scheduled-jobs", jobKey, "history", page],
    queryFn: () => ScheduledJobsAPI.getHistory(jobKey, page, PAGE_SIZE),
  });
  const result = data?.status === "success" ? data.data : undefined;
  const total = result?.total ?? 0;

  return (
    <div className="space-y-3">
      {isLoading ? (
        <div className="py-6 text-center text-muted-foreground">Cargando…</div>
      ) : !result || result.items.length === 0 ? (
        <div className="py-6 text-center text-muted-foreground">Esta tarea no tiene cambios de configuración registrados.</div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Quién</TableHead>
                <TableHead>Campo</TableHead>
                <TableHead>Antes</TableHead>
                <TableHead>Después</TableHead>
                <TableHead>Motivo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((h) => (
                <TableRow key={h.id}>
                  <TableCell>{formatDateTime(h.changedAt)}</TableCell>
                  <TableCell>{h.changedBy ? employeesMap[h.changedBy]?.fullName ?? `#${h.changedBy}` : "—"}</TableCell>
                  <TableCell>{FIELD_LABELS[h.fieldName] ?? h.fieldName}</TableCell>
                  <TableCell className="font-mono text-xs">{fmtValue(h.fieldName, h.oldValue)}</TableCell>
                  <TableCell className="font-mono text-xs">{fmtValue(h.fieldName, h.newValue)}</TableCell>
                  <TableCell>{h.reason ?? "—"}</TableCell>
                </TableRow>
              ))}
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
    </div>
  );
}
