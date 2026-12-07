import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatDateTime } from "@/lib/clock";
import type { ActiveSessionInfo } from "../services/sessionConflict";

interface SessionConflictDialogProps {
  info: ActiveSessionInfo | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Aviso de sesión única: ya hay una sesión activa y continuar cierra la otra. */
export function SessionConflictDialog({ info, onConfirm, onCancel }: SessionConflictDialogProps) {
  const since = info?.lastActivityAt ?? info?.startedAt;
  return (
    <AlertDialog open={info !== null} onOpenChange={(open) => { if (!open) onCancel(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ya tiene una sesión activa</AlertDialogTitle>
          <AlertDialogDescription>
            Su usuario tiene una sesión abierta en otro dispositivo o navegador. Si continúa, esa sesión se cerrará.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {info && (info.deviceInfo || info.ipAddress || since) && (
          <ul className="space-y-1 rounded-md border bg-muted/40 p-3 text-sm">
            {info.deviceInfo && <li><span className="text-muted-foreground">Dispositivo: </span>{info.deviceInfo}</li>}
            {info.ipAddress && <li><span className="text-muted-foreground">Dirección IP: </span>{info.ipAddress}</li>}
            {since && <li><span className="text-muted-foreground">Última actividad: </span>{formatDateTime(since)}</li>}
          </ul>
        )}
        <AlertDialogFooter className="flex-wrap gap-2">
          <AlertDialogCancel onClick={onCancel}>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Continuar y cerrar la otra sesión</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
