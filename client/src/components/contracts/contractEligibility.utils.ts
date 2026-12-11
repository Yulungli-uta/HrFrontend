import type { ContractEligibilityDto, ContractSuggestedAction } from "@/types/contract";

/** Mínimo de caracteres de la justificación de un contrato en paralelo (igual que el backend). */
export const PARALLEL_JUSTIFICATION_MIN_LENGTH = 20;

/** Id del recuadro "Horas contratadas" del formulario de contrato (lo realza la regla REQUIRE_HOURS). */
export const CONTRACT_HOURS_FIELD_ID = "contract-hours-field";

/**
 * Si el error HTTP es el 409 de elegibilidad del backend (ProblemDetails con `rule`),
 * lo convierte al mismo modelo que devuelve GET /contracts/eligibility; si no, devuelve null.
 */
export function extractEligibilityConflict(error: unknown): ContractEligibilityDto | null {
  if (!error || typeof error !== "object") return null;
  const err = error as { code?: unknown; message?: unknown; details?: unknown };
  if (err.code !== 409) return null;
  const body = (err.details && typeof err.details === "object" ? err.details : null) as Record<string, unknown> | null;
  const extensions = (body?.extensions && typeof body.extensions === "object" ? body.extensions : body) as Record<string, unknown> | null;
  const rule = extensions?.rule;
  if (typeof rule !== "string" || !rule) return null;

  const num = (v: unknown): number | null => (typeof v === "number" ? v : null);
  const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

  return {
    allowed: false,
    requiresJustification: false,
    rule,
    message: str(body?.detail) ?? (typeof err.message === "string" ? err.message : null),
    suggestedAction: (str(extensions?.suggestedAction) as ContractSuggestedAction | null) ?? null,
    blockingContractId: num(extensions?.blockingContractId),
    blockingContractCode: str(extensions?.blockingContractCode),
    addendumTargetContractId: num(extensions?.addendumTargetContractId),
    relatedContracts: [],
  };
}

/** Un contrato solo puede guardarse si la evaluación lo permite y, de pedirse, trae la justificación completa. */
export function isEligibilitySatisfied(
  eligibility: ContractEligibilityDto | null,
  justification: string
): boolean {
  if (!eligibility) return true;
  if (!eligibility.allowed) return false;
  if (eligibility.requiresJustification) {
    return justification.trim().length >= PARALLEL_JUSTIFICATION_MIN_LENGTH;
  }
  return true;
}
