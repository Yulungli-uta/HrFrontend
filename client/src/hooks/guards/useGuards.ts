import { useMobileInfiniteList, withMobileList } from "@/hooks/pagination/useMobileInfiniteList";
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { usePaged } from '@/hooks/pagination/usePaged';
import {
  GuardServiceLocationsAPI,
  GuardRotationGroupsAPI,
  RotationPatternsAPI,
  GuardCoverageRequirementsAPI,
  GuardShiftPlanningAPI,
  GuardShiftChangesAPI,
  EmployeeAvailabilityAPI,

  GuardLocationRotationAPI,
  GuardEmployeeSpecialRulesAPI,
  GuardVacationPlansAPI,
  GuardVacationRequestsAPI,
} from '@/lib/api/services/guards';
import type {
  GuardShiftCalendarFilterDto,
  EmployeeAvailabilityFilterDto,
  CreateGuardServiceLocationDto,
  UpdateGuardServiceLocationDto,
  CreateGuardRotationGroupDto,
  UpdateGuardRotationGroupDto,
  AssignEmployeeToRotationGroupDto,
  RemoveEmployeeFromRotationGroupDto,
  AssignPatternToGroupDto,
  UpdateGroupPatternDto,
  CreateRotationPatternDto,
  UpdateRotationPatternDto,
  UpsertRotationPatternDetailsDto,
  CreateCoverageRequirementDto,
  UpdateCoverageRequirementDto,
  CreateGuardShiftPlanningDto,
  GenerateGuardShiftPlanningRequestDto,
  CreateGuardShiftReplacementDto,
  CreateGuardShiftReassignmentDto,
  CreateRecurringGuardShiftReassignmentDto,
  DuplicateGuardRotationGroupDto,
  ApproveGuardShiftChangeDto,
  RejectGuardShiftChangeDto,
  CreateManualAvailabilityBlockDto,
  GeneratePreviewRequestDto,
  ScheduleBoardFilterDto,
  CreateGuardLocationRotationPeriodDto,
  UpdateGuardLocationRotationPeriodDto,
  CreateGuardLocationRotationAssignmentDto,
  UpdateGuardLocationRotationAssignmentDto,
  CreateGuardEmployeeSpecialRuleDto,
  UpdateGuardEmployeeSpecialRuleDto,
  CreateGuardVacationPlanDto,
  UpdateGuardVacationPlanDto,
  ApproveGuardVacationPlanDto,
  RejectGuardVacationPlanDto,
  CreateChangeDatesRequestDto,
  CreateAccumulateRequestDto,
  ApproveGuardVacationRequestDto,
  RejectGuardVacationRequestDto,
  SubmitToDirectionDto,
} from '@/types/guards';
import { parseApiError } from '@/lib/error-handling';
import { useRefTypesByCategory } from '@/hooks/useRefTypes';

// ─── Keys de caché ───────────────────────────────────────────────────────────

export const GUARD_KEYS = {
  dashboard:              ['guards', 'dashboard'],
  locationsTree:          ['guards', 'locations', 'tree'],
  locationsAssignable:    ['guards', 'locations', 'assignable'],
  groups:                 ['guards', 'groups'],
  groupEmployees:         (id: number) => ['guards', 'groups', id, 'employees'],
  groupPatterns:          (id: number) => ['guards', 'groups', id, 'patterns'],
  groupSubgroups:         (id: number) => ['guards', 'groups', id, 'subgroups'],
  generalGroups:          ['guards', 'groups', 'general'],
  generalGroupsWithSubs:  ['guards', 'groups', 'general', 'with-subgroups'],
  locationSummary:        ['guards', 'groups', 'location-summary'],
  groupsByLocation:       (key: string) => ['guards', 'groups', 'by-location', key],
  patterns:               ['guards', 'patterns'],
  coverage:               ['guards', 'coverage'],
  calendar:               (filter: GuardShiftCalendarFilterDto) => ['guards', 'calendar', filter],
  scheduleBoard:          (filter: ScheduleBoardFilterDto) => ['guards', 'schedule-board', filter],
  planningDetail:         (id: number) => ['guards', 'planning', id, 'detail'],
  pendingChanges:         ['guards', 'changes', 'pending'],
  planningChanges:        (planningId: number) => ['guards', 'changes', planningId],
  availabilityBlocks:     (filter: EmployeeAvailabilityFilterDto) => ['guards', 'availability', filter],
  locationRotation:       ['guards', 'location-rotation'],
  locationRotationPeriod: (id: number) => ['guards', 'location-rotation', 'periods', id],
  locationRotationAssignments: (periodId: number) => ['guards', 'location-rotation', 'periods', periodId, 'assignments'],
  locationRotationAssignmentsByEmployee: (employeeId: number) => ['guards', 'location-rotation', 'assignments', 'employee', employeeId],
  locationRotationCoverage: (periodId: number) => ['guards', 'location-rotation', 'periods', periodId, 'coverage'],
  specialRules:           ['guards', 'special-rules'],
  specialRulesByEmployee: (employeeId: number) => ['guards', 'special-rules', 'employee', employeeId],
  vacationPlans:          ['guards', 'vacation-plans'],
  vacationPlansByEmployee: (employeeId: number, year?: number) => ['guards', 'vacation-plans', 'employee', employeeId, year],
  vacationRequests:       ['guards', 'vacation-requests'],
  vacationRequestsByEmployee: (employeeId: number) => ['guards', 'vacation-requests', 'employee', employeeId],
  readinessCheck:             (date: string) => ['guards', 'readiness-check', date],
} as const;

// ─── Hooks paginados ──────────────────────────────────────────────────────────

export function useGuardRotationGroupsPaged(initialPageSize = 20) {
  return usePaged<import('@/types/guards').GuardRotationGroupDto>({
    queryKey: ['guards', 'groups', 'paged'],
    queryFn: (params) => GuardRotationGroupsAPI.listPaged(params),
    initialPageSize,
    staleTime: 60_000,
  });
}

export function useRotationPatternsPaged(initialPageSize = 20, isActive?: boolean) {
  return usePaged<import('@/types/guards').RotationPatternDto>({
    queryKey: ['guards', 'patterns', 'paged', isActive ?? 'all'],
    queryFn: (params) => RotationPatternsAPI.listPaged(params, isActive),
    initialPageSize,
    staleTime: 120_000,
  });
}

export function useCoverageRequirementsPaged(initialPageSize = 20) {
  return usePaged<import('@/types/guards').GuardShiftCoverageRequirementDto>({
    queryKey: ['guards', 'coverage', 'paged'],
    queryFn: (params) => GuardCoverageRequirementsAPI.listPaged(params),
    initialPageSize,
    staleTime: 60_000,
  });
}

export function usePendingChangesPaged(page: number, pageSize: number) {
  return useQuery({
    queryKey: [...GUARD_KEYS.pendingChanges, 'paged', page, pageSize],
    queryFn: () => GuardShiftChangesAPI.getPendingPaged({ page, pageSize }),
    staleTime: 30_000,
  });
}

export function useAllChangesPaged(
  page: number,
  pageSize: number,
  status?: string,
  filters?: { employeeId?: number; groupId?: number; changeType?: string; fromDate?: string; toDate?: string; search?: string },
  enabled = true
) {
  const filterKey = [
    status ?? '',
    filters?.employeeId ?? '', filters?.groupId ?? '', filters?.changeType ?? '',
    filters?.fromDate ?? '', filters?.toDate ?? '', filters?.search ?? '',
  ];
  // Móvil: scroll infinito. Escritorio: paginado como siempre.
  const mobile = useMobileInfiniteList<any>({
    queryKey: [...GUARD_KEYS.pendingChanges, 'all', ...filterKey],
    fetchPage: (pg, size) => GuardShiftChangesAPI.getAllPaged({ page: pg, pageSize: size, status, ...filters }),
    pageSize,
    enabled,
    staleTime: 30_000,
  });
  const query = useQuery({
    queryKey: [...GUARD_KEYS.pendingChanges, 'all', 'paged', page, pageSize, ...filterKey],
    queryFn: () => GuardShiftChangesAPI.getAllPaged({ page, pageSize, status, ...filters }),
    staleTime: 30_000,
    enabled: enabled && !mobile.active,
  });
  return { ...withMobileList(query, mobile, 'api'), infinite: mobile.infinite };
}

export function useAvailabilityBlocksPaged(
  filter: import('@/types/guards').EmployeeAvailabilityFilterDto,
  page: number,
  pageSize: number,
  enabled = true
) {
  const mobile = useMobileInfiniteList<any>({
    queryKey: [...GUARD_KEYS.availabilityBlocks(filter)],
    fetchPage: (pg, size) => EmployeeAvailabilityAPI.getBlocksPaged(filter, pg, size),
    pageSize,
    enabled,
    staleTime: 30_000,
  });
  const query = useQuery({
    queryKey: [...GUARD_KEYS.availabilityBlocks(filter), 'paged', page, pageSize],
    queryFn: () => EmployeeAvailabilityAPI.getBlocksPaged(filter, page, pageSize),
    enabled: enabled && !mobile.active,
    staleTime: 30_000,
  });
  return { ...withMobileList(query, mobile, 'api'), infinite: mobile.infinite };
}

export function useLocationRotationPeriodsPaged(initialPageSize = 20) {
  return usePaged<import('@/types/guards').GuardLocationRotationPeriodDto>({
    queryKey: [...GUARD_KEYS.locationRotation, 'paged'],
    queryFn: (params) => GuardLocationRotationAPI.getPeriodsPaged(params),
    initialPageSize,
    staleTime: 60_000,
  });
}

export function useSpecialRulesPaged(initialPageSize = 20) {
  return usePaged<import('@/types/guards').GuardEmployeeSpecialRuleDto>({
    queryKey: [...GUARD_KEYS.specialRules, 'paged'],
    queryFn: (params) => GuardEmployeeSpecialRulesAPI.listPaged(params),
    initialPageSize,
    staleTime: 60_000,
  });
}

export function useVacationPlansPaged(
  initialPageSize = 20,
  filters?: { year?: number; status?: string; employeeId?: number; startDate?: string; endDate?: string },
  enabled = true
) {
  return usePaged<import('@/types/guards').GuardVacationPlanDto>({
    queryKey: [...GUARD_KEYS.vacationPlans, 'paged', filters ?? {}],
    queryFn: (params) => GuardVacationPlansAPI.listPaged(params, filters),
    initialPageSize,
    enabled,
    staleTime: 60_000,
  });
}

export function useVacationRequestsPaged(
  initialPageSize = 20,
  filters?: { status?: string; employeeId?: number; startDate?: string; endDate?: string },
  enabled = true
) {
  return usePaged<import('@/types/guards').GuardVacationRequestDto>({
    queryKey: [...GUARD_KEYS.vacationRequests, 'paged', filters ?? {}],
    queryFn: (params) => GuardVacationRequestsAPI.listPaged(params, filters),
    initialPageSize,
    enabled,
    staleTime: 30_000,
  });
}

// ─── Hooks de consulta ────────────────────────────────────────────────────────

export function useGuardDashboard() {
  return useQuery({
    queryKey: GUARD_KEYS.dashboard,
    queryFn: () => GuardShiftPlanningAPI.getDashboard(),
    staleTime: 60_000,
  });
}

export function useGuardLocationsTree(includeInactive = false) {
  return useQuery({
    queryKey: includeInactive ? [...GUARD_KEYS.locationsTree, 'all'] : GUARD_KEYS.locationsTree,
    queryFn: () => GuardServiceLocationsAPI.getTree(includeInactive),
    staleTime: 120_000,
  });
}

export function useGuardLocationsAssignable() {
  return useQuery({
    queryKey: GUARD_KEYS.locationsAssignable,
    queryFn: () => GuardServiceLocationsAPI.getAssignable(),
    staleTime: 120_000,
  });
}

export function useGuardRotationGroups() {
  return useQuery({
    queryKey: GUARD_KEYS.groups,
    queryFn: () => GuardRotationGroupsAPI.getAll(),
    staleTime: 60_000,
  });
}

export function useGuardGroupEmployees(groupId: number, enabled = true) {
  return useQuery({
    queryKey: GUARD_KEYS.groupEmployees(groupId),
    queryFn: () => GuardRotationGroupsAPI.getEmployees(groupId),
    enabled,
    staleTime: 60_000,
  });
}

export function useLocationSummary() {
  return useQuery({
    queryKey: GUARD_KEYS.locationSummary,
    queryFn: () => GuardRotationGroupsAPI.getLocationSummary(),
    staleTime: 60_000,
  });
}

export function useGroupsByLocation(locationKey: string | null) {
  return useQuery({
    queryKey: GUARD_KEYS.groupsByLocation(locationKey ?? ''),
    queryFn: () => GuardRotationGroupsAPI.getByLocationKey(locationKey!),
    enabled: !!locationKey,
    staleTime: 60_000,
  });
}

export function useRotationPatterns() {
  return useQuery({
    queryKey: GUARD_KEYS.patterns,
    queryFn: () => RotationPatternsAPI.getAll(),
    staleTime: 120_000,
  });
}

export function useCoverageRequirements() {
  return useQuery({
    queryKey: GUARD_KEYS.coverage,
    queryFn: () => GuardCoverageRequirementsAPI.getAll(),
    staleTime: 60_000,
  });
}

export function useGuardCalendar(filter: GuardShiftCalendarFilterDto, enabled = true) {
  return useQuery({
    queryKey: GUARD_KEYS.calendar(filter),
    queryFn: () => GuardShiftPlanningAPI.getCalendar(filter),
    enabled,
  });
}

export function usePendingChanges() {
  return useQuery({
    queryKey: GUARD_KEYS.pendingChanges,
    queryFn: () => GuardShiftChangesAPI.getPending(),
    staleTime: 30_000,
  });
}

export function useAvailabilityBlocks(filter: EmployeeAvailabilityFilterDto, enabled = true) {
  return useQuery({
    queryKey: GUARD_KEYS.availabilityBlocks(filter),
    queryFn: () => EmployeeAvailabilityAPI.getBlocks(filter),
    enabled,
    staleTime: 30_000,
  });
}

export function useScheduleBoard(filter: ScheduleBoardFilterDto, enabled = true) {
  return useQuery({
    queryKey: GUARD_KEYS.scheduleBoard(filter),
    queryFn: () => GuardShiftPlanningAPI.getScheduleBoard(filter),
    enabled,
  });
}

export function usePlanningDetail(planningId: number | null) {
  return useQuery({
    queryKey: GUARD_KEYS.planningDetail(planningId ?? 0),
    queryFn: () => GuardShiftPlanningAPI.getPlanningDetail(planningId!),
    enabled: planningId !== null,
    staleTime: 30_000,
  });
}

// ─── Hooks de mutación ────────────────────────────────────────────────────────

export function useGuardLocationMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['guards', 'locations'] });
  };

  const create = useMutation({
    mutationFn: (dto: CreateGuardServiceLocationDto) => GuardServiceLocationsAPI.create(dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Ubicación creada' }); onSuccess?.(); }
      else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const update = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: UpdateGuardServiceLocationDto }) =>
      GuardServiceLocationsAPI.update(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Ubicación actualizada' }); onSuccess?.(); }
      else toast({ title: 'Error al actualizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { create, update };
}

export function useGuardGroupMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: GUARD_KEYS.groups });
    qc.invalidateQueries({ queryKey: ['guards', 'groups', 'paged'] });
    qc.invalidateQueries({ queryKey: GUARD_KEYS.generalGroups });
    qc.invalidateQueries({ queryKey: GUARD_KEYS.generalGroupsWithSubs });
    qc.invalidateQueries({ queryKey: GUARD_KEYS.locationSummary });
    qc.invalidateQueries({ queryKey: ['guards', 'groups', 'by-location'] });
  };

  const create = useMutation({
    mutationFn: (dto: CreateGuardRotationGroupDto) => GuardRotationGroupsAPI.create(dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Grupo creado' }); onSuccess?.(); }
      else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const update = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: UpdateGuardRotationGroupDto }) =>
      GuardRotationGroupsAPI.update(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Grupo actualizado' }); onSuccess?.(); }
      else toast({ title: 'Error al actualizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const assignEmployee = useMutation({
    mutationFn: ({ groupId, dto }: { groupId: number; dto: AssignEmployeeToRotationGroupDto }) =>
      GuardRotationGroupsAPI.assignEmployee(groupId, dto),
    onSuccess: (res, { groupId }) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: GUARD_KEYS.groupEmployees(groupId) });
        invalidate();
        toast({ title: 'Empleado asignado al grupo' });
        // 2026-09-10: aviso no bloqueante de GROUP_OVERLAP -- el empleado ya
        // quedo asignado, solo se notifica para que se revise la doble membresia.
        if (res.data.overlapWarning) {
          toast({ title: 'Atención: posible solapamiento', description: res.data.overlapWarning, variant: 'destructive' });
        }
        onSuccess?.();
      } else toast({ title: 'Error', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const removeEmployee = useMutation({
    mutationFn: ({ groupId, dto }: { groupId: number; dto: RemoveEmployeeFromRotationGroupDto }) =>
      GuardRotationGroupsAPI.removeEmployee(groupId, dto),
    onSuccess: (res, { groupId }) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: GUARD_KEYS.groupEmployees(groupId) });
        invalidate();
        toast({ title: 'Empleado retirado del grupo' });
        onSuccess?.();
      } else toast({ title: 'Error', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const assignBatch = useMutation({
    mutationFn: async ({ groupId, assignments }: {
      groupId: number;
      assignments: AssignEmployeeToRotationGroupDto[];
    }) => {
      const results = await Promise.allSettled(
        assignments.map(dto => GuardRotationGroupsAPI.assignEmployee(groupId, dto))
      );
      return results;
    },
    onSuccess: (results, { groupId }) => {
      qc.invalidateQueries({ queryKey: GUARD_KEYS.groupEmployees(groupId) });
      invalidate();
      const succeeded = results.filter(
        r => r.status === 'fulfilled' && (r.value as any).status === 'success'
      ).length;
      const failed = results.length - succeeded;
      if (failed === 0) {
        toast({ title: `${succeeded} guardia(s) asignado(s) al grupo` });
      } else {
        toast({
          title: `${succeeded} asignado(s), ${failed} con error`,
          variant: 'destructive',
        });
      }
      // 2026-09-10: aviso no bloqueante de GROUP_OVERLAP para cada asignacion
      // exitosa que quedo con doble membresia activa.
      const overlaps = results
        .filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled' && Boolean(r.value?.status === 'success' && r.value.data?.overlapWarning))
        .map(r => `${r.value.data.employeeFullName}: ${r.value.data.overlapWarning}`);
      if (overlaps.length > 0) {
        toast({
          title: `Atención: ${overlaps.length} con posible solapamiento`,
          description: overlaps.join('\n'),
          variant: 'destructive',
        });
      }
      onSuccess?.();
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const duplicate = useMutation({
    mutationFn: ({ groupId, dto }: { groupId: number; dto: DuplicateGuardRotationGroupDto }) =>
      GuardRotationGroupsAPI.duplicate(groupId, dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidate();
        toast({ title: 'Grupo duplicado' });
        // 2026-09-10: aviso no bloqueante -- miembros copiados que ya estan
        // activos en otro grupo (normalmente el grupo base, por diseño de
        // Duplicar). El grupo nuevo SI se crea con todos los miembros.
        if (res.data.overlapWarnings && res.data.overlapWarnings.length > 0) {
          toast({
            title: `Atención: ${res.data.overlapWarnings.length} guardia(s) con posible solapamiento`,
            description: res.data.overlapWarnings.join('\n'),
            variant: 'destructive',
          });
        }
        onSuccess?.();
      }
      else toast({ title: 'Error al duplicar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { create, update, assignEmployee, assignBatch, removeEmployee, duplicate };
}

export function useRotationPatternMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: GUARD_KEYS.patterns });
    qc.invalidateQueries({ queryKey: ['guards', 'patterns', 'paged'] });
  };

  const create = useMutation({
    mutationFn: (dto: CreateRotationPatternDto) => RotationPatternsAPI.create(dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Patrón creado' }); onSuccess?.(); }
      else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const update = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: UpdateRotationPatternDto }) =>
      RotationPatternsAPI.update(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Patrón actualizado' }); onSuccess?.(); }
      else toast({ title: 'Error al actualizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const setDetails = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: UpsertRotationPatternDetailsDto }) =>
      RotationPatternsAPI.setDetails(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Detalles actualizados' }); onSuccess?.(); }
      else toast({ title: 'Error al guardar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { create, update, setDetails };
}

export function useCoverageMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const invalidate = () => qc.invalidateQueries({ queryKey: GUARD_KEYS.coverage });

  const create = useMutation({
    mutationFn: (dto: CreateCoverageRequirementDto) => GuardCoverageRequirementsAPI.create(dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Requerimiento creado' }); onSuccess?.(); }
      else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const update = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: UpdateCoverageRequirementDto }) =>
      GuardCoverageRequirementsAPI.update(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Requerimiento actualizado' }); onSuccess?.(); }
      else toast({ title: 'Error al actualizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { create, update };
}

export function usePlanningMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['guards', 'calendar'] });
    qc.invalidateQueries({ queryKey: ['guards', 'schedule-board'] });
  };

  const create = useMutation({
    mutationFn: (dto: CreateGuardShiftPlanningDto) => GuardShiftPlanningAPI.create(dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidateAll(); toast({ title: 'Planificación creada' }); onSuccess?.(); }
      else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const generate = useMutation({
    mutationFn: (dto: GenerateGuardShiftPlanningRequestDto) => GuardShiftPlanningAPI.generate(dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidateAll();
        const d = res.data;
        toast({ title: `Generados: ${d.generated} turnos, omitidos: ${d.skipped}${d.errors ? `, errores: ${d.errors}` : ''}` });
        onSuccess?.();
      } else toast({ title: 'Error al generar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const preview = useMutation({
    mutationFn: (dto: GeneratePreviewRequestDto) => GuardShiftPlanningAPI.generatePreview(dto),
    onError: (e) => toast({ title: 'Error al previsualizar', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const confirm = useMutation({
    mutationFn: (dto: GeneratePreviewRequestDto) => GuardShiftPlanningAPI.generateConfirm(dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidateAll();
        const d = res.data;
        toast({ title: `Confirmado: ${d.generated} creados, ${d.skipped} omitidos${d.errors ? `, ${d.errors} conflictos` : ''}` });
        onSuccess?.();
      } else toast({ title: 'Error al confirmar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error al confirmar', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const cancel = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: import('@/types/guards').CancelGuardShiftPlanningDto }) =>
      GuardShiftPlanningAPI.cancel(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidateAll();
        qc.invalidateQueries({ queryKey: ['guards', 'planning'] });
        toast({ title: 'Turno cancelado' });
        onSuccess?.();
      } else toast({ title: 'Error al cancelar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const cancelRange = useMutation({
    mutationFn: (dto: import('@/types/guards').CancelGuardShiftPlanningRangeDto) => GuardShiftPlanningAPI.cancelRange(dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidateAll();
        toast({ title: `Cancelación completada: ${res.data.cancelled} planificaciones canceladas` });
        onSuccess?.();
      } else toast({ title: 'Error al cancelar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  // No dispara onSuccess() del diálogo (a diferencia de `create`) — el resultado trae un
  // resumen por semana (creadas/omitidas por conflicto) que el usuario debe poder revisar
  // antes de cerrar, así que el cierre lo maneja el componente, no esta mutación.
  const createRecurring = useMutation({
    mutationFn: (dto: import('@/types/guards').CreateRecurringGuardShiftPlanningDto) => GuardShiftPlanningAPI.createRecurring(dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidateAll();
        const d = res.data;
        toast({ title: `Asignación recurrente: ${d.generated} de ${d.generated + d.skipped + d.errors} semana(s) creadas` });
      } else toast({ title: 'Error al asignar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { create, generate, preview, confirm, cancel, cancelRange, createRecurring };
}

export function useShiftChangeMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['guards', 'changes'] });
  };

  const createReplacement = useMutation({
    mutationFn: (dto: CreateGuardShiftReplacementDto) => GuardShiftChangesAPI.createReplacement(dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Reemplazo solicitado' }); onSuccess?.(); }
      else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const approve = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: ApproveGuardShiftChangeDto }) =>
      GuardShiftChangesAPI.approve(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Cambio aprobado' }); onSuccess?.(); }
      else toast({ title: 'Error al aprobar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const reject = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: RejectGuardShiftChangeDto }) =>
      GuardShiftChangesAPI.reject(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Cambio rechazado' }); onSuccess?.(); }
      else toast({ title: 'Error al rechazar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const createReassignment = useMutation({
    mutationFn: (dto: CreateGuardShiftReassignmentDto) => GuardShiftChangesAPI.createReassignment(dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidate();
        qc.invalidateQueries({ queryKey: ['guards', 'calendar'] });
        qc.invalidateQueries({ queryKey: ['guards', 'schedule-board'] });
        qc.invalidateQueries({ queryKey: ['guards', 'planning'] });
        toast({ title: 'Turno reasignado' });
        onSuccess?.();
      } else toast({ title: 'Error al reasignar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const createRecurringReassignment = useMutation({
    mutationFn: (dto: CreateRecurringGuardShiftReassignmentDto) => GuardShiftChangesAPI.createRecurringReassignment(dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidate();
        qc.invalidateQueries({ queryKey: ['guards', 'calendar'] });
        qc.invalidateQueries({ queryKey: ['guards', 'schedule-board'] });
        qc.invalidateQueries({ queryKey: ['guards', 'planning'] });
        toast({ title: 'Reasignación recurrente aplicada' });
        // Sin onSuccess?.() a propósito — el diálogo se queda abierto mostrando el resumen
        // por semana, igual que createRecurring en usePlanningMutations.
      } else toast({ title: 'Error al reasignar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const revertReassignment = useMutation({
    mutationFn: (shiftChangeId: number) => GuardShiftChangesAPI.revertReassignment(shiftChangeId),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidate();
        qc.invalidateQueries({ queryKey: ['guards', 'calendar'] });
        qc.invalidateQueries({ queryKey: ['guards', 'schedule-board'] });
        qc.invalidateQueries({ queryKey: ['guards', 'planning'] });
        toast({ title: 'Reasignación deshecha' });
        onSuccess?.();
      } else toast({ title: 'Error al deshacer', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { createReplacement, approve, reject, createReassignment, createRecurringReassignment, revertReassignment };
}

export function useGroupPatterns(groupId: number | null) {
  return useQuery({
    queryKey: GUARD_KEYS.groupPatterns(groupId ?? 0),
    queryFn: () => GuardRotationGroupsAPI.getPatterns(groupId!),
    enabled: groupId !== null,
    staleTime: 60_000,
  });
}

export function useGuardRefTypes(category: string) {
  return useRefTypesByCategory(category);
}

export function useGeneralGroups() {
  return useQuery({
    queryKey: GUARD_KEYS.generalGroups,
    queryFn: () => GuardRotationGroupsAPI.getGeneralGroups(),
    staleTime: 60_000,
  });
}

export function useGeneralGroupsWithSubgroups() {
  return useQuery({
    queryKey: GUARD_KEYS.generalGroupsWithSubs,
    queryFn: () => GuardRotationGroupsAPI.getGeneralGroupsWithSubgroups(),
    staleTime: 60_000,
  });
}

export function useSubgroupsByParent(parentGroupId: number | null) {
  return useQuery({
    queryKey: GUARD_KEYS.groupSubgroups(parentGroupId ?? 0),
    queryFn: () => GuardRotationGroupsAPI.getSubgroups(parentGroupId!),
    enabled: parentGroupId !== null,
    staleTime: 60_000,
  });
}

export function useLocationRotationPeriods() {
  return useQuery({
    queryKey: GUARD_KEYS.locationRotation,
    queryFn: () => GuardLocationRotationAPI.getPeriods(),
    staleTime: 60_000,
  });
}

export function useLocationRotationPeriodById(id: number | null) {
  return useQuery({
    queryKey: GUARD_KEYS.locationRotationPeriod(id ?? 0),
    queryFn: () => GuardLocationRotationAPI.getPeriodById(id!),
    enabled: id !== null,
    staleTime: 60_000,
  });
}

export function useLocationRotationAssignments(periodId: number | null) {
  return useQuery({
    queryKey: GUARD_KEYS.locationRotationAssignments(periodId ?? 0),
    queryFn: () => GuardLocationRotationAPI.getAssignmentsByPeriod(periodId!),
    enabled: periodId !== null,
    staleTime: 60_000,
  });
}

export function useLocationRotationCoverage(periodId: number | null) {
  return useQuery({
    queryKey: GUARD_KEYS.locationRotationCoverage(periodId ?? 0),
    queryFn: () => GuardLocationRotationAPI.getPeriodCoverage(periodId!),
    enabled: periodId !== null,
    staleTime: 60_000,
  });
}

export function useEmployeeLocationAssignments(employeeId: number | null) {
  return useQuery({
    queryKey: GUARD_KEYS.locationRotationAssignmentsByEmployee(employeeId ?? 0),
    queryFn: () => GuardLocationRotationAPI.getAssignmentsByEmployee(employeeId!),
    enabled: employeeId !== null,
  });
}

export function useSpecialRulesByEmployee(employeeId: number | null) {
  return useQuery({
    queryKey: GUARD_KEYS.specialRulesByEmployee(employeeId ?? 0),
    queryFn: () => GuardEmployeeSpecialRulesAPI.getByEmployee(employeeId!),
    enabled: employeeId !== null,
    staleTime: 60_000,
  });
}

export function useVacationPlansByEmployee(employeeId: number | null, year?: number) {
  return useQuery({
    queryKey: GUARD_KEYS.vacationPlansByEmployee(employeeId ?? 0, year),
    queryFn: () => GuardVacationPlansAPI.getByEmployee(employeeId!, year),
    enabled: employeeId !== null,
    staleTime: 60_000,
  });
}

export function useVacationRequestsByEmployee(employeeId: number | null) {
  return useQuery({
    queryKey: GUARD_KEYS.vacationRequestsByEmployee(employeeId ?? 0),
    queryFn: () => GuardVacationRequestsAPI.getByEmployee(employeeId!),
    enabled: employeeId !== null,
    staleTime: 30_000,
  });
}

export function useGroupPatternMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const assign = useMutation({
    mutationFn: ({ groupId, dto }: { groupId: number; dto: AssignPatternToGroupDto }) =>
      GuardRotationGroupsAPI.assignPattern(groupId, dto),
    onSuccess: (res, { groupId }) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: GUARD_KEYS.groupPatterns(groupId) });
        qc.invalidateQueries({ queryKey: GUARD_KEYS.groups });
        qc.invalidateQueries({ queryKey: ['guards', 'groups', 'paged'] });
        qc.invalidateQueries({ queryKey: GUARD_KEYS.generalGroupsWithSubs });
        qc.invalidateQueries({ queryKey: ['guards', 'groups', 'by-location'] });
        qc.invalidateQueries({ queryKey: GUARD_KEYS.locationSummary });
        toast({ title: 'Patrón asignado al grupo' });
        onSuccess?.();
      } else toast({ title: 'Error al asignar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const update = useMutation({
    mutationFn: ({ groupId, groupPatternId, dto }: { groupId: number; groupPatternId: number; dto: UpdateGroupPatternDto }) =>
      GuardRotationGroupsAPI.updatePattern(groupId, groupPatternId, dto),
    onSuccess: (res, { groupId }) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: GUARD_KEYS.groupPatterns(groupId) });
        qc.invalidateQueries({ queryKey: GUARD_KEYS.groups });
        qc.invalidateQueries({ queryKey: ['guards', 'groups', 'paged'] });
        qc.invalidateQueries({ queryKey: GUARD_KEYS.generalGroupsWithSubs });
        qc.invalidateQueries({ queryKey: ['guards', 'groups', 'by-location'] });
        qc.invalidateQueries({ queryKey: GUARD_KEYS.locationSummary });
        toast({ title: 'Patrón del grupo actualizado' });
        onSuccess?.();
      } else toast({ title: 'Error al actualizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const remove = useMutation({
    mutationFn: ({ groupId, groupPatternId }: { groupId: number; groupPatternId: number }) =>
      GuardRotationGroupsAPI.removePattern(groupId, groupPatternId),
    onSuccess: (res, { groupId }) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: GUARD_KEYS.groupPatterns(groupId) });
        qc.invalidateQueries({ queryKey: GUARD_KEYS.generalGroupsWithSubs });
        qc.invalidateQueries({ queryKey: ['guards', 'groups', 'by-location'] });
        qc.invalidateQueries({ queryKey: GUARD_KEYS.locationSummary });
        toast({ title: 'Patrón desasignado del grupo' });
        onSuccess?.();
      } else toast({ title: 'Error al desasignar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { assign, update, remove };
}

export function useAvailabilityMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const invalidate = () => qc.invalidateQueries({ queryKey: ['guards', 'availability'] });

  const createManual = useMutation({
    mutationFn: (dto: CreateManualAvailabilityBlockDto) => EmployeeAvailabilityAPI.createManual(dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidate(); toast({ title: 'Bloqueo manual creado' }); onSuccess?.(); }
      else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const syncPermissions = useMutation({
    mutationFn: ({ startDate, endDate }: { startDate: string; endDate: string }) =>
      EmployeeAvailabilityAPI.syncPermissions(startDate, endDate),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidate();
        const d = res.data;
        toast({ title: `Permisos sincronizados: ${d.created} creados, ${d.updated} actualizados` });
        onSuccess?.();
      } else toast({ title: 'Error al sincronizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const syncVacations = useMutation({
    mutationFn: ({ startDate, endDate }: { startDate: string; endDate: string }) =>
      EmployeeAvailabilityAPI.syncVacations(startDate, endDate),
    onSuccess: (res) => {
      if (res.status === 'success') {
        invalidate();
        const d = res.data;
        toast({ title: `Vacaciones sincronizadas: ${d.created} creados` });
        onSuccess?.();
      } else toast({ title: 'Error al sincronizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { createManual, syncPermissions, syncVacations };
}

export function useLocationRotationMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  // Los periodos y las asignaciones de ubicación son requisitos del chequeo previo a generar turnos: se refresca también.
  const invalidateReadiness = () => qc.invalidateQueries({ queryKey: ['guards', 'readiness-check'] });
  const invalidatePeriods = () => {
    qc.invalidateQueries({ queryKey: GUARD_KEYS.locationRotation });
    invalidateReadiness();
  };

  const createPeriod = useMutation({
    mutationFn: (dto: CreateGuardLocationRotationPeriodDto) => GuardLocationRotationAPI.createPeriod(dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidatePeriods(); toast({ title: 'Periodo creado' }); onSuccess?.(); }
      else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const updatePeriod = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: UpdateGuardLocationRotationPeriodDto }) =>
      GuardLocationRotationAPI.updatePeriod(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') { invalidatePeriods(); toast({ title: 'Periodo actualizado' }); onSuccess?.(); }
      else toast({ title: 'Error al actualizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const invalidateAssignments = (employeeId?: number | null) => {
    qc.invalidateQueries({ queryKey: ['guards', 'location-rotation'] });
    invalidateReadiness();
    if (employeeId) qc.invalidateQueries({ queryKey: GUARD_KEYS.locationRotationAssignmentsByEmployee(employeeId) });
  };

  const createAssignment = useMutation({
    mutationFn: (dto: CreateGuardLocationRotationAssignmentDto) => GuardLocationRotationAPI.createAssignment(dto),
    onSuccess: (res, dto) => {
      if (res.status === 'success') {
        invalidateAssignments(dto.employeeId);
        toast({ title: 'Asignación creada' });
        onSuccess?.();
      } else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const updateAssignment = useMutation({
    mutationFn: ({ id, dto, employeeId }: { id: number; dto: UpdateGuardLocationRotationAssignmentDto; employeeId?: number }) =>
      GuardLocationRotationAPI.updateAssignment(id, dto),
    onSuccess: (res, { employeeId }) => {
      if (res.status === 'success') {
        invalidateAssignments(employeeId);
        toast({ title: 'Asignación actualizada' });
        onSuccess?.();
      } else toast({ title: 'Error al actualizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const deleteAssignment = useMutation({
    mutationFn: ({ id }: { id: number; employeeId?: number }) => GuardLocationRotationAPI.deleteAssignment(id),
    onSuccess: (res, { employeeId }) => {
      if (res.status === 'success') {
        invalidateAssignments(employeeId);
        toast({ title: 'Asignación eliminada' });
        onSuccess?.();
      } else toast({ title: 'Error al eliminar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { createPeriod, updatePeriod, createAssignment, updateAssignment, deleteAssignment };
}

export function useSpecialRulesMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const invalidate = () => qc.invalidateQueries({ queryKey: GUARD_KEYS.specialRules });

  const create = useMutation({
    mutationFn: (dto: CreateGuardEmployeeSpecialRuleDto) => GuardEmployeeSpecialRulesAPI.create(dto),
    onSuccess: (res, dto) => {
      if (res.status === 'success') {
        invalidate();
        qc.invalidateQueries({ queryKey: GUARD_KEYS.specialRulesByEmployee(dto.employeeId) });
        toast({ title: 'Regla especial creada' });
        onSuccess?.();
      } else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const update = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: UpdateGuardEmployeeSpecialRuleDto }) =>
      GuardEmployeeSpecialRulesAPI.update(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: ['guards', 'special-rules'] });
        toast({ title: 'Regla especial actualizada' });
        onSuccess?.();
      } else toast({ title: 'Error al actualizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { create, update };
}

export function useVacationPlanMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const invalidate = () => qc.invalidateQueries({ queryKey: GUARD_KEYS.vacationPlans });

  const create = useMutation({
    mutationFn: (dto: CreateGuardVacationPlanDto) => GuardVacationPlansAPI.create(dto),
    onSuccess: (res, dto) => {
      if (res.status === 'success') {
        invalidate();
        qc.invalidateQueries({ queryKey: GUARD_KEYS.vacationPlansByEmployee(dto.employeeId) });
        toast({ title: 'Plan de vacaciones creado' });
        onSuccess?.();
      } else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const update = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: UpdateGuardVacationPlanDto }) =>
      GuardVacationPlansAPI.update(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: ['guards', 'vacation-plans'] });
        toast({ title: 'Plan de vacaciones actualizado' });
        onSuccess?.();
      } else toast({ title: 'Error al actualizar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const approve = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: ApproveGuardVacationPlanDto }) =>
      GuardVacationPlansAPI.approve(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: ['guards', 'vacation-plans'] });
        toast({ title: 'Plan aprobado' });
        onSuccess?.();
      } else toast({ title: 'Error al aprobar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const submitToDirection = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: SubmitToDirectionDto }) =>
      GuardVacationPlansAPI.submitToDirection(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: ['guards', 'vacation-plans'] });
        toast({ title: 'Plan enviado a dirección' });
        onSuccess?.();
      } else toast({ title: 'Error al enviar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const reject = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: RejectGuardVacationPlanDto }) =>
      GuardVacationPlansAPI.reject(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: ['guards', 'vacation-plans'] });
        toast({ title: 'Plan rechazado' });
        onSuccess?.();
      } else toast({ title: 'Error al rechazar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { create, update, submitToDirection, approve, reject };
}

export function useVacationRequestMutations(onSuccess?: () => void) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const invalidate = () => qc.invalidateQueries({ queryKey: GUARD_KEYS.vacationRequests });

  const createChangeDates = useMutation({
    mutationFn: (dto: CreateChangeDatesRequestDto) => GuardVacationRequestsAPI.createChangeDates(dto),
    onSuccess: (res, dto) => {
      if (res.status === 'success') {
        invalidate();
        qc.invalidateQueries({ queryKey: GUARD_KEYS.vacationRequestsByEmployee(dto.employeeId) });
        toast({ title: 'Solicitud de cambio de fechas creada' });
        onSuccess?.();
      } else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const createAccumulate = useMutation({
    mutationFn: (dto: CreateAccumulateRequestDto) => GuardVacationRequestsAPI.createAccumulate(dto),
    onSuccess: (res, dto) => {
      if (res.status === 'success') {
        invalidate();
        qc.invalidateQueries({ queryKey: GUARD_KEYS.vacationRequestsByEmployee(dto.employeeId) });
        toast({ title: 'Solicitud de acumulación creada' });
        onSuccess?.();
      } else toast({ title: 'Error al crear', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const approve = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: ApproveGuardVacationRequestDto }) =>
      GuardVacationRequestsAPI.approve(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: ['guards', 'vacation-requests'] });
        toast({ title: 'Solicitud aprobada' });
        onSuccess?.();
      } else toast({ title: 'Error al aprobar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const submitToDirection = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: SubmitToDirectionDto }) =>
      GuardVacationRequestsAPI.submitToDirection(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: ['guards', 'vacation-requests'] });
        toast({ title: 'Solicitud enviada a dirección' });
        onSuccess?.();
      } else toast({ title: 'Error al enviar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  const reject = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: RejectGuardVacationRequestDto }) =>
      GuardVacationRequestsAPI.reject(id, dto),
    onSuccess: (res) => {
      if (res.status === 'success') {
        qc.invalidateQueries({ queryKey: ['guards', 'vacation-requests'] });
        toast({ title: 'Solicitud rechazada' });
        onSuccess?.();
      } else toast({ title: 'Error al rechazar', description: res.error.message, variant: 'destructive' });
    },
    onError: (e) => toast({ title: 'Error', description: parseApiError(e).message, variant: 'destructive' }),
  });

  return { createChangeDates, createAccumulate, submitToDirection, approve, reject };
}

// ─── Readiness Check ──────────────────────────────────────────────────────────

export function useGuardReadinessCheck(targetDate: string, enabled = true) {
  return useQuery({
    queryKey: GUARD_KEYS.readinessCheck(targetDate),
    queryFn: async () => {
      const res = await GuardShiftPlanningAPI.readinessCheck(targetDate);
      if (res.status === 'error') throw new Error(res.error.message);
      return res.data;
    },
    enabled: enabled && !!targetDate,
    // Es una validación de requisitos sobre parámetros que se editan en otras pantallas (periodos, asignaciones, patrones):
    // el valor por defecto global (staleTime Infinity) la dejaba congelada hasta recargar la página. Se vuelve a consultar
    // al abrir el panel y al volver a la ventana.
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
}
