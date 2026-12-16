import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { EventSummary } from "@/features/voting/types";

interface EventPickerProps {
  id: string;
  events: EventSummary[];
  value: number | null;
  onChange: (eventId: number | null) => void;
  disabled?: boolean;
  label?: string;
}

/** Selector de evento para las pantallas de Control, Resultados, Proyector y Temporizador. */
export function EventPicker({ id, events, value, onChange, disabled, label = "Evento" }: EventPickerProps) {
  return (
    <div className="space-y-1.5 sm:min-w-[18rem]">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value === null ? "" : String(value)} onValueChange={(v) => onChange(v === "" ? null : Number(v))} disabled={disabled}>
        <SelectTrigger id={id}>
          <SelectValue placeholder={events.length === 0 ? "No hay eventos disponibles" : "Seleccione un evento"} />
        </SelectTrigger>
        <SelectContent>
          {events.map((e) => (
            <SelectItem key={e.eventId} value={String(e.eventId)}>
              {e.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
