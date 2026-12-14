import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Laptop, Loader2 } from "lucide-react";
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
import { PUNCH_SETTINGS_KEY, punchErrorText, usePunchSettings } from "./punchQueries";

const MIN_WINDOW = 1;
const MAX_WINDOW = 120;

const MODES: { value: PunchNetworkMode; label: string; hint: string }[] = [
  { value: "OFF", label: "Desactivado", hint: "No se revisa el dispositivo." },
  { value: "AUDIT", label: "Solo registrar", hint: "No bloquea; anota en el registro cuando otra persona ya picó desde el mismo dispositivo." },
  { value: "ENFORCE", label: "Bloquear", hint: "Rechaza la picada si otra persona ya picó desde el mismo dispositivo dentro de la ventana." },
];

/** Control "un dispositivo, una persona": modo y ventana en minutos. El servidor decide; la pantalla solo administra. */
export default function PunchDeviceControlCard({ canManage }: { canManage: boolean }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const settings = usePunchSettings();
  const [mode, setMode] = useState<PunchNetworkMode>("AUDIT");
  const [windowMinutes, setWindowMinutes] = useState("");
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!settings.data) return;
    setMode(settings.data.deviceMode ?? "OFF");
    setWindowMinutes(String(settings.data.deviceWindowMinutes ?? ""));
  }, [settings.data]);

  const save = useMutation({
    mutationFn: async () =>
      unwrapApiResponse(await PunchPolicyAPI.setDeviceControl({ mode, windowMinutes: Number(windowMinutes) })),
    onSuccess: (data) => {
      queryClient.setQueryData(PUNCH_SETTINGS_KEY, data);
      toast({ title: "Control de dispositivo actualizado" });
    },
    onError: (e: Error) => toast({ title: "No se pudo guardar", description: punchErrorText(e), variant: "destructive" }),
  });

  const windowNumber = Number(windowMinutes);
  const windowValid = /^\d+$/.test(windowMinutes.trim()) && windowNumber >= MIN_WINDOW && windowNumber <= MAX_WINDOW;
  const dirty =
    !!settings.data &&
    (mode !== (settings.data.deviceMode ?? "OFF") || windowMinutes !== String(settings.data.deviceWindowMinutes ?? ""));
  const hint = MODES.find((m) => m.value === mode)?.hint;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center text-base">
          <Laptop className="mr-2 h-4 w-4 text-primary" aria-hidden="true" /> Control de dispositivo compartido
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {settings.isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Cargando" />
        ) : settings.isError ? (
          <p className="text-sm text-destructive" role="alert">
            {(settings.error as Error).message}
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Detecta cuando un mismo navegador o celular registra picadas de varias personas en pocos minutos. El dispositivo se
              identifica por la sesión de cada usuario, no por la IP.
            </p>
            <ToggleGroup
              type="single"
              variant="outline"
              value={mode}
              onValueChange={(v) => v && setMode(v as PunchNetworkMode)}
              disabled={!canManage || save.isPending}
              aria-label="Modo del control de dispositivo compartido"
              className="grid w-full grid-cols-3 sm:flex sm:w-auto sm:justify-start"
            >
              {MODES.map((m) => (
                <ToggleGroupItem key={m.value} value={m.value} className="px-2 text-xs whitespace-nowrap sm:px-3 sm:text-sm">
                  {m.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-sm text-muted-foreground">{hint}</p>
            <div className="max-w-md">
              <PunchTimingRow
                id="punch-device-window"
                label="Ventana de control"
                hint={`Minutos hacia atrás en que otra persona no debe haber picado desde el mismo dispositivo (${MIN_WINDOW} a ${MAX_WINDOW}).`}
                value={windowMinutes}
                max={MAX_WINDOW}
                disabled={!canManage || save.isPending || mode === "OFF"}
                onChange={setWindowMinutes}
              />
            </div>
            {canManage && dirty && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  size="sm"
                  onClick={() => (mode === "ENFORCE" && settings.data?.deviceMode !== "ENFORCE" ? setConfirm(true) : save.mutate())}
                  disabled={!windowValid || save.isPending}
                >
                  {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                  Guardar
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Bloquear picadas desde dispositivos compartidos?</AlertDialogTitle>
            <AlertDialogDescription>
              Si otra persona ya picó desde el mismo dispositivo dentro de la ventana, la picada será rechazada y deberá registrarse desde otro dispositivo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirm(false);
                save.mutate();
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
