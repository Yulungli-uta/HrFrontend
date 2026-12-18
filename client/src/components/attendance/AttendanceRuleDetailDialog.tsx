import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { AttendanceRulesAPI } from "@/lib/api/services/attendanceControl";
import { unwrapServerMessage } from "@/lib/api";
import {
  dmy,
  dmyHm,
  errorText,
  hhmm,
  ruleStatusLabel,
  ruleStatusMeaning,
  ruleStatusTone,
  ruleSummaryText,
  weekdaysText,
} from "@/lib/attendanceControlFormat";
import { useRefTypes } from "@/hooks/useRefTypes";
import type { AttendanceRuleHistory } from "@/types/attendanceControl";

interface AttendanceRuleDetailDialogProps {
  ruleId: number | null;
  onOpenChange: (open: boolean) => void;
}

const EVENT_LABELS: Record<string, string> = {
  CREADA: "Se registró la regla",
  EDITADA: "Se modificó la regla",
  EXPEDIDA: "Se expidió: empieza a justificar en la asistencia",
  VENCIDA: "Venció al llegar a su fecha fin",
  CADUCADA: "Terminó antes de su fecha fin",
  ANULADA: "Se anuló: deja de justificar",
  ACTUALIZADA_ACCION: "Se actualizó por un cambio en la acción de personal",
};

const SOURCE_LABELS: Record<string, string> = {
  ACTION: "Acción de personal",
  MANUAL: "Registro manual",
  JOB: "Proceso automático",
  MIGRATION: "Carga inicial del sistema",
};

/** Campos del historial con nombre legible; los que no están aquí (identificadores internos) no se muestran. */
const FIELD_LABELS: Record<string, string> = {
  casetypeid: "Tipo de caso",
  statustypeid: "Estado",
  actionnumber: "Acción de personal",
  coveragetype: "Qué cubre",
  timefrom: "Hora desde",
  timeto: "Hora hasta",
  weekdays: "Días",
  startdate: "Desde",
  enddate: "Hasta",
  terminateddate: "Termina el",
  documentreference: "Documento de respaldo",
  notes: "Notas",
};

type RefTypeLite = { typeID?: number; typeId?: number; name: string; description?: string | null };

function parseJson(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    // Claves en minúsculas: el historial puede venir en PascalCase (SQL) o camelCase (API).
    return Object.fromEntries(Object.entries(parsed as Record<string, unknown>).map(([k, v]) => [k.toLowerCase(), v]));
  } catch {
    return {};
  }
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === "";
}

/** Valor de un campo del historial en texto entendible. */
function readable(key: string, value: unknown, refName: (id: unknown) => string): string {
  if (isEmpty(value)) return key === "enddate" ? "sin fecha fin" : "vacío";
  switch (key) {
    case "coveragetype":
      return value === "TIME_RANGE" ? "Una franja de horas" : "La jornada completa";
    case "timefrom":
    case "timeto":
      return hhmm(String(value));
    case "weekdays":
      return weekdaysText(String(value));
    case "startdate":
    case "enddate":
    case "terminateddate":
      return dmy(String(value));
    case "casetypeid":
    case "statustypeid":
      return refName(value);
    default:
      return String(value);
  }
}

/** Cambios de un evento en frases: solo campos con nombre legible y que realmente cambiaron. */
function changesOf(event: AttendanceRuleHistory, refName: (id: unknown) => string): string[] {
  const before = parseJson(event.beforeJson);
  const after = parseJson(event.afterJson);
  return Object.keys(FIELD_LABELS)
    .filter((key) => key in before || key in after)
    .filter((key) => JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null))
    .map((key) => {
      const label = FIELD_LABELS[key];
      const to = readable(key, after[key], refName);
      if (isEmpty(before[key])) return `${label}: ${to}`;
      return `${label}: cambió de ${readable(key, before[key], refName)} a ${to}`;
    });
}

/** Qué contiene un evento: una frase de alta, la lista de cambios o nada (los cambios de estado se explican con su título). */
function eventDetail(event: AttendanceRuleHistory, refName: (id: unknown) => string): { summary?: string; changes: string[] } {
  const before = parseJson(event.beforeJson);
  const after = parseJson(event.afterJson);
  const hasBefore = Object.keys(before).length > 0;
  if (!hasBefore) {
    if (event.eventType !== "CREADA" || Object.keys(after).length === 0) return { changes: [] };
    return {
      summary: `Se registró así: ${ruleSummaryText({
        coverageType: after.coveragetype as string,
        timeFrom: after.timefrom as string,
        timeTo: after.timeto as string,
        weekdays: after.weekdays as string,
        startDate: after.startdate as string,
        endDate: after.enddate as string,
      })}`,
      changes: [],
    };
  }
  if (event.eventType === "EDITADA" || event.eventType === "ACTUALIZADA_ACCION") {
    return { changes: changesOf(event, refName) };
  }
  return { changes: [] };
}

/** Quién registró el evento, en texto. */
function actorText(event: AttendanceRuleHistory): string {
  if (event.eventByName) return event.eventByName;
  return SOURCE_LABELS[event.eventSource] ?? event.eventSource;
}

/** Detalle de una regla con la línea de tiempo de su historial. */
export function AttendanceRuleDetailDialog({ ruleId, onOpenChange }: AttendanceRuleDetailDialogProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["attendance-rules", "detail", ruleId],
    queryFn: async () => unwrapServerMessage(await AttendanceRulesAPI.detail(ruleId as number)),
    enabled: ruleId !== null,
  });

  const rule = data?.rule;
  const history = data?.history ?? [];

  const { data: refTypesData } = useRefTypes({ enabled: ruleId !== null });
  const refList: RefTypeLite[] =
    refTypesData?.status === "success" && Array.isArray(refTypesData.data) ? (refTypesData.data as RefTypeLite[]) : [];
  const refName = (id: unknown): string => {
    const t = refList.find((r) => (r.typeID ?? r.typeId) === Number(id));
    return t ? t.description || t.name : String(id);
  };

  return (
    <Dialog open={ruleId !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>Regla de asistencia</DialogTitle>
          <DialogDescription>Qué horas o días justifica esta regla, por qué existe y todo lo que le ha pasado.</DialogDescription>
        </DialogHeader>

        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando…
          </div>
        )}

        {error && (
          <div className="alert-error rounded-md border p-3 text-sm" role="alert">
            {errorText(error)}
          </div>
        )}

        {rule && (
          <div className="max-h-[65dvh] min-h-0 space-y-5 overflow-y-auto pr-1">
            <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={ruleStatusTone(rule.statusName)}>{ruleStatusLabel(rule.statusName)}</StatusBadge>
                <span className="text-sm text-muted-foreground">{ruleStatusMeaning(rule.statusName)}</span>
              </div>
              <p className="text-sm">
                <span className="font-medium">Justifica: </span>
                {ruleSummaryText(rule)}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Info label="Empleado" value={`${rule.employeeName ?? `Empleado ${rule.employeeId}`}${rule.employeeIdCard ? ` · ${rule.employeeIdCard}` : ""}`} />
              <Info label="Motivo de la regla" value={rule.caseTypeLabel ?? rule.caseTypeName ?? "—"} />
              <Info label="Horario que cubre" value={rule.coverageType === "TIME_RANGE" ? `De ${hhmm(rule.timeFrom)} a ${hhmm(rule.timeTo)}` : "La jornada completa"} />
              <Info label="Días" value={capitalize(weekdaysText(rule.weekdays))} />
              <Info label="Vigencia" value={rule.endDate ? `Del ${dmy(rule.startDate)} al ${dmy(rule.endDate)}` : `Desde el ${dmy(rule.startDate)}, sin fecha fin`} />
              <Info label="Origen" value={originText(rule)} />
              {rule.actionTypeName ? <Info label="Tipo de acción de personal" value={rule.actionTypeName} /> : null}
              <Info label="Documento de respaldo" value={rule.documentReference ?? "—"} />
              {rule.terminatedDate ? <Info label="Terminó el" value={dmy(rule.terminatedDate)} /> : null}
              {rule.terminatedReason ? <Info label="Motivo del término" value={rule.terminatedReason} /> : null}
              {rule.terminatedByActionNumber ? <Info label="Terminada por la acción" value={rule.terminatedByActionNumber} /> : null}
              {rule.annulledReason ? <Info label="Motivo de anulación" value={rule.annulledReason} /> : null}
              {rule.notes ? <Info label="Notas" value={rule.notes} /> : null}
              {rule.isManuallyModified ? (
                <Info label="Modificada a mano" value={`Última edición: ${dmyHm(rule.lastManualEditAt)}`} />
              ) : null}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Historial</h3>
              {history.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin eventos registrados.</p>
              ) : (
                <ol className="space-y-3 border-l border-border pl-4">
                  {history.map((event) => {
                    const detail = eventDetail(event, refName);
                    return (
                      <li key={event.historyId} className="relative">
                        <span className="absolute -left-[1.3rem] top-1.5 h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                        <p className="text-sm font-medium">{EVENT_LABELS[event.eventType] ?? event.eventType}</p>
                        <p className="text-xs text-muted-foreground">
                          {dmyHm(event.eventAt)} · {actorText(event)}
                        </p>
                        {event.reason ? <p className="mt-1 text-sm break-words">{event.reason}</p> : null}
                        {detail.summary ? <p className="mt-1 text-sm text-muted-foreground break-words">{detail.summary}</p> : null}
                        {detail.changes.length > 0 && (
                          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm text-muted-foreground">
                            {detail.changes.map((c) => (
                              <li key={c} className="break-words">{c}</li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Origen de la regla en texto: acción de personal, registro manual o carga inicial. */
function originText(rule: { origin: string; actionNumber?: string | null }): string {
  if (rule.origin === "ACTION") return rule.actionNumber ? `Acción de personal ${rule.actionNumber}` : "Acción de personal";
  if (rule.origin === "MIGRATION") return rule.actionNumber ? `Carga inicial desde la acción ${rule.actionNumber}` : "Carga inicial del sistema";
  return "Registro manual de Talento Humano";
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm break-words">{value}</p>
    </div>
  );
}
