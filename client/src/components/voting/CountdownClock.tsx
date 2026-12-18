import { countdownLevel, formatClock } from "@/features/voting/countdown";
import { cn } from "@/lib/utils";

interface CountdownClockProps {
  seconds: number;
  /** Tamaño del reloj: `xl` a todo el ancho (temporizador), `lg` en columna (proyector, presentación), `md` para el panel de control. */
  size?: "md" | "lg" | "xl";
  /** Colorea el reloj en los últimos 60 y 15 segundos. */
  warn?: boolean;
  className?: string;
}

const SIZE_CLASS = {
  md: "text-5xl sm:text-6xl",
  lg: "text-[clamp(4.5rem,13vw,13rem)]",
  xl: "text-[clamp(5rem,28vw,22rem)]",
} as const;

const LEVEL_CLASS = {
  normal: "text-foreground",
  warning: "text-warning",
  critical: "text-destructive",
} as const;

/** Reloj grande en formato mm:ss con color de advertencia. */
export function CountdownClock({ seconds, size = "md", warn = true, className }: CountdownClockProps) {
  const level = warn ? countdownLevel(seconds) : "normal";
  return (
    <p
      role="timer"
      aria-live="off"
      aria-label={`Tiempo restante ${formatClock(seconds)}`}
      className={cn("font-bold tabular-nums leading-none", SIZE_CLASS[size], LEVEL_CLASS[level], className)}
    >
      {formatClock(seconds)}
    </p>
  );
}
