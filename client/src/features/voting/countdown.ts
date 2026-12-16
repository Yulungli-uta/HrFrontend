/**
 * Cuenta regresiva de la ventana de votación. La verdad es el `secondsRemaining` que calcula el servidor con la
 * hora de la base de datos; el cliente solo le resta el tiempo transcurrido (reloj monotónico) desde que llegó
 * esa respuesta. Nunca se compara contra la hora del equipo.
 */
import { useEffect, useRef, useState } from "react";

/** Segundos restantes (sin decimales, hacia arriba) a partir de la última lectura del servidor. */
export function remainingSeconds(serverSeconds: number, elapsedMs: number): number {
  if (!Number.isFinite(serverSeconds) || serverSeconds <= 0) return 0;
  const elapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  return Math.max(0, Math.ceil(serverSeconds - elapsed / 1000));
}

/** "mm:ss" (o "h:mm:ss" desde una hora). */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export type CountdownLevel = "normal" | "warning" | "critical";

/** Nivel de advertencia del cronómetro: crítico en los últimos 15 s, advertencia en los últimos 60 s. */
export function countdownLevel(seconds: number): CountdownLevel {
  if (seconds <= 15) return "critical";
  if (seconds <= 60) return "warning";
  return "normal";
}

const TICK_MS = 250;

/**
 * Segundos restantes que se actualizan solos. `syncKey` debe cambiar con cada respuesta nueva del servidor
 * (p. ej. `dataUpdatedAt` de React Query): en ese momento se toma la marca del reloj monotónico.
 * Con `serverSeconds` null (sin ventana abierta) devuelve null.
 */
export function useServerCountdown(serverSeconds: number | null, syncKey: unknown): number | null {
  const anchorRef = useRef<{ seconds: number | null; at: number }>({ seconds: serverSeconds, at: performance.now() });
  const [, setTick] = useState(0);

  // La marca se toma al renderizar con datos nuevos, antes de pintar, para no mostrar un valor desfasado.
  const lastKeyRef = useRef<unknown>(undefined);
  if (lastKeyRef.current !== syncKey) {
    lastKeyRef.current = syncKey;
    anchorRef.current = { seconds: serverSeconds, at: performance.now() };
  }

  const running = serverSeconds !== null && serverSeconds > 0;
  useEffect(() => {
    if (!running) return;
    const handle = window.setInterval(() => setTick((n) => n + 1), TICK_MS);
    return () => window.clearInterval(handle);
  }, [running, syncKey]);

  const { seconds, at } = anchorRef.current;
  if (seconds === null) return null;
  return remainingSeconds(seconds, performance.now() - at);
}
