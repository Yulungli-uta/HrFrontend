import { useMemo } from "react";
import { SearchableSelect } from "@/components/contracts/SearchableSelect";
import type { EventSummary } from "@/features/voting/types";

interface EventSearchPickerProps {
  events: EventSummary[];
  value: number | null;
  onChange: (eventId: number | null) => void;
  disabled?: boolean;
  isLoading?: boolean;
  label?: string;
}

/** Buscador de evento: se escribe el nombre, la lista se filtra y al elegir uno se carga su información. */
export function EventSearchPicker({ events, value, onChange, disabled, isLoading, label = "Evento" }: EventSearchPickerProps) {
  const items = useMemo(() => events.map((e) => ({ value: String(e.eventId), label: e.name })), [events]);

  return (
    <div className="space-y-1.5 sm:min-w-[22rem]">
      <span className="text-sm font-medium leading-none">{label}</span>
      <SearchableSelect
        value={value === null ? null : String(value)}
        items={items}
        placeholder={events.length === 0 && !isLoading ? "No hay eventos disponibles" : "Escriba o elija un evento"}
        searchPlaceholder="Escriba el nombre del evento…"
        emptyText="Ningún evento coincide."
        disabled={disabled}
        isLoading={isLoading}
        onChange={(v) => onChange(v === null ? null : Number(v))}
      />
    </div>
  );
}
