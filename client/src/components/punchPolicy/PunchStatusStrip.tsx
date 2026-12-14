import { AlertTriangle, Laptop, Timer, Wifi } from "lucide-react";
import { StatCard, type StatCardProps } from "@/components/ui/stat-card";
import { addDays, todayEcuador } from "@/lib/clock";
import type { PunchNetworkMode } from "@/types/punchPolicy";
import { useDeviceAlertCount, usePunchSettings } from "./punchQueries";

export type PunchControlTab = "network" | "device" | "timing" | "log";

const ALERT_DAYS = 7;

const MODE_STATUS: Record<PunchNetworkMode, { label: string; tone: StatCardProps["tone"] }> = {
  OFF: { label: "Sin control", tone: "primary" },
  AUDIT: { label: "Solo registra", tone: "info" },
  ENFORCE: { label: "Bloqueando", tone: "danger" },
};

/**
 * Franja de estado de solo lectura: muestra de un vistazo qué control está bloqueando y lleva a su pestaña.
 * Los modos se cambian únicamente dentro de cada pestaña, para no confundir un control con otro.
 */
export default function PunchStatusStrip({ onOpen }: { onOpen: (tab: PunchControlTab) => void }) {
  const settings = usePunchSettings();
  const today = todayEcuador();
  const alerts = useDeviceAlertCount(addDays(today, -(ALERT_DAYS - 1)), today);

  const network = MODE_STATUS[settings.data?.mode ?? "OFF"];
  const device = MODE_STATUS[settings.data?.deviceMode ?? "OFF"];
  const totalAlerts = (alerts.data?.registered ?? 0) + (alerts.data?.rejected ?? 0);

  return (
    <section aria-label="Estado de los controles de picada" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Red del campus"
        value={network.label}
        tone={network.tone}
        icon={Wifi}
        loading={settings.isLoading}
        hint={`${settings.data?.activeNetworks ?? 0} redes permitidas`}
        onClick={() => onOpen("network")}
        aria-label="Ver control por red del campus"
      />
      <StatCard
        label="Dispositivo compartido"
        value={device.label}
        tone={device.tone}
        icon={Laptop}
        loading={settings.isLoading}
        hint={`Ventana de ${settings.data?.deviceWindowMinutes ?? "—"} min`}
        onClick={() => onOpen("device")}
        aria-label="Ver control de dispositivo compartido"
      />
      <StatCard
        label={`Alertas de dispositivo (${ALERT_DAYS} días)`}
        value={totalAlerts}
        tone={totalAlerts > 0 ? "warning" : "success"}
        icon={AlertTriangle}
        loading={alerts.isLoading}
        hint={`Registradas: ${alerts.data?.registered ?? 0} · rechazadas: ${alerts.data?.rejected ?? 0}`}
        onClick={() => onOpen("device")}
        aria-label="Ver alertas de dispositivo compartido"
      />
      <StatCard
        label="Tiempos de picada"
        value={`${settings.data?.minIntervalMinutes ?? "—"} min`}
        tone="primary"
        icon={Timer}
        loading={settings.isLoading}
        hint={`Bloqueo entre picadas · aviso: ${settings.data?.confirmWindowMinutes ?? "—"} min`}
        onClick={() => onOpen("timing")}
        aria-label="Ver tiempos de picada"
      />
    </section>
  );
}
