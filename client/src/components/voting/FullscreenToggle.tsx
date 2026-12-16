import { Maximize, Minimize } from "lucide-react";
import { Button } from "@/components/ui/button";

interface FullscreenToggleProps {
  active: boolean;
  supported: boolean;
  onToggle: () => void;
}

/** Botón para entrar o salir de pantalla completa. No se muestra si el navegador no la admite. */
export function FullscreenToggle({ active, supported, onToggle }: FullscreenToggleProps) {
  if (!supported) return null;
  return (
    <Button type="button" variant="outline" onClick={onToggle}>
      {active ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
      {active ? "Salir de pantalla completa" : "Pantalla completa"}
    </Button>
  );
}
