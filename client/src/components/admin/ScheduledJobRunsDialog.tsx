// src/components/admin/ScheduledJobRunsDialog.tsx
// Ejecuciones registradas de una tarea (con filtros y paginación).
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ScheduledJobRunsPanel from "@/components/admin/ScheduledJobRunsPanel";
import type { ScheduledJobInfo } from "@/lib/api";

interface Props {
  job: ScheduledJobInfo | null;
  onClose: () => void;
}

export default function ScheduledJobRunsDialog({ job, onClose }: Props) {
  return (
    <Dialog open={job !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        {job && (
          <>
            <DialogHeader>
              <DialogTitle>Ejecuciones: {job.name}</DialogTitle>
              <DialogDescription>Cada corrida programada o manual queda registrada con su duración, origen y resultado.</DialogDescription>
            </DialogHeader>
            <ScheduledJobRunsPanel jobKey={job.key} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
