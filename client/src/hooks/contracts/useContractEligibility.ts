import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ContractsRHAPI } from "@/lib/api/services/contracts";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { ContractEligibilityDto, ContractEligibilityParams } from "@/types/contract";

const DEBOUNCE_MS = 400;

/**
 * Evalúa en el servidor si la combinación persona + tipo + fechas permite crear/editar el contrato.
 * Solo consulta cuando `params` está completo (persona, tipo y ambas fechas válidas) y espera
 * 400 ms desde el último cambio para no consultar en cada tecla.
 */
export function useContractEligibility(params: ContractEligibilityParams | null, enabled = true) {
  const key = useMemo(() => (params ? JSON.stringify(params) : null), [params]);
  const debouncedKey = useDebouncedValue(key, DEBOUNCE_MS);

  const query = useQuery({
    queryKey: ["contract-eligibility", debouncedKey],
    queryFn: async (): Promise<ContractEligibilityDto> => {
      const res = await ContractsRHAPI.getEligibility(JSON.parse(debouncedKey as string) as ContractEligibilityParams);
      if (res.status !== "success") throw res.error;
      return res.data;
    },
    enabled: enabled && debouncedKey !== null && debouncedKey === key,
    staleTime: 0,
    gcTime: 60_000,
    retry: false,
  });

  const settled = debouncedKey === key;
  return {
    eligibility: settled && key !== null ? (query.data ?? null) : null,
    isChecking: key !== null && (!settled || query.isFetching),
    isError: settled && query.isError,
  };
}
