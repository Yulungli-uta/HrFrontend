// src/pages/HrResignationRetirementRequestsPage.tsx
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useMobileInfiniteList, withMobileList } from '@/hooks/pagination/useMobileInfiniteList';
import { InfiniteListFooter } from '@/components/ui/InfiniteListFooter';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ClipboardList, Loader2, AlertCircle, ChevronLeft, ChevronRight, UserPlus } from 'lucide-react';
import { EmployeeCombobox } from '@/components/ui/EmployeeCombobox';
import { REF_TYPE_CATEGORIES } from '@/features/refTypeCategories';
import { useRefTypesByCategory } from '@/hooks/useRefTypes';
import { dateRangeError } from '@/lib/dateRangeValidation';
import { ResignationRetirementAPI } from '@/lib/api/services/resignationRetirement';
import { parseApiError } from '@/lib/api/utils/error-handling';
import { useToast } from '@/hooks/use-toast';
import { RequestStatusBadge } from '@/components/resignationRetirement/RequestStatusBadge';
import { HrRequestDetailDialog } from '@/components/resignationRetirement/HrRequestDetailDialog';
import type {
  ResignationRetirementQueryFilter,
  ResignationRetirementRequestType,
  ResignationRetirementStatus,
  ResignationRetirementSummary,
} from '@/types/resignation-retirement';
import { formatDate as clockFormatDate } from "@/lib/clock";

/**
 * Diálogo para que RRHH genere una renuncia/jubilación EN NOMBRE de un empleado que no
 * puede o no logra hacer su propia solicitud (abandono de puesto, no localizable, etc.).
 * A diferencia del autoservicio, aquí sí se permite una fecha de salida ya pasada — el
 * objetivo es registrar cuanto antes una salida real ya ocurrida para que la
 * acreditación mensual de vacaciones se detenga sin esperar al documento firmado. El
 * resto del trámite (revisión, aprobación con documento firmado, cierre de régimen)
 * sigue exactamente el mismo flujo, sin cambios.
 */
function GenerateOnBehalfDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const { toast } = useToast();
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [requestType, setRequestType] = useState<ResignationRetirementRequestType>('RESIGNATION');
  const [proposedExitDate, setProposedExitDate] = useState('');
  const [reason, setReason] = useState('');

  const resetForm = () => {
    setEmployeeId(null);
    setRequestType('RESIGNATION');
    setProposedExitDate('');
    setReason('');
  };

  const mutation = useMutation({
    mutationFn: () => {
      if (!employeeId) throw new Error('Seleccione un empleado.');
      if (!proposedExitDate) throw new Error('Indique la fecha de salida.');
      return ResignationRetirementAPI.createOnBehalf({
        employeeId,
        requestType,
        proposedExitDate,
        reason: reason.trim() || null,
        additionalNotes: null,
      });
    },
    onSuccess: (res) => {
      if (res.status === 'success') {
        toast({
          title: 'Solicitud generada',
          description: 'La acreditación de vacaciones se detiene desde la fecha de salida indicada. El trámite sigue pendiente de revisión y documento firmado.',
        });
        resetForm();
        onOpenChange(false);
        onCreated();
      } else {
        toast({ title: 'Error al generar', description: parseApiError(res), variant: 'destructive' });
      }
    },
    onError: (err) => {
      toast({ title: 'Error al generar', description: parseApiError(err), variant: 'destructive' });
    },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) resetForm(); onOpenChange(o); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Generar renuncia/jubilación</DialogTitle>
          <DialogDescription>
            Úsalo cuando el empleado no puede o no logra hacer su propia solicitud. Puedes indicar una
            fecha de salida ya pasada — el sistema detiene la acreditación de vacaciones desde esa fecha
            de inmediato, aunque el documento firmado todavía no se haya subido.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Empleado</Label>
            <EmployeeCombobox value={employeeId} onSelect={(id) => setEmployeeId(id ?? null)} />
          </div>

          <div className="space-y-1.5">
            <Label>Tipo</Label>
            <Select value={requestType} onValueChange={(v) => setRequestType(v as ResignationRetirementRequestType)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="RESIGNATION">Renuncia</SelectItem>
                <SelectItem value="RETIREMENT">Jubilación</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Fecha de salida (puede ser una fecha ya pasada)</Label>
            <Input type="date" value={proposedExitDate} onChange={(e) => setProposedExitDate(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label>Motivo</Label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. abandono de puesto, empleado no localizable desde el..."
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button
            disabled={!employeeId || !proposedExitDate || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? 'Generando...' : 'Generar solicitud'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  try {
    return clockFormatDate(dateStr, 'es-EC', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

const ALL = '__ALL__';

export default function HrResignationRetirementRequestsPage() {
  const [page, setPage] = useState(1);
  const [selectedRequestId, setSelectedRequestId] = useState<number | null>(null);
  const [requestType, setRequestType] = useState<ResignationRetirementRequestType | ''>('');
  const [status, setStatus] = useState<ResignationRetirementStatus | ''>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);

  const rangeMsg = dateRangeError(dateFrom, dateTo);

  const filter: ResignationRetirementQueryFilter = {
    page,
    pageSize: 15,
    requestType: requestType || undefined,
    status: status || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  };

  const { page: _filterPage, ...baseFilter } = filter;
  const mobile = useMobileInfiniteList<any>({
    queryKey: ['resignation-retirement-requests', baseFilter],
    fetchPage: (pg) => ResignationRetirementAPI.getPaged({ ...filter, page: pg }),
    pageSize: filter.pageSize ?? 15,
    enabled: !rangeMsg,
  });
  const requestsQuery = useQuery({
    queryKey: ['resignation-retirement-requests', filter],
    queryFn: () => ResignationRetirementAPI.getPaged(filter),
    enabled: !mobile.active && !rangeMsg,
  });
  const { data, isLoading, error, refetch } = withMobileList(requestsQuery, mobile, 'api');

  const { data: requestTypeOptionsData } = useRefTypesByCategory(REF_TYPE_CATEGORIES.RESIGNATION_RETIREMENT_TYPE);
  const requestTypeOptions = requestTypeOptionsData ?? [];
  const requestTypeLabel: Record<string, string> = Object.fromEntries(
    requestTypeOptions.map((t) => [t.name, t.description])
  );

  const result = data?.status === 'success' ? data.data : null;
  const items: ResignationRetirementSummary[] = result?.items ?? [];

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-foreground flex items-center gap-3">
            <div className="p-2 bg-primary/15 rounded-lg">
              <ClipboardList className="h-6 w-6 lg:h-8 lg:w-8 text-primary" />
            </div>
            Solicitudes de Renuncia/Jubilación
          </h1>
          <p className="text-muted-foreground mt-2 text-sm">
            Revisión de Recursos Humanos. Restringido a los departamentos permitidos según tu alcance de acceso.
          </p>
        </div>

        <Button onClick={() => setGenerateDialogOpen(true)} className="w-full sm:w-auto">
          <UserPlus className="mr-2 h-4 w-4" /> Generar renuncia/jubilación
        </Button>
      </div>

      <Card>
        <CardContent className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <Label>Tipo</Label>
            <Select
              value={requestType || ALL}
              onValueChange={(v) => { setPage(1); setRequestType(v === ALL ? '' : (v as ResignationRetirementRequestType)); }}
            >
              <SelectTrigger><SelectValue placeholder="Todos" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                {requestTypeOptions.map((t) => (
                  <SelectItem key={t.name} value={t.name}>{t.description}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Estado</Label>
            <Select
              value={status || ALL}
              onValueChange={(v) => { setPage(1); setStatus(v === ALL ? '' : (v as ResignationRetirementStatus)); }}
            >
              <SelectTrigger><SelectValue placeholder="Todos" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Todos</SelectItem>
                <SelectItem value="PENDIENTE">Pendiente</SelectItem>
                <SelectItem value="EN_REVISION">En revisión</SelectItem>
                <SelectItem value="DEVUELTO">Devuelto</SelectItem>
                <SelectItem value="APROBADO">Aprobado</SelectItem>
                <SelectItem value="RECHAZADO">Rechazado</SelectItem>
                <SelectItem value="ANULADO">Anulado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Desde</Label>
            <Input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => { setPage(1); setDateFrom(e.target.value); }} />
          </div>
          <div className="space-y-1.5">
            <Label>Hasta</Label>
            <Input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => { setPage(1); setDateTo(e.target.value); }} />
            {rangeMsg && <p className="text-xs text-destructive">{rangeMsg}</p>}
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : error ? (
        <Card className="border-destructive/40">
          <CardContent className="p-6 flex flex-col items-center gap-4 text-center">
            <AlertCircle className="h-8 w-8 text-destructive" />
            <p className="text-sm text-muted-foreground">{parseApiError(error)}</p>
            <Button onClick={() => refetch()}>Reintentar</Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-left">
                    <th className="p-3 font-medium">Empleado</th>
                    <th className="p-3 font-medium">Dependencia</th>
                    <th className="p-3 font-medium">Tipo</th>
                    <th className="p-3 font-medium">Fecha propuesta</th>
                    <th className="p-3 font-medium">Estado</th>
                    <th className="p-3 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-muted-foreground">
                        No hay solicitudes con estos filtros.
                      </td>
                    </tr>
                  ) : (
                    items.map((r) => (
                      <tr key={r.requestId} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="p-3">
                          <div className="font-medium">{r.employeeFullName}</div>
                          <div className="text-xs text-muted-foreground">{r.employeeIdCard}</div>
                        </td>
                        <td className="p-3">{r.departmentName ?? '—'}</td>
                        <td className="p-3">{requestTypeLabel[r.requestType] ?? r.requestType}</td>
                        <td className="p-3">{formatDate(r.proposedExitDate)}</td>
                        <td className="p-3"><RequestStatusBadge status={r.status} /></td>
                        <td className="p-3 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedRequestId(r.requestId)}
                          >
                            Revisar
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {!mobile.active && result && result.totalPages > 1 && (
              <div className="flex items-center justify-between p-3 border-t flex-wrap gap-2">
                <span className="text-xs text-muted-foreground">
                  Página {result.page} de {result.totalPages} — {result.totalCount} solicitudes
                </span>
                <div className="flex gap-2 flex-wrap">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Anterior">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= result.totalPages}
                    onClick={() => setPage((p) => p + 1)} aria-label="Siguiente">
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {mobile.active && (
              <InfiniteListFooter
                loadedCount={mobile.infinite.loadedCount}
                totalCount={mobile.infinite.totalCount}
                hasNextPage={mobile.infinite.hasNextPage}
                isFetchingNextPage={mobile.infinite.isFetchingNextPage}
                isError={mobile.infinite.isLoadMoreError}
                onLoadMore={mobile.infinite.fetchNextPage}
                itemLabel="solicitudes"
              />
            )}
          </CardContent>
        </Card>
      )}

      <HrRequestDetailDialog
        open={selectedRequestId !== null}
        onOpenChange={(open) => !open && setSelectedRequestId(null)}
        requestId={selectedRequestId}
        onChanged={() => refetch()}
      />

      <GenerateOnBehalfDialog
        open={generateDialogOpen}
        onOpenChange={setGenerateDialogOpen}
        onCreated={() => refetch()}
      />
    </div>
  );
}
