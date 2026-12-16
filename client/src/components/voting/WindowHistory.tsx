import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDateTime } from "@/lib/clock";
import { CLOSE_REASON_LABEL } from "@/features/voting/labels";
import type { VotingWindow } from "@/features/voting/types";

interface WindowHistoryProps {
  windows: VotingWindow[];
}

function windowState(w: VotingWindow): { label: string; tone: "success" | "neutral" } {
  if (w.closedAt === null && w.secondsRemaining > 0) return { label: "Abierta", tone: "success" };
  return { label: "Cerrada", tone: "neutral" };
}

/** Historial de ventanas de votación (sin conteos). */
export function WindowHistory({ windows }: WindowHistoryProps) {
  if (windows.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Aún no se ha abierto ninguna votación.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Tipo</TableHead>
          <TableHead>Estado</TableHead>
          <TableHead>Apertura</TableHead>
          <TableHead>Cierre previsto</TableHead>
          <TableHead>Cierre real</TableHead>
          <TableHead>Motivo</TableHead>
          <TableHead>Abierta por</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {windows.map((w) => {
          const state = windowState(w);
          return (
            <TableRow key={w.windowId}>
              <TableCell>
                <StatusBadge tone={w.isTest ? "warning" : "primary"}>{w.isTest ? "Prueba" : "Real"}</StatusBadge>
              </TableCell>
              <TableCell>
                <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
              </TableCell>
              <TableCell>{formatDateTime(w.openedAt)}</TableCell>
              <TableCell>{formatDateTime(w.closesAt)}</TableCell>
              <TableCell>{w.closedAt ? formatDateTime(w.closedAt) : "—"}</TableCell>
              <TableCell>{w.closeReason ? CLOSE_REASON_LABEL[w.closeReason] ?? w.closeReason : "—"}</TableCell>
              <TableCell className="break-words">{w.openedBy}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
