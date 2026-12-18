import { Button } from "@/components/ui/button";
import { WEEKDAY_OPTIONS } from "@/lib/attendanceControlFormat";

interface WeekdaysToggleProps {
  /** Máscara de 7 caracteres 0/1, lunes a domingo. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** Siete botones L M X J V S D para elegir los días de la semana. */
export function WeekdaysToggle({ value, onChange, disabled }: WeekdaysToggleProps) {
  const mask = value.padEnd(7, "0");

  const toggle = (index: number) => {
    const chars = mask.split("");
    chars[index] = chars[index] === "1" ? "0" : "1";
    onChange(chars.join(""));
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Días de la semana">
      {WEEKDAY_OPTIONS.map((day, index) => {
        const active = mask[index] === "1";
        return (
          <Button
            key={day.short}
            type="button"
            size="sm"
            variant={active ? "default" : "outline"}
            aria-pressed={active}
            aria-label={day.label}
            title={day.label}
            disabled={disabled}
            className="w-9 px-0"
            onClick={() => toggle(index)}
          >
            {day.short}
          </Button>
        );
      })}
    </div>
  );
}
