import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Pantalla completa de un contenedor (Fullscreen API). Solo se ve ese elemento: sin menú ni encabezado de la aplicación.
 * `supported` es false en navegadores sin la API (p. ej. iPhone); en ese caso no se ofrece el botón.
 */
export function useFullscreen<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [active, setActive] = useState(false);
  const supported = typeof document !== "undefined" && document.fullscreenEnabled === true;

  useEffect(() => {
    const onChange = () => setActive(document.fullscreenElement !== null && document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggle = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (ref.current) {
        await ref.current.requestFullscreen();
      }
    } catch {
      setActive(document.fullscreenElement !== null);
    }
  }, []);

  return { ref, active, supported, toggle };
}
