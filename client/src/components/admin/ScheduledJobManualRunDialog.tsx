// src/components/admin/ScheduledJobManualRunDialog.tsx
// Ejecución manual de las tareas que piden datos (rango de fechas, período, persona).
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ScheduledJobManualRunPanel from "@/components/admin/ScheduledJobManualRunPanel";
import type { ScheduledJobInfo } from "@/lib/api";

interface Props {
  job: ScheduledJobInfo | null;
  onClose: () => void;
}

export default function ScheduledJobManualRunDialog({ job, onClose }: Props) {
  return (
    <Dialog open={job !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        {job && (
          <>
            <DialogHeader>
              <DialogTitle>Ejecutar: {job.name}</DialogTitle>
              <DialogDescription>Ejecución manual sobre datos reales; el resultado inmediato se muestra aquí.</DialogDescription>
            </DialogHeader>
            <ScheduledJobManualRunPanel job={job} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
