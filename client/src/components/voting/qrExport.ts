/** Utilidades de exportación del QR: el SVG del servidor nunca se inserta como HTML, solo como imagen. */
import { downloadBlob } from "@/lib/api";

export const svgToDataUrl = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

const safeFileName = (name: string): string => name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "evento";

export function downloadSvg(svg: string, eventName: string): void {
  downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `qr-${safeFileName(eventName)}.svg`);
}

/** Convierte el SVG a PNG de 1024 px (cuadrado, fondo blanco) en un canvas del navegador. */
export function downloadPng(svg: string, eventName: string, size = 1024): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("El navegador no permite generar la imagen."));
        return;
      }
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, size, size);
      context.drawImage(image, 0, 0, size, size);
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("No se pudo generar el PNG."));
          return;
        }
        downloadBlob(blob, `qr-${safeFileName(eventName)}.png`);
        resolve();
      }, "image/png");
    };
    image.onerror = () => reject(new Error("No se pudo leer el QR del servidor."));
    image.src = svgToDataUrl(svg);
  });
}

/** Abre una hoja imprimible (nombre, QR y URL) construida con el DOM, sin HTML interpolado. */
export function printQrSheet(svg: string, eventName: string, publicUrl: string): boolean {
  const win = window.open("", "_blank");
  if (!win) return false;
  const doc = win.document;
  doc.title = `QR - ${eventName}`;
  const style = doc.createElement("style");
  style.textContent = "body{font-family:Arial,sans-serif;text-align:center;margin:2rem}h1{font-size:2rem}img{width:70vmin;max-width:600px}p{font-size:1.5rem;word-break:break-all}";
  doc.head.appendChild(style);
  const title = doc.createElement("h1");
  title.textContent = eventName;
  const img = doc.createElement("img");
  img.alt = "Código QR para votar";
  img.src = svgToDataUrl(svg);
  const hint = doc.createElement("p");
  hint.textContent = "Escanea para votar";
  const url = doc.createElement("p");
  url.textContent = publicUrl;
  doc.body.append(title, hint, img, url);
  img.onload = () => {
    win.focus();
    win.print();
  };
  return true;
}
