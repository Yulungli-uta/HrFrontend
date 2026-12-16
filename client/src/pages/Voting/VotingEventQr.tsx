// Votaciones > Eventos > Código QR: QR grande, URL pública, descargas, impresión y regeneración del código.
import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Copy, Download, FileImage, Printer, QrCode, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { parseApiError } from "@/lib/api/utils/error-handling";
import { useEventQr, useRegeneratePublicCode } from "@/features/voting/hooks";
import { formatEventRange } from "@/features/voting/labels";
import { ConfirmActionDialog } from "@/components/voting/ConfirmActionDialog";
import { downloadPng, downloadSvg, printQrSheet, svgToDataUrl } from "@/components/voting/qrExport";

export default function VotingEventQrPage({ id }: { id?: string }) {
  const eventId = Number(id);
  const validId = Number.isInteger(eventId) && eventId > 0;
  const { toast } = useToast();
  const [confirmRegen, setConfirmRegen] = useState(false);

  const query = useEventQr(validId ? eventId : null);
  const regenerate = useRegeneratePublicCode(eventId);
  const qr = query.data ?? null;
  const src = useMemo(() => (qr?.qrSvg ? svgToDataUrl(qr.qrSvg) : null), [qr?.qrSvg]);

  const fail = (title: string) => (error: unknown) =>
    toast({ title, description: parseApiError(error, "Intente de nuevo más tarde."), variant: "destructive" });

  const copy = async () => {
    if (!qr?.publicUrl) return;
    try {
      await navigator.clipboard.writeText(qr.publicUrl);
      toast({ title: "Enlace copiado" });
    } catch {
      toast({ title: "No se pudo copiar el enlace", variant: "destructive" });
    }
  };

  const print = () => {
    if (qr?.qrSvg && qr.publicUrl && !printQrSheet(qr.qrSvg, qr.name, qr.publicUrl)) {
      toast({ title: "El navegador bloqueó la ventana de impresión", description: "Permita las ventanas emergentes e intente de nuevo.", variant: "destructive" });
    }
  };

  const regen = () =>
    regenerate.mutate(undefined, {
      onSuccess: () => toast({ title: "Código regenerado", description: "El QR anterior dejó de funcionar." }),
      onError: fail("No se pudo regenerar el código"),
      onSettled: () => setConfirmRegen(false),
    });

  if (!validId) {
    return (
      <div className="container mx-auto p-4 sm:p-6">
        <p role="alert" className="alert-error text-sm">El identificador del evento no es válido.</p>
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-4 p-4 sm:p-6">
      <PageHeader
        title="Código QR"
        description={qr ? `${qr.name} · ${formatEventRange(qr.startsAt, qr.endsAt)}` : undefined}
        icon={<QrCode className="h-6 w-6" aria-hidden="true" />}
        actions={
          <Button variant="outline" asChild>
            <Link href={`/voting/events/${eventId}`}>
              <ArrowLeft aria-hidden="true" /> Volver al evento
            </Link>
          </Button>
        }
      />

      {query.isLoading && <Skeleton className="h-96 w-full" />}
      {query.isError && <p role="alert" className="alert-error text-sm">{parseApiError(query.error, "No se pudo obtener el QR.")}</p>}

      {qr && (
        <Card>
          <CardContent className="space-y-4 pt-6">
            {qr.publicUrl && src ? (
              <>
                <div className="mx-auto w-full max-w-[min(90vw,28rem)] rounded-lg border border-border bg-white p-3">
                  <img src={src} alt="Código QR para votar" className="h-auto w-full" />
                </div>
                <p className="break-all text-center text-base font-semibold sm:text-xl">{qr.publicUrl}</p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="outline" onClick={copy}>
                    <Copy aria-hidden="true" /> Copiar enlace
                  </Button>
                  <Button variant="outline" onClick={() => qr.qrSvg && downloadSvg(qr.qrSvg, qr.name)}>
                    <Download aria-hidden="true" /> Descargar SVG
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => qr.qrSvg && downloadPng(qr.qrSvg, qr.name).catch(fail("No se pudo generar el PNG"))}
                  >
                    <FileImage aria-hidden="true" /> Descargar PNG
                  </Button>
                  <Button variant="outline" onClick={print}>
                    <Printer aria-hidden="true" /> Imprimir
                  </Button>
                </div>
              </>
            ) : (
              <p role="status" className="alert-warning text-sm">
                No hay URL pública: configure el parámetro VOTING_PUBLIC_BASE_URL en Parámetros del Sistema para poder generar el QR.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 border-t border-border pt-4">
              <p className="text-sm text-muted-foreground">
                Código público: <span className="font-mono">{qr.publicCode}</span>
              </p>
              <Button variant="destructive" size="sm" onClick={() => setConfirmRegen(true)} disabled={regenerate.isPending}>
                <RefreshCw aria-hidden="true" /> Regenerar código
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <ConfirmActionDialog
        open={confirmRegen}
        title="¿Regenerar el código público?"
        description="El QR y el enlace actuales dejarán de funcionar: si ya se imprimieron o proyectaron, habrá que reemplazarlos. No es posible con una votación abierta."
        confirmLabel="Regenerar"
        busy={regenerate.isPending}
        onConfirm={regen}
        onCancel={() => setConfirmRegen(false)}
      />
    </div>
  );
}
