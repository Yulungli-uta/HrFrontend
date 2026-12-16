import { StatusBadge } from "@/components/ui/status-badge";
import { EVENT_STATUS_LABEL, EVENT_STATUS_TONE } from "@/features/voting/labels";
import type { EventStatus } from "@/features/voting/types";

/** Estado de un evento de votación con su tono semántico. */
export function VotingStatusBadge({ status }: { status: EventStatus }) {
  return <StatusBadge tone={EVENT_STATUS_TONE[status]}>{EVENT_STATUS_LABEL[status]}</StatusBadge>;
}
