import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Fila compacta de un tiempo: etiqueta a la izquierda, minutos a la derecha y ayuda corta debajo. */
export default function PunchTimingRow({
  id,
  label,
  hint,
  value,
  max,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  max: number;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-1">
      <div className="flex items-start justify-between gap-3">
        <Label htmlFor={id} className="min-w-0 flex-1 pt-2 text-sm font-medium leading-tight">
          {label}
        </Label>
        <div className="flex shrink-0 items-center gap-1.5">
          <Input
            id={id}
            type="number"
            inputMode="numeric"
            min={0}
            max={max}
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            aria-describedby={`${id}-hint`}
            className="h-9 w-20 text-right tabular-nums"
          />
          <span className="text-sm text-muted-foreground">min</span>
        </div>
      </div>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}
