import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Loader2, ShieldCheck, Timer, UserCheck, Wifi } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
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
import { useToast } from "@/hooks/use-toast";
import { PunchPolicyAPI } from "@/lib/api/services/punchPolicy";
import { unwrapApiResponse } from "@/lib/api/utils/error-handling";
import type { PunchNetworkMode } from "@/types/punchPolicy";
import PunchTimingRow from "./PunchTimingRow";
import { PUNCH_SETTINGS_KEY, punchErrorText, useEffectivePolicyCount, usePunchSettings } from "./punchQueries";

const MODES: { value: PunchNetworkMode; label: string; hint: string }[] = [
  { value: "OFF", label: "Sin control", hint: "Se puede picar desde cualquier lugar." },
  { value: "AUDIT", label: "Solo registrar", hint: "No bloquea; anota quién quedaría fuera del campus." },
  { value: "ENFORCE", label: "Bloquear", hint: "Solo campus o con autorización." },
];

/** Resumen superior: modo de control (editable por quien administra redes), redes activas y autorizados vigentes. */
export default function PunchSummary({ canManage }: { canManage: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const settings = usePunchSettings();
  const authorized = useEffectivePolicyCount();
  const [selected, setSelected] = useState<PunchNetworkMode>("AUDIT");
  const [confirm, setConfirm] = useState(false);
  const [minInterval, setMinInterval] = useState("");
  const [confirmWindow, setConfirmWindow] = useState("");

  useEffect(() => {
    if (!settings.data) return;
    setSelected(settings.data.mode);
    setMinInterval(String(settings.data.minIntervalMinutes));
    setConfirmWindow(String(settings.data.confirmWindowMinutes));
  }, [settings.data]);

  const saveTiming = useMutation({
    mutationFn: async () =>
      unwrapApiResponse(
        await PunchPolicyAPI.setTiming({ minIntervalMinutes: Number(minInterval), confirmWindowMinutes: Number(confirmWindow) })
      ),
    onSuccess: (data) => {
      queryClient.setQueryData(PUNCH_SETTINGS_KEY, data);
      toast({ title: "Tiempos de picada actualizados" });
    },
    onError: (e: Error) => toast({ title: "No se pudo guardar", description: punchErrorText(e), variant: "destructive" }),
  });

  const save = useMutation({
    mutationFn: async (mode: PunchNetworkMode) => unwrapApiResponse(await PunchPolicyAPI.setMode(mode)),
    onSuccess: (data) => {
      queryClient.setQueryData(PUNCH_SETTINGS_KEY, data);
      toast({ title: "Modo actualizado" });
    },
    onError: (e: Error) => toast({ title: "No se pudo cambiar el modo", description: punchErrorText(e), variant: "destructive" }),
  });

  const dirty = !!settings.data && selected !== settings.data.mode;
  const isInt = (v: string) => /^\d+$/.test(v.trim());
  const timingValid = isInt(minInterval) && isInt(confirmWindow);
  const timingDirty =
    !!settings.data &&
    (minInterval !== String(settings.data.minIntervalMinutes) || confirmWindow !== String(settings.data.confirmWindowMinutes));
  const hint = MODES.find((m) => m.value === selected)?.hint;

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1.15fr_1.15fr_1fr]">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center text-base">
            <ShieldCheck className="mr-2 h-4 w-4 text-primary" aria-hidden="true" /> Modo de control
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {settings.isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Cargando" />
          ) : settings.isError ? (
            <p className="text-sm text-destructive" role="alert">
              {(settings.error as Error).message}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <ToggleGroup
                  type="single"
                  variant="outline"
                  value={selected}
                  onValueChange={(v) => v && setSelected(v as PunchNetworkMode)}
                  disabled={!canManage || save.isPending}
                  aria-label="Modo de control de picadas"
                  className="grid w-full grid-cols-3 sm:flex sm:w-auto"
                >
                  {MODES.map((m) => (
                    <ToggleGroupItem key={m.value} value={m.value} className="px-2 text-xs whitespace-nowrap sm:px-3 sm:text-sm">
                      {m.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                {canManage && dirty && (
                  <Button
                    size="sm"
                    onClick={() => (selected === "ENFORCE" ? setConfirm(true) : save.mutate(selected))}
                    disabled={save.isPending}
                  >
                    {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                    Aplicar
                  </Button>
                )}
              </div>
              <p className="text-sm text-muted-foreground">{hint}</p>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center text-base">
            <Timer className="mr-2 h-4 w-4 text-primary" aria-hidden="true" /> Tiempos de picada
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <PunchTimingRow
            id="punch-min-interval"
            label="Bloqueo entre picadas"
            hint="No deja picar de nuevo antes. 0 = sin bloqueo."
            value={minInterval}
            max={120}
            disabled={!canManage || saveTiming.isPending}
            onChange={setMinInterval}
          />
          <PunchTimingRow
            id="punch-confirm-window"
            label="Advertir si la anterior fue hace menos de"
            hint="Pide confirmar. Mayor que el bloqueo. 0 = sin aviso."
            value={confirmWindow}
            max={720}
            disabled={!canManage || saveTiming.isPending}
            onChange={setConfirmWindow}
          />
          {canManage && timingDirty && (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => saveTiming.mutate()} disabled={!timingValid || saveTiming.isPending}>
                {saveTiming.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Guardar
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="md:col-span-2 xl:col-span-1">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center text-base">
            <BarChart3 className="mr-2 h-4 w-4 text-primary" aria-hidden="true" /> Resumen
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3">
          <div className="rounded-md border border-border p-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Wifi className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Redes
            </p>
            <p className="text-3xl font-bold leading-tight tabular-nums">{settings.data?.activeNetworks ?? "—"}</p>
            <p className="text-xs text-muted-foreground">Permitidas · excluidas: {settings.data?.activeExclusions ?? 0}</p>
          </div>
          <div className="rounded-md border border-border p-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <UserCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" /> Autorizaciones
            </p>
            <p className="text-3xl font-bold leading-tight tabular-nums">{authorized.data ?? "—"}</p>
            <p className="text-xs text-muted-foreground">Vigentes de picada externa</p>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Bloquear fuera del campus?</AlertDialogTitle>
            <AlertDialogDescription>
              Quien no esté en una red del campus ni tenga autorización no podrá picar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirm(false);
                save.mutate("ENFORCE");
              }}
            >
              Bloquear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
