import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Lock, Users } from "lucide-react";
import { CountdownClock } from "@/components/voting/CountdownClock";

/** Lectura del total de votos tomada en el cliente durante la presentación (cada refresco de 3 s). */
export interface VoteSample {
  /** Segundos desde que se abrió la presentación. */
  second: number;
  total: number;
}

interface LiveVotingPanelProps {
  /** Segundos restantes de la ventana abierta (null si no hay ventana abierta). */
  remaining: number | null;
  totalVotes: number;
  samples: VoteSample[];
  /** Se muestran también los resultados por grupo (debajo); si no, se avisa que se revelan al cerrar. */
  showsLiveResults: boolean;
  /** Ya se abrió al menos una votación en este alcance (real o prueba). */
  hasOpened: boolean;
}

function SampleTooltip({ active, payload }: { active?: boolean; payload?: { payload: VoteSample }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md">
      <p className="tabular-nums">{d.total} {d.total === 1 ? "voto" : "votos"}</p>
    </div>
  );
}

/**
 * Votación en curso para proyectar: cronómetro con la hora del servidor, votos recibidos y la curva de cómo
 * va creciendo la participación. No muestra quién va ganando.
 */
export function LiveVotingPanel({ remaining, totalVotes, samples, showsLiveResults, hasOpened }: LiveVotingPanelProps) {
  const open = remaining !== null && remaining > 0;
  return (
    <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-2">
      <div className="flex flex-col items-center gap-2 text-center">
        <p className="text-lg font-medium sm:text-2xl">{open ? "Tiempo para votar" : hasOpened ? "Votación cerrada" : "La votación aún no se abre"}</p>
        <CountdownClock seconds={remaining ?? 0} size="lg" warn={open} className={open ? undefined : "text-muted-foreground"} />
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-center gap-4 lg:justify-start">
          <Users className="h-10 w-10 shrink-0 text-primary sm:h-14 sm:w-14" aria-hidden="true" />
          <div>
            <p aria-live="polite" className="text-6xl font-bold tabular-nums leading-none sm:text-8xl">{totalVotes}</p>
            <p className="text-lg text-muted-foreground sm:text-2xl">{totalVotes === 1 ? "voto recibido" : "votos recibidos"}</p>
          </div>
        </div>

        {open && samples.length > 1 && (
          <div className="h-40 w-full sm:h-52" aria-label="Participación a lo largo de la votación" role="img">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={samples} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <XAxis dataKey="second" type="number" domain={["dataMin", "dataMax"]} hide />
                <YAxis domain={[0, "dataMax"]} allowDecimals={false} width={40} tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 14 }} />
                <Tooltip content={<SampleTooltip />} cursor={{ stroke: "var(--border)" }} />
                <Area type="monotone" dataKey="total" stroke="var(--viz-1)" strokeWidth={2} fill="var(--viz-1)" fillOpacity={0.15} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {!showsLiveResults && (
          <p className="flex items-center justify-center gap-2 text-base text-muted-foreground sm:text-xl lg:justify-start">
            <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />
            {open || !hasOpened ? "Los resultados por grupo se muestran al cerrar la votación." : "La comisión revelará los resultados."}
          </p>
        )}
      </div>
    </div>
  );
}
