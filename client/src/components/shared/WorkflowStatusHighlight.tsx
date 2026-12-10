// src/components/shared/WorkflowStatusHighlight.tsx
// Estado destacado de un trámite concluido (acción o contrato): se reconoce de un vistazo, sin leer un párrafo.
import { CheckCircle2, Clock, XCircle, type LucideIcon } from 'lucide-react';
import { TONE_CLASSES, type StatusTone } from '@/components/shared/StatusBadge';
import { workflowStatusLabel, workflowStatusTone } from '@/lib/workflowStatus';

const ICONS: Record<StatusTone, LucideIcon> = {
  success: CheckCircle2,
  primary: CheckCircle2,
  warning: Clock,
  muted: Clock,
  destructive: XCircle,
};

type Props = {
  status: string;
  /** Línea corta bajo el estado (p. ej. dónde se hacen los cambios). */
  hint?: string;
};

export function WorkflowStatusHighlight({ status, hint }: Props) {
  const tone = workflowStatusTone(status);
  const Icon = ICONS[tone];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-base font-semibold ${TONE_CLASSES[tone]}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
        {workflowStatusLabel(status)}
      </span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}
