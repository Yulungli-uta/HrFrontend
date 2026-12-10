// Validación de tipo de archivo contra la lista `accept` de un <input type="file">.
// El selector del navegador ya filtra por `accept`, pero arrastrar y soltar no; esta función
// aplica en el cliente la misma regla que luego valida el servidor por directorio.

/** true si el archivo cumple `accept` (".pdf", "image/*", "application/pdf"); vacío o "*\/*" acepta todo. */
export function fileMatchesAccept(file: File, accept: string | undefined): boolean {
  const tokens = (accept ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (tokens.length === 0 || tokens.includes("*/*") || tokens.includes("*")) return true;
  const name = file.name.toLowerCase();
  const mime = (file.type || "").toLowerCase();
  return tokens.some((t) =>
    t.startsWith(".") ? name.endsWith(t)
      : t.endsWith("/*") ? mime.startsWith(t.slice(0, -1))
        : mime === t
  );
}
