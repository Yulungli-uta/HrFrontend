import { useCallback, useEffect, useRef, useState } from "react";

const TICK_MS = 200;

export interface StageTimer {
  /** Segundos restantes, sin decimales y hacia arriba. */
  seconds: number;
  running: boolean;
  finished: boolean;
  start: () => void;
  pause: () => void;
  /** Vuelve al tiempo inicial y detiene el cronómetro. */
  reset: () => void;
  /** Suma tiempo al cronómetro (también si está corriendo). */
  addSeconds: (amount: number) => void;
}

/**
 * Cronómetro de escenario local: cuenta hacia atrás desde `initialSeconds` con el reloj monotónico del navegador.
 * No habla con el servidor ni afecta la votación. Al cambiar `initialSeconds` (otro grupo) se reinicia.
 */
export function useStageTimer(initialSeconds: number): StageTimer {
  const [remainingMs, setRemainingMs] = useState(initialSeconds * 1000);
  const [running, setRunning] = useState(false);
  const anchor = useRef({ at: 0, remainingMs: initialSeconds * 1000 });

  useEffect(() => {
    setRunning(false);
    setRemainingMs(initialSeconds * 1000);
    anchor.current = { at: 0, remainingMs: initialSeconds * 1000 };
  }, [initialSeconds]);

  useEffect(() => {
    if (!running) return;
    const handle = window.setInterval(() => {
      const left = Math.max(0, anchor.current.remainingMs - (performance.now() - anchor.current.at));
      setRemainingMs(left);
      if (left === 0) setRunning(false);
    }, TICK_MS);
    return () => window.clearInterval(handle);
  }, [running]);

  const start = useCallback(() => {
    if (remainingMs <= 0) return;
    anchor.current = { at: performance.now(), remainingMs };
    setRunning(true);
  }, [remainingMs]);

  const pause = useCallback(() => {
    const left = Math.max(0, anchor.current.remainingMs - (performance.now() - anchor.current.at));
    setRemainingMs(left);
    setRunning(false);
  }, []);

  const reset = useCallback(() => {
    setRunning(false);
    setRemainingMs(initialSeconds * 1000);
    anchor.current = { at: 0, remainingMs: initialSeconds * 1000 };
  }, [initialSeconds]);

  const addSeconds = useCallback(
    (amount: number) => {
      if (running) {
        const left = Math.max(0, anchor.current.remainingMs - (performance.now() - anchor.current.at)) + amount * 1000;
        anchor.current = { at: performance.now(), remainingMs: left };
        setRemainingMs(left);
      } else {
        setRemainingMs((ms) => ms + amount * 1000);
      }
    },
    [running]
  );

  return { seconds: Math.ceil(remainingMs / 1000), running, finished: remainingMs <= 0, start, pause, reset, addSeconds };
}
