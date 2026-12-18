import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WeekdaysToggle } from "@/components/attendance/WeekdaysToggle";

interface AttendanceRangeFieldsProps {
  enabled: boolean;
  timeFrom: string;
  timeTo: string;
  /** Máscara de 7 caracteres 0/1, lunes a domingo. */
  weekdays: string;
  /** Mensaje de validación ya calculado (vacío si es válido). */
  error?: string;
  disabled?: boolean;
  onEnabledChange: (enabled: boolean) => void;
  onTimeFromChange: (value: string) => void;
  onTimeToChange: (value: string) => void;
  onWeekdaysChange: (value: string) => void;
}

/**
 * Rango de horas y días de asistencia que cubre una acción de personal (alimenta las reglas de asistencia).
 * Componente de presentación: el formulario padre guarda los valores y valida.
 */
export function AttendanceRangeFields({
  enabled,
  timeFrom,
  timeTo,
  weekdays,
  error,
  disabled,
  onEnabledChange,
  onTimeFromChange,
  onTimeToChange,
  onWeekdaysChange,
}: AttendanceRangeFieldsProps) {
  return (
    <div className="space-y-3 sm:col-span-2">
      <div className="flex items-center gap-2">
        <Checkbox
          id="attendance-range-enabled"
          checked={enabled}
          disabled={disabled}
          onCheckedChange={(checked) => onEnabledChange(!!checked)}
        />
        <Label htmlFor="attendance-range-enabled" className="cursor-pointer select-none">
          Especificar rango de horas
        </Label>
      </div>
      {!enabled && (
        <p className="text-xs text-muted-foreground">
          Sin rango, la acción cubre el día completo en los días de su vigencia.
        </p>
      )}

      {enabled && (
        <div className="space-y-3 rounded-md border border-border p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="attendance-time-from">
                Hora desde <span className="text-destructive">*</span>
              </Label>
              <Input
                id="attendance-time-from"
                type="time"
                value={timeFrom}
                onChange={(e) => onTimeFromChange(e.target.value)}
                disabled={disabled}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="attendance-time-to">
                Hora hasta <span className="text-destructive">*</span>
              </Label>
              <Input
                id="attendance-time-to"
                type="time"
                value={timeTo}
                onChange={(e) => onTimeToChange(e.target.value)}
                disabled={disabled}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Días de la semana</Label>
            <WeekdaysToggle value={weekdays} onChange={onWeekdaysChange} disabled={disabled} />
          </div>
          {error ? (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
