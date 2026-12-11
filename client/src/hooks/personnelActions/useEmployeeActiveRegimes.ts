// src/hooks/personnelActions/useEmployeeActiveRegimes.ts
// Regímenes laborales ACTIVOS de un empleado (GET employee-labor-regimes/by-employee/{id}). Alimenta el selector
// "Régimen al que se aplica" del formulario de acción de personal cuando la persona tiene más de uno.
import { useQuery } from '@tanstack/react-query';
import { EmployeeLaborRegimesAPI } from '@/lib/api/services/employeeLaborRegimes';
import type { EmployeeLaborRegimeDto } from '@/lib/api/services/employeeLaborRegimes';

export function useEmployeeActiveRegimes(employeeId: number | null | undefined, enabled = true) {
  const id = Number(employeeId ?? 0);
  const query = useQuery({
    queryKey: ['employee-labor-regimes', id],
    queryFn: () => EmployeeLaborRegimesAPI.byEmployee(id),
    enabled: enabled && id > 0,
    staleTime: 30_000,
  });
  const all: EmployeeLaborRegimeDto[] = query.data?.status === 'success' ? query.data.data ?? [] : [];
  return {
    regimes: all.filter((r) => r.isActive),
    isLoading: query.isLoading,
    isError: query.isError,
  };
}
