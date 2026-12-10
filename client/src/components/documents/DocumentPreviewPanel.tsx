// src/components/documents/DocumentPreviewPanel.tsx
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PdfPreviewModal } from '@/components/reports/PdfPreviewModal';
import { FileText, Download, Printer, Eye, Loader2 } from 'lucide-react';

type Props = {
  pdfBase64?: string | null;
  fileName?: string | null;
  generatedDocumentId?: number | null;
  /** Regenera el documento desde la plantilla para volver a obtener el PDF en memoria */
  onRegenerate?: () => void;
  isRegenerating?: boolean;
};

function base64ToBlob(base64: string, mimeType = 'application/pdf'): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export function DocumentPreviewPanel({
  pdfBase64,
  fileName,
  generatedDocumentId,
  onRegenerate,
  isRegenerating,
}: Props) {
  const [previewOpen, setPreviewOpen] = useState(false);

  const hasDocument = !!pdfBase64 || !!generatedDocumentId;
  const displayName = fileName ?? 'documento-accion-personal.pdf';

  const openPreview = () => {
    if (pdfBase64) setPreviewOpen(true);
  };

  const handleDownload = () => {
    if (!pdfBase64) return;
    const blob = base64ToBlob(pdfBase64);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = displayName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (!pdfBase64) return;
    const blob = base64ToBlob(pdfBase64);
    const url = URL.createObjectURL(blob);
    const win = window.open(url);
    if (win) win.onload = () => win.print();
  };

  if (!hasDocument) return null;

  return (
    <>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Documento Generado
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* estilo-ok: botones-sin-salto — en móvil los botones muestran solo el icono (texto hidden sm:inline) */}
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground truncate">{displayName}</p>

            {/* estilo-ok: botones-sin-salto — en móvil los botones muestran solo el icono (texto hidden sm:inline) */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Documento disponible en memoria: mostrar acciones completas */}
              {pdfBase64 && (
                <>
                  <Button variant="outline" size="sm" onClick={openPreview} aria-label="Vista previa">
                    <Eye className="h-4 w-4" />
                    <span className="ml-1 hidden sm:inline">Vista previa</span>
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleDownload} aria-label="Descargar">
                    <Download className="h-4 w-4" />
                    <span className="ml-1 hidden sm:inline">Descargar</span>
                  </Button>
                  <Button variant="outline" size="sm" onClick={handlePrint} aria-label="Imprimir">
                    <Printer className="h-4 w-4" />
                    <span className="ml-1 hidden sm:inline">Imprimir</span>
                  </Button>
                </>
              )}

              {/* Documento existe en BD pero no en memoria: regenerar para obtener el PDF */}
              {!pdfBase64 && generatedDocumentId && onRegenerate && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onRegenerate}
                  disabled={isRegenerating}
                >
                  {isRegenerating
                    ? <Loader2 className="h-4 w-4 animate-spin" />
                    : <FileText className="h-4 w-4" />}
                  <span className="ml-1 hidden sm:inline">Regenerar</span>
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Visor único del sistema (el mismo de los firmados y de los reportes). */}
      <PdfPreviewModal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        base64Data={pdfBase64 ?? null}
        reportName={displayName}
        description="Previsualización del documento antes de confirmarlo."
        onDownload={handleDownload}
        onPrint={handlePrint}
      />
    </>
  );
}
