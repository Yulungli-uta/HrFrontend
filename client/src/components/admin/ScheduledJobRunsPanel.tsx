// src/components/admin/ScheduledJobRunsPanel.tsx
// Ejecuciones registradas de una tarea: filtros por estado y fechas, paginado.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { DataPagination } from "@/components/ui/DataPagination";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge, type StatusTone } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PAGE_SIZE, RUN_STATUS, fmtMs } from "@/components/admin/scheduledJobsShared";
import { useEmployeeLookupMap } from "@/hooks/useEmployeeLookupMap";
import { ScheduledJobsAPI } from "@/lib/api";
import { formatDateTime } from "@/lib/clock";
import { dateRangeError } from "@/lib/dateRangeValidation";

export default function ScheduledJobRunsPanel({ jobKey }: { jobKey: string }) {
  const { employeesMap } = useEmployeeLookupMap();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const rangeError = dateRangeError(from, to);

  const { data, isLoading } = useQuery({
    queryKey: ["/api/v1/rh/scheduled-jobs", jobKey, "executions", page, status, from, to],
    queryFn: () => ScheduledJobsAPI.getExecutions(jobKey, { status: status === "ALL" ? undefined : status, from: from || undefined, to: to || undefined, page, pageSize: PAGE_SIZE }),
    enabled: !rangeError,
  });
  const result = data?.status === "success" ? data.data : undefined;
  const total = result?.total ?? 0;

  const sourceLabel = useMemo(
    () => (src: string, by?: number | null) => (src === "Manual" ? `Manual${by ? ` · ${employeesMap[by]?.fullName ?? `#${by}`}` : ""}` : "Programada"),
    [employeesMap],
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label>Estado</Label>
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
            <SelectTrigger aria-label="Filtrar por estado"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos</SelectItem>
              <SelectItem value="Success">Correctas</SelectItem>
              <SelectItem value="Failed">Con error</SelectItem>
              <SelectItem value="Started">En curso</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="runs-from">Desde</Label>
          <Input id="runs-from" type="date" max={to || undefined} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="runs-to">Hasta</Label>
          <Input id="runs-to" type="date" min={from || undefined} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
          {rangeError && <p role="alert" className="text-xs text-destructive">{rangeError}</p>}
        </div>
      </div>

      {isLoading ? (
        <div className="py-6 text-center text-muted-foreground">Cargando…</div>
      ) : !result || result.items.length === 0 ? (
        <div className="py-6 text-center text-muted-foreground">No hay ejecuciones registradas con esos filtros.</div>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Inicio</TableHead>
                <TableHead>Duración</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Origen</TableHead>
                <TableHead>Resultado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.items.map((r) => {
                const st = RUN_STATUS[r.status] ?? { label: r.status, tone: "neutral" as StatusTone };
                return (
                  <TableRow key={r.id}>
                    <TableCell>{formatDateTime(r.startedAt)}</TableCell>
                    <TableCell>{fmtMs(r.durationMs)}</TableCell>
                    <TableCell><StatusBadge tone={st.tone}>{st.label}</StatusBadge></TableCell>
                    <TableCell>{sourceLabel(r.source, r.triggeredBy)}</TableCell>
                    <TableCell className="max-w-[320px]">
                      {r.errorMessage ? <span className="text-destructive">{r.errorMessage}</span> : r.resultSummary ?? "—"}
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
    </div>
  );
}
