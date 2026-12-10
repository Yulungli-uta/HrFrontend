// src/hooks/contracts/useParentContract.ts
// Contrato original de una adenda (ParentID), para comparar qué cambia. Comparte caché con el detalle.
import { useQuery } from '@tanstack/react-query';
import { ContractsRHAPI } from '@/lib/api/services/contracts';

export function useParentContract(parentId: number | null | undefined) {
  const enabled = !!parentId && parentId > 0;
  const query = useQuery({
    queryKey: ['contract-detail', parentId],
    queryFn: () => ContractsRHAPI.getById(parentId!),
    enabled,
    staleTime: 30_000,
  });
  return {
    parent: query.data?.status === 'success' ? query.data.data : null,
    isLoading: enabled && query.isLoading,
    isError: enabled && (query.isError || query.data?.status === 'error'),
  };
}
