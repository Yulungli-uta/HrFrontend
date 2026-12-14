// pages/PunchControl.tsx
// "Control de picadas": una pestaña por control (red del campus, dispositivo compartido), tiempos y bitácora.
// La UI solo administra; quien decide si una picada se acepta es el backend.
import { useLocation, useSearch } from "wouter";
import { ClipboardList, Laptop, ShieldCheck, Timer, Wifi } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/features/auth";
import { useActionPermission } from "@/hooks/useActionPermission";
import { ACTION_PERMISSIONS } from "@/features/actionPermissions";
import PunchStatusStrip, { type PunchControlTab } from "@/components/punchPolicy/PunchStatusStrip";
import PunchNetworkModeCard from "@/components/punchPolicy/PunchNetworkModeCard";
import PunchDeviceControlCard from "@/components/punchPolicy/PunchDeviceControlCard";
import PunchTimingCard from "@/components/punchPolicy/PunchTimingCard";
import PunchNetworksTab from "@/components/punchPolicy/PunchNetworksTab";
import ExternalPunchTab from "@/components/punchPolicy/ExternalPunchTab";
import PunchAccessLogTab from "@/components/punchPolicy/PunchAccessLogTab";

const TABS: PunchControlTab[] = ["network", "device", "timing", "log"];

export default function PunchControlPage() {
  const { can } = useActionPermission();
  const { user } = useAuth();
  const [location, navigate] = useLocation();
  const search = useSearch();
  // Si el servicio de autenticación no entrega la lista de permisos de acción (sesiones antiguas o servicios que aún
  // no la devuelven), no se esconden los controles: el backend exige los permisos de todas formas (403 con mensaje).
  const permissionsLoaded = Array.isArray(user?.actionPermissions);
  // Lista de IP, modo de red y tiempos: DITIC y administradores técnicos. Autorizaciones y dispositivo: administradores y RRHH.
  const canManageNetworks = permissionsLoaded ? can(ACTION_PERMISSIONS.PUNCH_NETWORK_MANAGE) : true;
  const canManagePolicies = permissionsLoaded ? can(ACTION_PERMISSIONS.PUNCH_POLICY_MANAGE) : true;

  // La pestaña abierta queda en la URL (?tab=device) para poder compartir el enlace directo.
  const requested = new URLSearchParams(search).get("tab") as PunchControlTab | null;
  const tab: PunchControlTab = requested && TABS.includes(requested) ? requested : "network";
  const openTab = (next: PunchControlTab) => navigate(`${location}?tab=${next}`, { replace: true });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Control de picadas"
        description="Desde dónde y desde qué dispositivo se puede registrar la asistencia"
        icon={<ShieldCheck className="h-6 w-6" aria-hidden="true" />}
      />

      <PunchStatusStrip onOpen={openTab} />

      <Tabs value={tab} onValueChange={(v) => openTab(v as PunchControlTab)}>
        <TabsList>
          <TabsTrigger value="network" className="gap-1.5">
            <Wifi className="h-4 w-4" aria-hidden="true" /> Control por red
          </TabsTrigger>
          <TabsTrigger value="device" className="gap-1.5">
            <Laptop className="h-4 w-4" aria-hidden="true" /> Dispositivo compartido
          </TabsTrigger>
          <TabsTrigger value="timing" className="gap-1.5">
            <Timer className="h-4 w-4" aria-hidden="true" /> Tiempos de picada
          </TabsTrigger>
          <TabsTrigger value="log" className="gap-1.5">
            <ClipboardList className="h-4 w-4" aria-hidden="true" /> Bitácora
          </TabsTrigger>
        </TabsList>

        <TabsContent value="network" className="mt-4 space-y-6">
          <PunchNetworkModeCard canManage={canManageNetworks} />
          <Tabs defaultValue="networks">
            <TabsList>
              <TabsTrigger value="networks">Redes del campus</TabsTrigger>
              <TabsTrigger value="external">Autorización de picada externa</TabsTrigger>
            </TabsList>
            <TabsContent value="networks" className="mt-4">
              <PunchNetworksTab canManage={canManageNetworks} />
            </TabsContent>
            <TabsContent value="external" className="mt-4">
              <ExternalPunchTab canManage={canManagePolicies} />
            </TabsContent>
          </Tabs>
        </TabsContent>

        <TabsContent value="device" className="mt-4 space-y-6">
          <PunchDeviceControlCard canManage={canManagePolicies} />
          <PunchAccessLogTab variant="device" />
        </TabsContent>

        <TabsContent value="timing" className="mt-4">
          <PunchTimingCard canManage={canManageNetworks} />
        </TabsContent>

        <TabsContent value="log" className="mt-4">
          <PunchAccessLogTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
