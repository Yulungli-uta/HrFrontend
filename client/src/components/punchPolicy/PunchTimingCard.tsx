import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Timer } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { PunchPolicyAPI } from "@/lib/api/services/punchPolicy";
import { unwrapApiResponse } from "@/lib/api/utils/error-handling";
import PunchTimingRow from "./PunchTimingRow";
import { PUNCH_SETTINGS_KEY, punchErrorText, usePunchSettings } from "./punchQueries";

/** Tiempos que aplican a toda picada web, sin importar el control: bloqueo entre picadas y advertencia de picada cercana. */
export default function PunchTimingCard({ canManage }: { canManage: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const settings = usePunchSettings();
  const [minInterval, setMinInterval] = useState("");
  const [confirmWindow, setConfirmWindow] = useState("");

  useEffect(() => {
    if (!settings.data) return;
    setMinInterval(String(settings.data.minIntervalMinutes));
    setConfirmWindow(String(settings.data.confirmWindowMinutes));
  }, [settings.data]);

  const save = useMutation({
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

  const isInt = (v: string) => /^\d+$/.test(v.trim());
  const valid = isInt(minInterval) && isInt(confirmWindow);
  const dirty =
    !!settings.data &&
    (minInterval !== String(settings.data.minIntervalMinutes) || confirmWindow !== String(settings.data.confirmWindowMinutes));

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center text-base">
          <Timer className="mr-2 h-4 w-4 text-primary" aria-hidden="true" /> Tiempos de picada
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">Aplican a todas las picadas web, con cualquier control activo.</p>
        {settings.isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Cargando" />
        ) : settings.isError ? (
          <p className="text-sm text-destructive" role="alert">
            {(settings.error as Error).message}
          </p>
        ) : (
          <div className="max-w-md space-y-3">
            <PunchTimingRow
              id="punch-min-interval"
              label="Bloqueo entre picadas"
              hint="No deja picar de nuevo antes. 0 = sin bloqueo."
              value={minInterval}
              max={120}
              disabled={!canManage || save.isPending}
              onChange={setMinInterval}
            />
            <PunchTimingRow
              id="punch-confirm-window"
              label="Advertir si la anterior fue hace menos de"
              hint="Pide confirmar. Mayor que el bloqueo. 0 = sin aviso."
              value={confirmWindow}
              max={720}
              disabled={!canManage || save.isPending}
              onChange={setConfirmWindow}
            />
            {canManage && dirty && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button size="sm" onClick={() => save.mutate()} disabled={!valid || save.isPending}>
                  {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                  Guardar
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
