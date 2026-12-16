import { useMemo } from "react";
import { Copy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { svgToDataUrl } from "./qrExport";

interface EventQrPanelProps {
  publicUrl: string | null;
  qrSvg: string | null;
  /** Texto cuando no hay URL pública configurada. */
  emptyMessage?: string;
  /** Texto cuando hay URL pero aún no hay QR (p. ej. el evento no está Listo). */
  noQrMessage?: string;
}

/** Vista previa del QR (`qrSvg`) y de la URL pública del evento. */
export function EventQrPanel({ publicUrl, qrSvg, emptyMessage, noQrMessage }: EventQrPanelProps) {
  const { toast } = useToast();
  const src = useMemo(() => (qrSvg ? svgToDataUrl(qrSvg) : null), [qrSvg]);

  const copy = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast({ title: "Enlace copiado" });
    } catch {
      toast({ title: "No se pudo copiar el enlace", variant: "destructive" });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Enlace público y QR</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {publicUrl ? (
          <>
            {src ? (
              <div className="mx-auto w-full max-w-[14rem] rounded-md border border-border bg-white p-2">
                <img src={src} alt="Código QR para votar" className="h-auto w-full" />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{noQrMessage ?? "El QR no está disponible por ahora."}</p>
            )}
            <p className="break-all text-center text-sm font-medium">{publicUrl}</p>
            <div className="flex justify-center">
              <Button type="button" variant="outline" size="sm" onClick={copy}>
                <Copy aria-hidden="true" /> Copiar enlace
              </Button>
            </div>
          </>
        ) : (
          <p className="alert-warning text-sm">
            {emptyMessage ?? "No hay URL pública configurada: el parámetro VOTING_PUBLIC_BASE_URL está vacío, por eso no se puede generar el QR."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
