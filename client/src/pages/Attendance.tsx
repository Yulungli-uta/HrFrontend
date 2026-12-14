import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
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
import { useMyPunchAccess } from "@/components/punchPolicy/punchQueries";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Timer, MapPin, AlertCircle, CheckCircle, Calendar, Search, RefreshCw, Info } from "lucide-react";
import type { AttendancePunch } from "@/shared/schema";
import { MarcacionesEspecializadasAPI, handleApiError, TimeAPI } from "@/lib/api";
import { useAuth } from "@/features/auth";
import { PunchTable } from "@/components/forms/PunchTable";
import { parseApiError } from "@/lib/error-handling";
import { getServerErrorMessage } from "@/lib/api/utils/error-handling";
import { logger } from "@/lib/logger";
import { todayEcuador } from "@/lib/clock";
import { dateRangeError } from "@/lib/dateRangeValidation";

// =========================
// Utilidades y constantes
// =========================
const PUNCH_TYPES = {
  In: { label: "Entrada", className: "bg-success/15 text-success border-success/30" },
  Out: { label: "Salida", className: "bg-destructive/15 text-destructive border-destructive/30" },
} as const;

type PunchKind = keyof typeof PUNCH_TYPES;

const nf = new Intl.NumberFormat("es-EC", { maximumFractionDigits: 4 });

const SERVER_SYNC_INTERVAL_MS = 60_000;
const TODAY_PUNCHES_STALE_MS = 30_000;
/** Valores por defecto si el servidor aún no respondió (los reales vienen del control de picadas). */
const COOLDOWN_MINUTES = 5;
const CONFIRM_WINDOW_MINUTES = 60;

const getDeviceType = () => {
  const ua = navigator.userAgent || "";
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) return "WEB-TABLET";
  if (/Mobile|Android|iP(hone|od)|IEMobile|BlackBerry|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/i.test(ua)) {
    return "WEB-MOBILE";
  }
  return "WEB-DESKTOP";
};

const buildLocalDateTime = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`;
};

/** Errores de conexión o de espera (se pueden reintentar); un 400, 403 o 409 no. */
const isTransientError = (error: unknown): boolean => {
  const e = error as { code?: number; message?: string } | null;
  const code = Number(e?.code);
  if (!Number.isFinite(code) || code === 0 || code === 408 || (code >= 502 && code <= 504)) return true;
  return /network|failed to fetch|timeout|tiempo de espera|abort|conexi/i.test(String(e?.message ?? ""));
};

const sortPunchesDesc = (rows: AttendancePunch[]) =>
  [...rows].sort(
    (a, b) =>
      +(b.punchTime ? new Date(b.punchTime) : new Date(0)) -
      +(a.punchTime ? new Date(a.punchTime) : new Date(0))
  );

// =========================
// Modal de consulta por rango
// =========================
function RangeQueryModal({ employeeId }: { employeeId: number }) {
  const { toast } = useToast();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [queryResults, setQueryResults] = useState<AttendancePunch[]>([]);
  const [isQuerying, setIsQuerying] = useState(false);

  const rangeError = dateRangeError(startDate, endDate, { fromLabel: "Fecha de inicio", toLabel: "Fecha de fin" });

  const handleQuery = async () => {
    if (rangeError) {
      toast({ title: "Rango inválido", description: rangeError, variant: "destructive" });
      return;
    }
    if (!startDate || !endDate) {
      toast({
        title: "Fechas requeridas",
        description: "Por favor, seleccione ambas fechas.",
        variant: "destructive",
      });
      return;
    }

    setIsQuerying(true);
    try {
      // El backend recibe DateTime sin zona y lo compara con la hora local (Ecuador) de las marcaciones.
      const response = await MarcacionesEspecializadasAPI.getPunchesByEmployeeAndDateRange(
        employeeId,
        `${startDate}T00:00:00`,
        `${endDate}T23:59:59.999`
      );

      if (response.status === "error") throw new Error(response.error.message);

      const rows = Array.isArray(response.data) ? sortPunchesDesc(response.data) : [];
      setQueryResults(rows);

      toast({
        title: "Consulta completada",
        description: `Se encontraron ${rows.length} marcaciones.`,
      });
    } catch (error) {
      logger.error("Attendance", "Error en consulta por rango:", error);
      toast({
        title: "Error en consulta",
        description: "No se pudieron obtener las marcaciones.",
        variant: "destructive",
      });
    } finally {
      setIsQuerying(false);
    }
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2" aria-label="Consultar por fechas" title="Consultar por fechas">
          <Search className="h-4 w-4" /> <span className="hidden sm:inline">Consultar por Fechas</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Consultar Marcaciones por Rango</DialogTitle>
          <DialogDescription>Seleccione un rango para listar todas sus marcaciones.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="start-date">Fecha de inicio</Label>
            <Input
              id="start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              max={endDate || todayEcuador()}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="end-date">Fecha de fin</Label>
            <Input
              id="end-date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              min={startDate}
              max={todayEcuador()}
            />
            {rangeError && <p role="alert" className="text-xs text-destructive">{rangeError}</p>}
          </div>
        </div>

        <Button onClick={handleQuery} disabled={isQuerying || !startDate || !endDate || !!rangeError} className="w-full">
          {isQuerying ? "Buscando..." : "Buscar Marcaciones"}
        </Button>

        {queryResults.length > 0 && (
          <div className="mt-6">
            <h3 className="text-lg font-semibold mb-3">Resultados: {queryResults.length} marcaciones</h3>

            <div className="hidden md:block border rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-background">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase">Fecha y Hora</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase">Tipo</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground uppercase">Dispositivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {queryResults.map((punch) => (
                    <tr key={punch.id ?? `${punch.punchTime ?? "no-time"}-${punch.deviceId ?? "no-device"}`}>
                      <td className="px-4 py-3">{format(punch.punchTime ? new Date(punch.punchTime) : new Date(0), "dd/MM/yyyy HH:mm:ss")}</td>
                      <td className="px-4 py-3">
                        <Badge className={`${PUNCH_TYPES[punch.punchType as PunchKind]?.className ?? "bg-muted text-foreground"} border`}>
                          {PUNCH_TYPES[punch.punchType as PunchKind]?.label ?? punch.punchType}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">{punch.deviceId || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden space-y-3">
              {queryResults.map((punch) => (
                <div key={punch.id ?? `${punch.punchTime ?? "no-time"}-${punch.deviceId ?? "no-device"}`} className="border rounded-lg p-3 bg-card">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-medium">{format(punch.punchTime ? new Date(punch.punchTime) : new Date(0), "dd/MM/yyyy HH:mm:ss")}</div>
                    <Badge className={`${PUNCH_TYPES[punch.punchType as PunchKind]?.className ?? "bg-muted text-foreground"} border`}>
                      {PUNCH_TYPES[punch.punchType as PunchKind]?.label ?? punch.punchType}
                    </Badge>
                  </div>
                  <div className="mt-2 text-xs text-muted-foreground">Dispositivo: {punch.deviceId || "-"}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {queryResults.length === 0 && startDate && endDate && !isQuerying && (
          <div className="text-center py-8 text-muted-foreground">
            <Calendar className="h-12 w-12 mx-auto mb-3 opacity-50" />
            <p>No se encontraron marcaciones en el rango seleccionado.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// =========================
// Estado de conexión de API
// =========================
function ConnectionStatus({
  isOnline,
  isLoading,
  lastSync,
}: {
  isOnline: boolean;
  isLoading: boolean;
  lastSync?: Date | null;
}) {
  if (isLoading) {
    return (
      <div className="flex items-center text-warning" aria-live="polite">
        <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
        <span className="text-xs">Verificando...</span>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center ${isOnline ? "text-success" : "text-destructive"}`}
      title={lastSync ? `Última sync: ${format(lastSync, "HH:mm:ss")}` : undefined}
    >
      <div className={`h-2 w-2 rounded-full mr-1 ${isOnline ? "bg-success" : "bg-destructive"}`} />
      <span className="hidden text-xs sm:inline">{isOnline ? "Conectado" : "Sin conexión"}</span>
      <span className="sr-only sm:hidden">{isOnline ? "Conectado" : "Sin conexión"}</span>
    </div>
  );
}

// =========================
// Página principal
// =========================
export default function AttendancePage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { isLoading: isAuthLoading, isAuthenticated, employeeDetails } = useAuth();
  const employeeId = employeeDetails?.employeeID;

  const [apiStatus, setApiStatus] = useState<"online" | "offline" | "checking">("checking");
  const [serverDriftMs, setServerDriftMs] = useState<number>(0);
  const [lastSync, setLastSync] = useState<Date | null>(null);

  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [filterType, setFilterType] = useState<string>("all");
  // Fecha de Ecuador del día en curso: la clave cambia sola al pasar la medianoche aunque la pestaña quede abierta
  const todayKey = todayEcuador();
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number } | null>(null);

  // =========================
  // Sincroniza hora del servidor
  // =========================
  useEffect(() => {
    let mounted = true;

    const syncServerTime = async () => {
      try {
        if (mounted) setApiStatus("checking");
        const res = await TimeAPI.getServerTime();

        if (!mounted) return;

        if (res.status === "success") {
          const server = new Date(res.data.dateTime);
          setServerDriftMs(server.getTime() - Date.now());
          setCurrentTime(server);
          setApiStatus("online");
          setLastSync(new Date());
        } else {
          setApiStatus("offline");
        }
      } catch (e) {
        logger.error("Attendance", "Error checking API status:", e);
        if (mounted) setApiStatus("offline");
      }
    };

    syncServerTime();
    const intervalId = setInterval(syncServerTime, SERVER_SYNC_INTERVAL_MS);

    return () => {
      mounted = false;
      clearInterval(intervalId);
    };
  }, []);

  // Ticker local basado en drift
  useEffect(() => {
    const intervalId = setInterval(() => {
      setCurrentTime(new Date(Date.now() + serverDriftMs));
    }, 1000);

    return () => clearInterval(intervalId);
  }, [serverDriftMs]);

  // =========================
  // React Query
  // =========================
  const {
    data: todaysPunches = [],
    isLoading,
    error,
    refetch,
  } = useQuery<AttendancePunch[]>({
    queryKey: ["todayPunches", employeeId, todayKey],
    queryFn: async () => {
      const response = await MarcacionesEspecializadasAPI.getTodayPunches(employeeId as number);

      if (response.status === "error") {
        const msg = String(response.error?.message || "").toLowerCase();
        const details = String(response.error?.details || "").toLowerCase();
        const code = response.error?.code;

        const isEmptyTodayCase =
          code === 404 ||
          msg.includes("no se encontraron marcaciones para hoy") ||
          details.includes("no se encontraron marcaciones para hoy") ||
          msg.includes("no records") ||
          msg.includes("not found");

        if (isEmptyTodayCase) {
          return [];
        }

        throw response.error;
      }

      const rows = Array.isArray(response.data) ? response.data : [];
      return sortPunchesDesc(rows);
    },
    enabled: !!employeeId,
    staleTime: TODAY_PUNCHES_STALE_MS,
    gcTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const lastPunchToday = useMemo(() => {
    if (!todaysPunches.length) return null;
    return todaysPunches[0] ?? null;
  }, [todaysPunches]);

  const timeSinceLastPunch = useMemo(() => {
    if (!lastPunchToday) return 0;
    return Math.floor((currentTime.getTime() - new Date(lastPunchToday.punchTime ?? 0).getTime()) / 60000);
  }, [currentTime, lastPunchToday]);

  const nextPunchType = useMemo<PunchKind>(() => {
    if (!lastPunchToday) return "In";
    return (lastPunchToday.punchType as PunchKind) === "In" ? "Out" : "In";
  }, [lastPunchToday]);

  const filteredPunches = useMemo(() => {
    if (filterType === "all") return todaysPunches;
    return todaysPunches.filter((p) => p.punchType === filterType);
  }, [todaysPunches, filterType]);

  // Bloqueo entre picadas y ventana de advertencia: los define el control de picadas (servidor).
  const punchAccess = useMyPunchAccess();
  const cooldownMinutes = punchAccess.data?.minIntervalMinutes ?? COOLDOWN_MINUTES;
  const confirmWindowMinutes = punchAccess.data?.confirmWindowMinutes ?? CONFIRM_WINDOW_MINUTES;
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Evita anotar "canceló" cuando el diálogo se cierra porque el usuario sí confirmó.
  const confirmResolvedRef = useRef(false);

  const isWithinCooldown = !!lastPunchToday && timeSinceLastPunch < cooldownMinutes;
  // La ubicación se pide en segundo plano: nunca debe impedir ni retrasar la marcación
  const canPunch = !isWithinCooldown && apiStatus !== "offline";

  // =========================
  // Geolocalización bajo demanda
  // =========================
  const ensureLocation = useCallback(async (): Promise<{ lat: number; lon: number } | null> => {
    if (!navigator.geolocation) return null;

    setIsGettingLocation(true);

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setIsGettingLocation(false);
          resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        },
        () => {
          setIsGettingLocation(false);
          resolve(null);
        },
        { timeout: 10_000, enableHighAccuracy: true, maximumAge: 300_000 }
      );
    });
  }, []);

  // =========================
  // Registro de la marcación
  // =========================
  // Aviso que NO desaparece solo: en un celular el toast se pierde y el usuario no sabe si quedó registrada.
  const [punchResult, setPunchResult] = useState<{ kind: "ok" | "error"; title: string; message: string } | null>(null);

  // Informa al servidor lo que ocurre en el dispositivo (CLICK, RETRY, SEND_FAILED...). Nunca debe afectar la marcación.
  const reportPunchEvent = useCallback(
    (
      event: "CLICK" | "RETRY" | "SEND_FAILED" | "HIDDEN_BEFORE_RESPONSE" | "WARN_SHOWN" | "WARN_CONFIRMED" | "WARN_CANCELLED",
      detail?: string
    ) => {
      try {
        void MarcacionesEspecializadasAPI.logClientEvent(event, detail).catch(() => undefined);
      } catch {
        /* la bitácora es opcional */
      }
    },
    []
  );

  const createPunchMutation = useMutation({
    mutationFn: async ({
      punchType,
      coords,
    }: {
      punchType: PunchKind;
      coords: { latitude: number; longitude: number };
    }) => {
      // Una sola petición al pulsar: la hora la define el servidor al recibirla, así que no hace falta consultarla antes.
      const punchData = {
        employeeId: employeeId as number,
        punchTime: buildLocalDateTime(new Date(Date.now() + serverDriftMs)),
        punchType,
        deviceId: getDeviceType(),
        latitude: coords.latitude,
        longitude: coords.longitude,
      };

      let response = await MarcacionesEspecializadasAPI.registerPunch(punchData);

      // Falla de conexión: un único reintento. Si el primer intento sí había llegado, el intervalo mínimo hace que el segundo
      // responda 409 y eso significa que la marcación ya existe.
      if (response.status === "error" && isTransientError(response.error)) {
        reportPunchEvent("RETRY", `${(response.error as { code?: number }).code ?? "?"}`);
        await new Promise((resolve) => setTimeout(resolve, 1500));
        response = await MarcacionesEspecializadasAPI.registerPunch(punchData);
        if (response.status === "error" && (response.error as { code?: number }).code === 409) {
          return { alreadyRegistered: true } as const;
        }
      }

      if (response.status === "error") throw response.error;
      return response.data;
    },

    onError: (error: unknown) => {
      const apiErr = parseApiError(error);
      // El mensaje del servidor (p. ej. "solo puedes picar dentro del campus") tiene prioridad sobre el genérico.
      let errorMessage = getServerErrorMessage(error) ?? apiErr.message;
      const errorCode = (error as { code?: number } | null)?.code;
      const forbidden = errorCode === 403 || errorCode === 409;

      if (apiErr.status === 400 && apiErr.details && apiErr.details.length > 0) {
        const messages = apiErr.details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message));
        errorMessage = `Errores de validación: ${messages.join("; ")}`;
      }

      reportPunchEvent("SEND_FAILED", `${errorCode ?? "?"} ${errorMessage}`);
      setPunchResult({
        kind: "error",
        title: forbidden ? "Marcación no permitida" : "No se pudo registrar la marcación",
        message: errorMessage,
      });
      toast({
        title: forbidden ? "Marcación no permitida" : "Error al registrar marcación",
        description: errorMessage,
        variant: "destructive",
      });
    },

    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["todayPunches", employeeId, todayKey] });
      const kind = nextPunchType === "In" ? "entrada" : "salida";
      const created = data as { punchTime?: string; punchId?: number; alreadyRegistered?: boolean } | undefined;
      const at = created?.punchTime ? format(new Date(created.punchTime), "HH:mm:ss") : null;
      const message = created?.alreadyRegistered
        ? `Su ${kind} ya estaba registrada. Revise "Mis Marcaciones de Hoy".`
        : `Su ${kind} quedó registrada${at ? ` a las ${at}` : ""}${created?.punchId ? ` (N.º ${created.punchId})` : ""}.`;
      setPunchResult({ kind: "ok", title: "Marcación registrada", message });
      toast({
        title: "Marcación registrada",
        description: message,
        action: <CheckCircle className="h-5 w-5 text-success" />,
      });
    },
  });

  // Si el usuario sale de la pantalla (bloquea el celular, cambia de app) mientras la petición sigue en curso, queda anotado.
  const isPunchPending = createPunchMutation.isPending;
  useEffect(() => {
    if (!isPunchPending) return;
    const onHidden = () => {
      if (document.visibilityState === "hidden") reportPunchEvent("HIDDEN_BEFORE_RESPONSE");
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => document.removeEventListener("visibilitychange", onHidden);
  }, [isPunchPending, reportPunchEvent]);

  const submitPunch = useCallback(() => {
    setPunchResult(null);

    // La marcación sale YA, con la última ubicación conocida (o 0, 0): la ubicación no se usa para validar y nunca debe
    // retrasarla. Si el usuario no responde el aviso de permiso, la marcación igualmente queda registrada.
    createPunchMutation.mutate({
      punchType: nextPunchType,
      coords: currentLocation ?? { latitude: 0, longitude: 0 },
    });

    // Después de enviar, y sin esperar, se pide la ubicación para la próxima marcación.
    void ensureLocation()
      .then((loc) => setCurrentLocation(loc ? { latitude: loc.lat, longitude: loc.lon } : null))
      .catch(() => undefined);
  }, [ensureLocation, nextPunchType, createPunchMutation, currentLocation]);

  const handlePunch = useCallback(async () => {
    // Lo primero: dejar constancia en el servidor de que el usuario pulsó, pase lo que pase después.
    reportPunchEvent(
      "CLICK",
      `${nextPunchType} | api=${apiStatus} | cooldown=${isWithinCooldown ? "si" : "no"} | visible=${document.visibilityState}`
    );

    if (apiStatus === "offline") {
      setPunchResult({ kind: "error", title: "Sin conexión", message: "No hay conexión con el servidor. Reintente en unos segundos." });
      toast({
        title: "Error de conexión",
        description: "No hay conexión con el servidor.",
        variant: "destructive",
      });
      return;
    }

    if (isWithinCooldown) {
      toast({
        title: "Tiempo insuficiente",
        description: `Deben pasar al menos ${cooldownMinutes} minutos. Última hace ${timeSinceLastPunch} min.`,
        variant: "destructive",
      });
      return;
    }

    // Picada cercana a la anterior: se pide confirmar (evita la picada sobrante que invierte entrada/salida del resto del día).
    if (lastPunchToday && confirmWindowMinutes > 0 && timeSinceLastPunch < confirmWindowMinutes) {
      reportPunchEvent("WARN_SHOWN", `${nextPunchType} | anterior ${lastPunchToday.punchType} hace ${timeSinceLastPunch} min`);
      confirmResolvedRef.current = false;
      setConfirmOpen(true);
      return;
    }

    submitPunch();
  }, [apiStatus, isWithinCooldown, timeSinceLastPunch, nextPunchType, toast, reportPunchEvent, lastPunchToday, confirmWindowMinutes, cooldownMinutes, submitPunch]);

  const confirmPunch = useCallback(() => {
    if (confirmResolvedRef.current) return;
    confirmResolvedRef.current = true;
    reportPunchEvent("WARN_CONFIRMED", `${nextPunchType} | hace ${timeSinceLastPunch} min`);
    setConfirmOpen(false);
    submitPunch();
  }, [reportPunchEvent, nextPunchType, timeSinceLastPunch, submitPunch]);

  const cancelConfirm = useCallback(() => {
    if (confirmResolvedRef.current) return;
    confirmResolvedRef.current = true;
    reportPunchEvent("WARN_CANCELLED", `${nextPunchType} | hace ${timeSinceLastPunch} min`);
    setConfirmOpen(false);
  }, [reportPunchEvent, nextPunchType, timeSinceLastPunch]);

  const handleRetry = useCallback(() => {
    refetch();
  }, [refetch]);

  // =========================
  // Estados de autenticación
  // =========================
  if (isAuthLoading) {
    return (
      <div className="container mx-auto p-6 max-w-4xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-6 w-40" />
          </div>
          <Skeleton className="h-6 w-24" />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              <div className="flex items-center gap-2">
                <Timer className="h-5 w-5" />
                <span>Cargando sesión...</span>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!isAuthenticated || !employeeId) {
    return (
      <div className="container mx-auto p-6 max-w-2xl">
        <Card className="border-warning/30 bg-warning/10">
          <CardHeader>
            <CardTitle className="text-warning flex items-center gap-2">
              <Info className="h-5 w-5" />
              Sesión requerida
            </CardTitle>
            <CardDescription>No se pudo determinar su identificador de empleado.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-warning text-sm">
              Inicie sesión nuevamente o verifique que su cuenta tenga detalles de empleado asociados.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // =========================
  // Loader de datos
  // =========================
  if (isLoading) {
    return (
      <div className="container mx-auto p-4 sm:p-6 max-w-5xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-4 gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-48" />
            </div>
            <Skeleton className="h-4 w-64 mt-2" />
          </div>

          <div className="flex items-center gap-2">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-9 w-36" />
          </div>
        </div>

        <Card className="mb-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Timer className="h-5 w-5" />
              Registrar Marcación
            </CardTitle>
            <CardDescription>Preparando interfaz...</CardDescription>
          </CardHeader>
          <CardContent>
            <Skeleton className="h-28 w-full" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="bg-background py-3">
            <div className="flex justify-between items-center">
              <Skeleton className="h-6 w-52" />
              <Skeleton className="h-6 w-24" />
            </div>
          </CardHeader>
          <CardContent className="p-4">
            <Skeleton className="h-40 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  // =========================
  // Error de carga real
  // =========================
  if (error) {
    const errorMessage = handleApiError(error as any, "Error al cargar los registros de asistencia. Intente nuevamente.");

    return (
      <div className="container mx-auto p-4 sm:p-6 max-w-3xl">
        <Card className="border-destructive/30 bg-destructive/10">
          <CardHeader>
            <CardTitle className="text-destructive flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              Error de conexión
            </CardTitle>
            <CardDescription>No se pudieron cargar los datos de asistencia</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <p className="text-destructive text-sm">{errorMessage}</p>

            <div className="flex flex-wrap gap-2">
              <Button onClick={handleRetry} className="bg-destructive hover:bg-destructive/90">
                <RefreshCw className="h-4 w-4 mr-2" />
                Reintentar
              </Button>
              <Button variant="outline" onClick={() => window.location.reload()}>
                Recargar página
              </Button>
            </div>

            <div className="text-sm text-foreground">
              <p>Si el problema persiste, verifique:</p>
              <ul className="list-disc pl-5 mt-2 space-y-1">
                <li>Su conexión a internet</li>
                <li>Que el servidor esté ejecutándose</li>
                <li>La configuración de la API</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // =========================
  // Render principal
  // =========================
  const formattedDate = format(currentTime, "EEEE, d 'de' MMMM 'de' yyyy", { locale: es });
  const nextPunchLabel = nextPunchType === "In" ? "Registrar Entrada" : "Registrar Salida";
  const nextPunchColor = nextPunchType === "In" ? "bg-success hover:bg-success/90" : "bg-destructive hover:bg-destructive/90";

  // Línea de estado bajo el botón: un único mensaje, en este orden de prioridad
  const statusLine = (() => {
    if (punchResult) {
      const ok = punchResult.kind === "ok";
      return (
        <div
          role={ok ? "status" : "alert"}
          className={`flex items-start justify-between gap-2 rounded-md border px-3 py-2 text-sm ${
            ok ? "border-success/30 bg-success/10 text-success" : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <div className="min-w-0">
            <p className="font-semibold leading-tight">{ok ? "✓ " : "✕ "}{punchResult.title}</p>
            <p className="break-words text-xs">{punchResult.message}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!ok && (
              <Button size="sm" variant="outline" className="h-8" onClick={handlePunch} disabled={createPunchMutation.isPending}>
                Reintentar
              </Button>
            )}
            <Button size="sm" variant="ghost" className="h-8" onClick={() => setPunchResult(null)} aria-label="Cerrar aviso">
              Cerrar
            </Button>
          </div>
        </div>
      );
    }
    if (apiStatus === "offline") {
      return (
        <p className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> Sin conexión con el servidor.
        </p>
      );
    }
    if (isWithinCooldown) {
      return (
        <p className="flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> Podrá volver a marcar en {cooldownMinutes - timeSinceLastPunch} min
        </p>
      );
    }
    if (lastPunchToday) {
      return (
        <p className="text-center text-sm text-muted-foreground">
          Última: <span className="font-medium tabular-nums text-foreground">{format(new Date(lastPunchToday.punchTime ?? 0), "HH:mm:ss")}</span>
          {" · "}
          {PUNCH_TYPES[lastPunchToday.punchType as PunchKind]?.label ?? lastPunchToday.punchType} · hace {timeSinceLastPunch} min
        </p>
      );
    }
    return <p className="text-center text-sm text-muted-foreground">Aún no ha marcado hoy</p>;
  })();

  return (
    <div className="container mx-auto max-w-5xl p-4 sm:p-6">
      {/* Cabecera compacta: título, fecha y herramientas en una sola fila */}
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold leading-tight text-foreground sm:text-3xl">
            <span className="sm:hidden">Mi asistencia</span>
            <span className="hidden sm:inline">Mi Control de Asistencia</span>
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground sm:mt-1 sm:text-base">
            <span className="sm:hidden">{format(currentTime, "EEEE, d 'de' MMMM", { locale: es })}</span>
            <span className="hidden sm:inline">{formattedDate}</span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <ConnectionStatus isOnline={apiStatus === "online"} isLoading={apiStatus === "checking"} lastSync={lastSync} />
          <RangeQueryModal employeeId={employeeId} />
          <Button variant="outline" size="icon" onClick={handleRetry} title="Actualizar datos" aria-label="Actualizar datos">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid gap-4">
        {/* Franja principal: en escritorio la siguiente marcación, la hora y el botón van en una sola fila */}
        <Card className={`border-l-4 ${nextPunchType === "In" ? "border-l-success" : "border-l-destructive"}`}>
          <CardContent className="p-4 sm:p-5 lg:p-6">
            <div className="grid gap-3 lg:grid-cols-[1fr_auto_18rem] lg:items-center lg:gap-10">
              <div className="hidden lg:block">
                <p className="text-sm text-muted-foreground">Siguiente marcación</p>
                <p className={`text-3xl font-bold ${nextPunchType === "In" ? "text-success" : "text-destructive"}`}>
                  {nextPunchType === "In" ? "Entrada" : "Salida"}
                </p>
              </div>

              <div className="text-center">
                <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
                  Hora del servidor
                  {currentLocation && <MapPin className="h-3 w-3" aria-label="Ubicación detectada" />}
                </p>
                <p className="text-4xl font-bold leading-tight tabular-nums text-foreground sm:text-5xl lg:text-6xl">
                  {format(currentTime, "HH:mm:ss")}
                </p>
              </div>

              <Button
                size="lg"
                className={`${nextPunchColor} h-16 w-full text-lg lg:h-20 lg:text-xl`}
                onClick={handlePunch}
                disabled={!canPunch || createPunchMutation.isPending}
                aria-label={nextPunchLabel}
              >
                {createPunchMutation.isPending ? (
                  <>
                    <RefreshCw className="mr-2 h-5 w-5 animate-spin" />
                    Procesando...
                  </>
                ) : (
                  <>
                    <Timer className="mr-2 h-5 w-5" />
                    {nextPunchLabel}
                  </>
                )}
              </Button>
            </div>

            <div aria-live="polite" className="mt-3">
              {statusLine}
            </div>
          </CardContent>
        </Card>

        {/* Marcaciones de hoy */}
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border bg-background px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="whitespace-nowrap text-sm font-semibold sm:text-lg">Marcaciones de hoy</h2>
              <Badge variant="outline" className="shrink-0 bg-primary/10 text-primary">
                {filteredPunches.length}
              </Badge>
            </div>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="h-8 w-[6.5rem] shrink-0 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              aria-label="Filtrar por tipo de marcación"
            >
              <option value="all">Todas</option>
              <option value="In">Solo entradas</option>
              <option value="Out">Solo salidas</option>
            </select>
          </div>

          <CardContent className="p-0">
            {filteredPunches.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">Aún no hay marcaciones hoy.</p>
            ) : (
              <PunchTable
                punches={filteredPunches.map((p) => ({
                  ...p,
                  punchId: p.id ?? `${p.punchTime ?? "no-time"}-${p.deviceId ?? "no-device"}`,
                })) as any}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={(open) => !open && cancelConfirm()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Registrar {PUNCH_TYPES[nextPunchType].label.toLowerCase()}?</AlertDialogTitle>
            <AlertDialogDescription>
              {lastPunchToday
                ? `Tu última marcación fue ${PUNCH_TYPES[lastPunchToday.punchType as PunchKind]?.label.toLowerCase() ?? lastPunchToday.punchType} a las ${format(new Date(lastPunchToday.punchTime ?? 0), "HH:mm")} (hace ${timeSinceLastPunch} min). `
                : ""}
              Ahora se registrará <strong>{PUNCH_TYPES[nextPunchType].label.toUpperCase()}</strong>. Si ya marcaste tu entrada en otro equipo, cancela.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={cancelConfirm}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmPunch}>Sí, registrar {PUNCH_TYPES[nextPunchType].label.toLowerCase()}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
