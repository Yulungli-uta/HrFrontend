//src/pages/guards/GuardVacationPlans.tsx
import { RowAction } from "@/components/ui/row-action";
import { useDirtyCloseGuard } from '@/hooks/useDirtyCloseGuard';
import { UnsavedChangesDialog } from '@/components/ui/UnsavedChangesDialog';
import { useState, useEffect } from 'react';
import { CalendarDays, Plus, Loader2, Send, XCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { DataPagination } from '@/components/ui/DataPagination';
import {
  useVacationPlansPaged,
  useVacationRequestsPaged,
  useVacationPlanMutations,
  useVacationRequestMutations,
} from '@/hooks/guards/useGuards';
import { EmployeeCombobox } from '@/components/ui/EmployeeCombobox';
import { GuardRotationGroupsAPI } from '@/lib/api/services/guards';
import type {
  CreateGuardVacationPlanDto,
  UpdateGuardVacationPlanDto,
  GuardVacationPlanDto,
  GuardVacationRequestDto,
  SubmitToDirectionDto,
  RejectGuardVacationPlanDto,
  RejectGuardVacationRequestDto,
} from '@/types/guards';
import type { UsePagedResult } from '@/hooks/pagination/usePaged';
import { formatDate, todayEcuador } from "@/lib/clock";
import { dateRangeError } from '@/lib/dateRangeValidation';

// ─── Buscador por cédula/nombre (server-side, vía usePaged.setSearch) ─────────

function SearchBox({ onSearch, placeholder }: { onSearch: (term: string) => void; placeholder: string }) {
  const [term, setTerm] = useState('');
  useEffect(() => {
    const t = setTimeout(() => onSearch(term), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);
  return (
    <div className="relative max-w-xs">
      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
      <Input className="h-9 pl-8 text-sm" value={term} onChange={e => setTerm(e.target.value)}
        placeholder={placeholder} />
    </div>
  );
}

// ─── Footer de paginación estándar ─────────────────────────────────────────────

function PagedFooter({ q }: { q: UsePagedResult<unknown> }) {
  return (
    <DataPagination
      infinite={q.infinite}
      page={q.page}
      totalPages={q.totalPages}
      totalCount={q.totalCount}
      pageSize={q.pageSize}
      hasPreviousPage={q.hasPreviousPage}
      hasNextPage={q.hasNextPage}
      onPageChange={q.goToPage}
      onPageSizeChange={q.setPageSize}
    />
  );
}

// ─── Status badge helpers ─────────────────────────────────────────────────────

const PLAN_STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  PLANNED: 'outline',
  PENDING_DIRECTION_APPROVAL: 'secondary',
  APPROVED: 'default',
  REJECTED: 'destructive',
  CANCELLED: 'secondary',
};

const PLAN_STATUS_LABEL: Record<string, string> = {
  PLANNED: 'Planificado',
  PENDING_DIRECTION_APPROVAL: 'En revisión dirección',
  APPROVED: 'Aprobado',
  REJECTED: 'Rechazado',
  CANCELLED: 'Cancelado',
};

const REQ_STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  REQUESTED: 'outline',
  PENDING_DIRECTION_APPROVAL: 'secondary',
  APPROVED: 'default',
  REJECTED: 'destructive',
};

const REQ_STATUS_LABEL: Record<string, string> = {
  REQUESTED: 'Solicitado',
  PENDING_DIRECTION_APPROVAL: 'En revisión dirección',
  APPROVED: 'Aprobado',
  REJECTED: 'Rechazado',
};

const TYPE_LABEL: Record<string, string> = {
  CHANGE_DATES: 'Cambio de fechas',
  ACCUMULATE_NEXT_YEAR: 'Acumular al siguiente año',
};

// ─── Nuevo plan / editar plan dialog ───────────────────────────────────────────

function PlanFormDialog({ open, onClose, plan }: { open: boolean; onClose: () => void; plan?: GuardVacationPlanDto | null }) {
  const today = todayEcuador();
  const isEditing = !!plan;
  const { create, update } = useVacationPlanMutations(() => onClose());

  const buildInitialForm = (p?: GuardVacationPlanDto | null) => ({
    employeeId: (p?.employeeId ?? '') as number | '',
    employeeFullName: p?.employeeFullName ?? '',
    plannedStartDate: p?.plannedStartDate ?? today,
    plannedEndDate: p?.plannedEndDate ?? today,
    notes: p?.notes ?? '',
  });
  const [form, setForm] = useState(() => buildInitialForm(plan));
  const f = <K extends keyof ReturnType<typeof buildInitialForm>>(k: K, v: ReturnType<typeof buildInitialForm>[K]) =>
    setForm(p => ({ ...p, [k]: v }));

  // Resincroniza el formulario cada vez que se abre el diálogo con un plan distinto
  // (o en modo "nuevo"), en vez de dejar residuos de una edición anterior.
  useEffect(() => {
    if (open) setForm(buildInitialForm(plan));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, plan?.guardVacationPlanId]);

  const handleOpenChange = (v: boolean) => {
    if (!v) onClose();
  };

  const isPending = create.isPending || update.isPending;

  const handleSave = () => {
    if (form.employeeId === '' || !form.plannedStartDate || !form.plannedEndDate) return;
    if (form.plannedStartDate < today || rangeError) return;
    if (isEditing && plan) {
      const dto: UpdateGuardVacationPlanDto = {
        plannedStartDate: form.plannedStartDate,
        plannedEndDate: form.plannedEndDate,
        notes: form.notes || undefined,
      };
      update.mutate({ id: plan.guardVacationPlanId, dto });
    } else {
      const dto: CreateGuardVacationPlanDto = {
        employeeId: Number(form.employeeId),
        vacationYear: Number(form.plannedStartDate.slice(0, 4)),
        plannedStartDate: form.plannedStartDate,
        plannedEndDate: form.plannedEndDate,
        notes: form.notes || undefined,
      };
      create.mutate(dto);
    }
  };

  // Un plan que ya inició no se edita (igual que en el backend): los ajustes van por solicitud de cambio de fechas.
  const alreadyStarted = isEditing && !!plan && plan.plannedStartDate < today;
  const startDateInvalid = !alreadyStarted && !!form.plannedStartDate && form.plannedStartDate < today;
  const rangeError = dateRangeError(form.plannedStartDate, form.plannedEndDate, { fromLabel: 'Inicio planificado', toLabel: 'Fin planificado' });
  const canSave = !isPending && form.employeeId !== '' && !!form.plannedStartDate &&
    !!form.plannedEndDate && !startDateInvalid && !alreadyStarted && !rangeError;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-sm max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{isEditing ? 'Editar plan de vacaciones' : 'Nuevo plan de vacaciones'}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-1">
          <div>
            <Label>Guardia *</Label>
            {isEditing ? (
              <p className="text-sm font-medium h-9 flex items-center px-3 border rounded-md bg-muted/40">{form.employeeFullName}</p>
            ) : (
              <EmployeeCombobox value={form.employeeId !== '' ? Number(form.employeeId) : null}
                onSelect={(id) => f('employeeId', id ?? '')} placeholder="Buscar guardia…"
                searchFn={(term) => GuardRotationGroupsAPI.getEligibleEmployees(term)}
                searchKey="guard-active-group-employees-search" />
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Año de vacaciones: <strong>{form.plannedStartDate.slice(0, 4)}</strong> (según la fecha de inicio).
          </p>
          {alreadyStarted && (
            <p className="rounded-md border border-warning/40 bg-warning/10 p-2.5 text-xs text-warning" role="alert">
              Este plan ya inició o su fecha ya pasó, por lo que no se puede modificar. Para ajustarlo use una solicitud de cambio de fechas.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label>Inicio planificado *</Label>
              <Input type="date" value={form.plannedStartDate} min={today}
                onChange={e => { f('plannedStartDate', e.target.value); if (form.plannedEndDate < e.target.value) f('plannedEndDate', e.target.value); }} />
              {startDateInvalid && <p className="text-xs text-destructive mt-1">No puede ser fecha pasada.</p>}
            </div>
            <div>
              <Label>Fin planificado *</Label>
              <Input type="date" value={form.plannedEndDate} min={form.plannedStartDate || today}
                onChange={e => f('plannedEndDate', e.target.value)} />
              {rangeError && <p className="text-xs text-destructive mt-1">{rangeError}</p>}
            </div>
          </div>
          <div>
            <Label>Notas</Label>
            <Input value={form.notes} onChange={e => f('notes', e.target.value)} placeholder="Observaciones" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={isPending}>Cancelar</Button>
          <Button onClick={handleSave} disabled={!canSave}>
            {isPending ? 'Guardando…' : isEditing ? 'Guardar cambios' : 'Crear'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Confirm send to direction dialog ────────────────────────────────────────

function SubmitToDirectionDialog({
  open,
  title,
  onConfirm,
  onClose,
  isPending,
}: {
  open: boolean;
  title: string;
  onConfirm: (notes: string) => void;
  onClose: () => void;
  isPending: boolean;
}) {
  const [notes, setNotes] = useState('');
  const guard = useDirtyCloseGuard(open, onClose);
  return (
    <>
    <Dialog open={open} onOpenChange={v => !v && guard.requestClose()}>
      <DialogContent {...guard.dirtyProps} className="sm:max-w-sm max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Send className="h-4 w-4" />Enviar a dirección</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{title}</p>
        <div>
          <Label className="text-xs">Notas del informe <span className="text-muted-foreground font-normal">(opcional)</span></Label>
          <Textarea className="mt-1 text-sm" rows={3} value={notes} onChange={e => setNotes(e.target.value)}
            placeholder="Observaciones para la dirección…" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>Cancelar</Button>
          <Button onClick={() => onConfirm(notes)} disabled={isPending} aria-label="Enviar">
            {isPending ? <><Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />Enviando…</> : <><Send className="h-3.5 w-3.5 mr-2" />Enviar a dirección</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <UnsavedChangesDialog open={guard.confirmOpen} onClose={guard.closeConfirm} onConfirmExit={guard.confirmExit} />
    </>
  );
}

// ─── Reject dialog ────────────────────────────────────────────────────────────

function RejectDialog({
  open,
  title,
  onConfirm,
  onClose,
  isPending,
}: {
  open: boolean;
  title: string;
  onConfirm: (reason: string) => void;
  onClose: () => void;
  isPending: boolean;
}) {
  const [reason, setReason] = useState('');
  const guard2 = useDirtyCloseGuard(open, onClose);
  return (
    <>
    <Dialog open={open} onOpenChange={v => !v && guard2.requestClose()}>
      <DialogContent {...guard2.dirtyProps} className="sm:max-w-sm max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader><DialogTitle className="flex items-center gap-2 text-destructive"><XCircle className="h-4 w-4" />Rechazar</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{title}</p>
        <div>
          <Label className="text-xs">Motivo del rechazo *</Label>
          <Textarea className="mt-1 text-sm" rows={3} value={reason} onChange={e => setReason(e.target.value)}
            placeholder="Explique el motivo…" />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>Cancelar</Button>
          <Button variant="destructive" onClick={() => onConfirm(reason)} disabled={isPending || !reason.trim()}>
            {isPending ? <><Loader2 className="h-3.5 w-3.5 animate-spin mr-2" />Rechazando…</> : 'Rechazar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <UnsavedChangesDialog open={guard2.confirmOpen} onClose={guard2.closeConfirm} onConfirmExit={guard2.confirmExit} />
    </>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function GuardVacationPlansPage() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState<number | undefined>(currentYear);

  const plansQ = useVacationPlansPaged(20, { year, status: 'PLANNED' });
  const requestsQ = useVacationRequestsPaged(20, { status: 'REQUESTED' });
  const historyPlansQ = useVacationPlansPaged(20, { year });

  const planMutations = useVacationPlanMutations();
  const requestMutations = useVacationRequestMutations();

  const [createOpen, setCreateOpen] = useState(false);

  // Editar plan (solo disponible en estado PLANNED — la pestaña "Planes pendientes"
  // ya filtra status: 'PLANNED', así que cualquier fila de esa tabla es editable)
  const [editPlan, setEditPlan] = useState<GuardVacationPlanDto | null>(null);

  // Send plan to direction
  const [submitPlan, setSubmitPlan] = useState<GuardVacationPlanDto | null>(null);
  const [rejectPlan, setRejectPlan] = useState<GuardVacationPlanDto | null>(null);

  // Send request to direction
  const [submitRequest, setSubmitRequest] = useState<GuardVacationRequestDto | null>(null);
  const [rejectRequest, setRejectRequest] = useState<GuardVacationRequestDto | null>(null);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <CalendarDays className="h-6 w-6 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">Revisión de Vacaciones</h1>
            <p className="text-sm text-muted-foreground">Vista del jefe/supervisor — gestión y envío a dirección</p>
          </div>
        </div>
        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4 mr-1" />Nuevo plan
        </Button>
      </div>

      <div className="flex items-center gap-3">
        <Label className="text-sm">Año:</Label>
        <select className="h-9 border rounded-md px-3 text-sm bg-card" value={year ?? ''}
          onChange={e => setYear(e.target.value ? Number(e.target.value) : undefined)}>
          <option value="">Todos</option>
          {[currentYear - 1, currentYear, currentYear + 1].map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      <Tabs defaultValue="plans">
        <TabsList>
          <TabsTrigger value="plans">
            Planes pendientes
            {plansQ.totalCount > 0 && (
              <Badge variant="secondary" className="ml-2 text-xs">{plansQ.totalCount}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="requests">
            Solicitudes guardias
            {requestsQ.totalCount > 0 && (
              <Badge variant="secondary" className="ml-2 text-xs">{requestsQ.totalCount}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="history">Historial</TabsTrigger>
        </TabsList>

        {/* ── Planes PLANNED ── */}
        <TabsContent value="plans" className="mt-4 space-y-3">
          <SearchBox onSearch={plansQ.setSearch} placeholder="Buscar por cédula o nombre…" />
          {plansQ.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />Cargando…
            </div>
          ) : plansQ.items.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-16">No hay planes pendientes.</p>
          ) : (
            <>
              <div className="rounded-lg border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Guardia</TableHead>
                      <TableHead className="text-center">Año</TableHead>
                      <TableHead>Período planificado</TableHead>
                      <TableHead>Notas</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {plansQ.items.map(p => (
                      <TableRow key={p.guardVacationPlanId}>
                        <TableCell>
                          <p className="text-sm font-medium">{p.employeeFullName}</p>
                          <p className="text-xs text-muted-foreground">{p.employeeIdCard}</p>
                        </TableCell>
                        <TableCell className="text-center font-medium">{p.vacationYear}</TableCell>
                        <TableCell className="text-xs font-mono">{p.plannedStartDate} → {p.plannedEndDate}</TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[140px] truncate">{p.notes ?? '—'}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            <RowAction action="edit" onClick={() => setEditPlan(p)} />
                            <Button size="sm" variant="outline" onClick={() => setSubmitPlan(p)}>
                              <Send className="h-3.5 w-3.5 mr-1" />Enviar a dirección
                            </Button>
                            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRejectPlan(p)}>
                              <XCircle className="h-3.5 w-3.5 mr-1" />Rechazar
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <PagedFooter q={plansQ} />
            </>
          )}
        </TabsContent>

        {/* ── Solicitudes REQUESTED ── */}
        <TabsContent value="requests" className="mt-4 space-y-3">
          <SearchBox onSearch={requestsQ.setSearch} placeholder="Buscar por cédula o nombre…" />
          {requestsQ.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />Cargando…
            </div>
          ) : requestsQ.items.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-16">No hay solicitudes pendientes.</p>
          ) : (
            <>
              <div className="rounded-lg border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Guardia</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Período original</TableHead>
                      <TableHead>Período solicitado</TableHead>
                      <TableHead>Motivo</TableHead>
                      <TableHead>Solicitud</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {requestsQ.items.map(r => (
                      <TableRow key={r.guardVacationRequestId}>
                        <TableCell>
                          <p className="text-sm font-medium">{r.employeeFullName}</p>
                          <p className="text-xs text-muted-foreground">{r.employeeIdCard}</p>
                        </TableCell>
                        <TableCell className="text-xs">{TYPE_LABEL[r.requestType] ?? r.requestType}</TableCell>
                        <TableCell className="font-mono text-xs">{r.originalStartDate} → {r.originalEndDate}</TableCell>
                        <TableCell className="font-mono text-xs">
                          {r.requestedStartDate ? `${r.requestedStartDate} → ${r.requestedEndDate}` : r.targetYear ? `Año ${r.targetYear}` : '—'}
                        </TableCell>
                        <TableCell className="text-xs max-w-[140px] truncate">{r.reason}</TableCell>
                        <TableCell className="text-xs font-mono">{formatDate(r.requestedAt)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            <Button size="sm" variant="outline" onClick={() => setSubmitRequest(r)}>
                              <Send className="h-3.5 w-3.5 mr-1" />Enviar a dirección
                            </Button>
                            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRejectRequest(r)}>
                              <XCircle className="h-3.5 w-3.5 mr-1" />Rechazar
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <PagedFooter q={requestsQ} />
            </>
          )}
        </TabsContent>

        {/* ── Historial ── */}
        <TabsContent value="history" className="mt-4 space-y-3">
          <SearchBox onSearch={historyPlansQ.setSearch} placeholder="Buscar por cédula o nombre…" />
          {historyPlansQ.isLoading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />Cargando…
            </div>
          ) : historyPlansQ.items.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-16">No hay planes registrados.</p>
          ) : (
            <>
              <div className="rounded-lg border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Guardia</TableHead>
                      <TableHead className="text-center">Año</TableHead>
                      <TableHead>Período</TableHead>
                      <TableHead className="text-center">Estado</TableHead>
                      <TableHead>Enviado a dirección</TableHead>
                      <TableHead>Aprobado/rechazado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historyPlansQ.items.map(p => (
                      <TableRow key={p.guardVacationPlanId}>
                        <TableCell>
                          <p className="text-sm font-medium">{p.employeeFullName}</p>
                          <p className="text-xs text-muted-foreground">{p.employeeIdCard}</p>
                        </TableCell>
                        <TableCell className="text-center font-medium">{p.vacationYear}</TableCell>
                        <TableCell className="text-xs font-mono">{p.plannedStartDate} → {p.plannedEndDate}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant={PLAN_STATUS_VARIANT[p.statusName] ?? 'outline'}>
                            {PLAN_STATUS_LABEL[p.statusName] ?? p.statusName}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs font-mono">
                          {p.submittedToDirectionAt
                            ? formatDate(p.submittedToDirectionAt)
                            : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell className="text-xs font-mono">
                          {p.directionApprovedAt
                            ? formatDate(p.directionApprovedAt)
                            : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <PagedFooter q={historyPlansQ} />
            </>
          )}
        </TabsContent>
      </Tabs>

      <PlanFormDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <PlanFormDialog open={!!editPlan} onClose={() => setEditPlan(null)} plan={editPlan} />

      {/* Enviar plan a dirección */}
      <SubmitToDirectionDialog
        open={!!submitPlan}
        title={submitPlan ? `Plan de ${submitPlan.employeeFullName} (${submitPlan.plannedStartDate} → ${submitPlan.plannedEndDate})` : ''}
        isPending={planMutations.submitToDirection.isPending}
        onConfirm={(notes) => {
          if (!submitPlan) return;
          const dto: SubmitToDirectionDto = { notes: notes || undefined };
          planMutations.submitToDirection.mutate({ id: submitPlan.guardVacationPlanId, dto },
            { onSuccess: (res) => { if (res.status === 'success') setSubmitPlan(null); } });
        }}
        onClose={() => setSubmitPlan(null)}
      />

      {/* Rechazar plan */}
      <RejectDialog
        open={!!rejectPlan}
        title={rejectPlan ? `Plan de ${rejectPlan.employeeFullName} (${rejectPlan.plannedStartDate} → ${rejectPlan.plannedEndDate})` : ''}
        isPending={planMutations.reject.isPending}
        onConfirm={(reason) => {
          if (!rejectPlan) return;
          const dto: RejectGuardVacationPlanDto = { reason };
          planMutations.reject.mutate({ id: rejectPlan.guardVacationPlanId, dto },
            { onSuccess: (res) => { if (res.status === 'success') setRejectPlan(null); } });
        }}
        onClose={() => setRejectPlan(null)}
      />

      {/* Enviar solicitud a dirección */}
      <SubmitToDirectionDialog
        open={!!submitRequest}
        title={submitRequest ? `Solicitud de ${submitRequest.employeeFullName} — ${TYPE_LABEL[submitRequest.requestType] ?? submitRequest.requestType}` : ''}
        isPending={requestMutations.submitToDirection.isPending}
        onConfirm={(notes) => {
          if (!submitRequest) return;
          const dto: SubmitToDirectionDto = { notes: notes || undefined };
          requestMutations.submitToDirection.mutate({ id: submitRequest.guardVacationRequestId, dto },
            { onSuccess: (res) => { if (res.status === 'success') setSubmitRequest(null); } });
        }}
        onClose={() => setSubmitRequest(null)}
      />

      {/* Rechazar solicitud */}
      <RejectDialog
        open={!!rejectRequest}
        title={rejectRequest ? `Solicitud de ${rejectRequest.employeeFullName} — ${TYPE_LABEL[rejectRequest.requestType] ?? rejectRequest.requestType}` : ''}
        isPending={requestMutations.reject.isPending}
        onConfirm={(reason) => {
          if (!rejectRequest) return;
          const dto: RejectGuardVacationRequestDto = { reason };
          requestMutations.reject.mutate({ id: rejectRequest.guardVacationRequestId, dto },
            { onSuccess: (res) => { if (res.status === 'success') setRejectRequest(null); } });
        }}
        onClose={() => setRejectRequest(null)}
      />
    </div>
  );
}
