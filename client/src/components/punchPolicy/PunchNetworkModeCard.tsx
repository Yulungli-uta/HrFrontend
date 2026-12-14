import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, UserCheck, Wifi } from "lucide-react";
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
import { PUNCH_SETTINGS_KEY, punchErrorText, useEffectivePolicyCount, usePunchSettings } from "./punchQueries";

const MODES: { value: PunchNetworkMode; label: string; hint: string }[] = [
  { value: "OFF", label: "Sin control", hint: "Se puede picar desde cualquier lugar." },
  { value: "AUDIT", label: "Solo registrar", hint: "No bloquea; anota quién quedaría fuera del campus." },
  { value: "ENFORCE", label: "Bloquear", hint: "Solo se pica dentro del campus o con autorización de picada externa." },
];

/** Modo del control por red del campus (editable por quien administra redes) con sus cifras: redes y autorizaciones. */
export default function PunchNetworkModeCard({ canManage }: { canManage: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const settings = usePunchSettings();
  const authorized = useEffectivePolicyCount();
  const [selected, setSelected] = useState<PunchNetworkMode>("AUDIT");
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (settings.data) setSelected(settings.data.mode);
  }, [settings.data]);

  const save = useMutation({
    mutationFn: async (mode: PunchNetworkMode) => unwrapApiResponse(await PunchPolicyAPI.setMode(mode)),
    onSuccess: (data) => {
      queryClient.setQueryData(PUNCH_SETTINGS_KEY, data);
      toast({ title: "Control por red actualizado" });
    },
    onError: (e: Error) => toast({ title: "No se pudo cambiar el modo", description: punchErrorText(e), variant: "destructive" }),
  });

  const dirty = !!settings.data && selected !== settings.data.mode;
  const hint = MODES.find((m) => m.value === selected)?.hint;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center text-base">
          <Wifi className="mr-2 h-4 w-4 text-primary" aria-hidden="true" /> Control por red del campus
        </CardTitle>
      </CardHeader>
      <CardContent>
        {settings.isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Cargando" />
        ) : settings.isError ? (
          <p className="text-sm text-destructive" role="alert">
            {(settings.error as Error).message}
          </p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-start">
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Revisa desde qué red se registra la picada. Fuera del campus solo pica quien tiene autorización de picada externa.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <ToggleGroup
                  type="single"
                  variant="outline"
                  value={selected}
                  onValueChange={(v) => v && setSelected(v as PunchNetworkMode)}
                  disabled={!canManage || save.isPending}
                  aria-label="Modo del control por red del campus"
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
            </div>
            <div className="grid grid-cols-2 gap-3 lg:w-80">
              <div className="rounded-md border border-border p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Wifi className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Redes
                </p>
                <p className="text-2xl font-bold leading-tight tabular-nums">{settings.data?.activeNetworks ?? "—"}</p>
                <p className="text-xs text-muted-foreground">Permitidas · excluidas: {settings.data?.activeExclusions ?? 0}</p>
              </div>
              <div className="rounded-md border border-border p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <UserCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" /> Autorizaciones
                </p>
                <p className="text-2xl font-bold leading-tight tabular-nums">{authorized.data ?? "—"}</p>
                <p className="text-xs text-muted-foreground">Vigentes de picada externa</p>
              </div>
            </div>
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Bloquear picadas fuera del campus?</AlertDialogTitle>
            <AlertDialogDescription>
              Control por red: quien no esté en una red del campus ni tenga autorización de picada externa no podrá picar.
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
    </Card>
  );
}
