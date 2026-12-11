import { useLocation } from "wouter";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { workflowStatusLabel, workflowStatusTone } from "@/lib/workflowStatus";
import { formatDate } from "@/lib/clock";
import type { ContractEligibilityDto } from "@/types/contract";
import { CONTRACT_HOURS_FIELD_ID, PARALLEL_JUSTIFICATION_MIN_LENGTH } from "./contractEligibility.utils";

const INDEFINITE_END = "9999-12-31";

/** Fecha dd/mm/aaaa (el formato corto por defecto de es-EC muestra "6/8/2026"). */
const formatDmy = (value: string) =>
  formatDate(value, "es-EC", { day: "2-digit", month: "2-digit", year: "numeric" });

const focusHoursField = () => {
  const el = document.getElementById(CONTRACT_HOURS_FIELD_ID);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus({ preventScroll: true });
};

export function ContractEligibilityPanel(props: {
  eligibility: ContractEligibilityDto | null;
  isChecking: boolean;
  justification: string;
  onJustificationChange: (value: string) => void;
  /** Abre el flujo de creación de adenda del contrato indicado (lo resuelve el diálogo). */
  onCreateAddendum: (parentId: number, parentCode: string | null) => void;
  /** Se invoca justo antes de navegar a otro contrato (el diálogo se cierra). */
  onBeforeNavigate: () => void;
}) {
  const { eligibility, isChecking, justification, onJustificationChange, onCreateAddendum, onBeforeNavigate } = props;
  const [, navigate] = useLocation();

  if (!eligibility) {
    return isChecking ? (
      <div className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Verificando contratos de la persona...
      </div>
    ) : null;
  }

  const goTo = (path: string) => {
    onBeforeNavigate();
    navigate(path);
  };

  const blockingId = eligibility.blockingContractId ?? null;
  const blockingCode = eligibility.blockingContractCode ?? (blockingId ? `#${blockingId}` : "");
  const targetId = eligibility.addendumTargetContractId ?? blockingId;
  const action = eligibility.suggestedAction ?? null;
  const justificationLength = justification.trim().length;
  const justificationMissing = justificationLength < PARALLEL_JUSTIFICATION_MIN_LENGTH;

  return (
    <div className="space-y-3">
      {!eligibility.allowed && (
        <div className="alert-warning rounded-md border p-3 text-sm space-y-3" role="alert">
          <p className="break-words">{eligibility.message ?? "No se puede crear el contrato con estos datos."}</p>
          {eligibility.rule === "REQUIRE_HOURS" && (
            <p className="text-xs break-words">
              Las horas contratadas salen de la solicitud del contrato: complételas allí (o elija una solicitud que las tenga) para poder continuar.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {eligibility.rule === "REQUIRE_HOURS" && (
              <Button type="button" size="sm" variant="outline" onClick={focusHoursField}>
                Ir a Horas contratadas
              </Button>
            )}
            {action === "EDIT_OPEN" && blockingId && (
              <Button type="button" size="sm" onClick={() => goTo(`/contracts/${blockingId}?action=edit`)}>
                Editar contrato {blockingCode}
              </Button>
            )}
            {action === "VIEW_OPEN" && blockingId && (
              <Button type="button" size="sm" onClick={() => goTo(`/contracts/${blockingId}`)}>
                Ver contrato {blockingCode}
              </Button>
            )}
            {action === "CREATE_ADDENDUM" && targetId && (
              <>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onCreateAddendum(targetId, blockingCode || null)}
                >
                  Crear adenda de {blockingCode || `#${targetId}`}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => goTo(`/contracts/${targetId}?action=terminate`)}
                >
                  Terminar anticipadamente
                </Button>
              </>
            )}
            {action === "USE_LATEST_ADDENDUM" && targetId && (
              <Button type="button" size="sm" onClick={() => goTo(`/contracts/${targetId}`)}>
                Ir al último {blockingCode || `#${targetId}`}
              </Button>
            )}
            {action === "TERMINATE_EARLY" && blockingId && (
              <Button type="button" size="sm" variant="outline" onClick={() => goTo(`/contracts/${blockingId}?action=terminate`)}>
                Terminar anticipadamente
              </Button>
            )}
          </div>
        </div>
      )}

      {eligibility.allowed && eligibility.requiresJustification && (
        <div className="alert-info rounded-md border p-3 text-sm space-y-3" role="status">
          <p>
            {eligibility.message ?? "La persona ya tiene un contrato vigente de otro régimen que se cruza con estas fechas."}
            {eligibility.weeklyHoursInUse != null && eligibility.maxWeeklyHours != null && (
              <> Horas semanales: {eligibility.weeklyHoursInUse} en uso de un máximo de {eligibility.maxWeeklyHours}.</>
            )}
          </p>
          <div className="space-y-2">
            <Label htmlFor="parallel-justification">
              Justificación del contrato en paralelo <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="parallel-justification"
              value={justification}
              onChange={(e) => onJustificationChange(e.target.value)}
              rows={3}
              placeholder="Explique por qué la persona tendrá dos contratos simultáneos..."
              className="bg-card"
            />
            <p className={`text-xs ${justificationMissing ? "text-destructive" : "text-muted-foreground"}`}>
              {justificationLength}/{PARALLEL_JUSTIFICATION_MIN_LENGTH} caracteres como mínimo
            </p>
          </div>
        </div>
      )}

      {eligibility.relatedContracts.length > 0 && (
        <div className="rounded-md border bg-card p-3 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Contratos abiertos o vigentes de la persona</p>
          <ul className="space-y-2">
            {eligibility.relatedContracts.map((c) => (
              <li key={c.contractId} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-sm">
                <div className="min-w-0">
                  <p className="font-medium break-words">
                    {c.contractCode}
                    {c.isAddendum && <span className="ml-2 text-xs font-normal text-muted-foreground">Adenda</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[
                      c.laborRegimeName,
                      `${formatDmy(c.startDate)} - ${c.endDate.slice(0, 10) === INDEFINITE_END ? "Indefinido" : formatDmy(c.endDate)}`,
                      c.contractedHours != null ? `${c.contractedHours} h/sem` : null,
                    ].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <StatusBadge label={workflowStatusLabel(c.status)} tone={workflowStatusTone(c.status)} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
