import { Bar, BarChart, Cell, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ResultOption } from "@/features/voting/types";

export type ResultChartKind = "bars" | "pie";

const SERIES_SLOTS = 8;
const PIE_OTHER_ID = -1;

const formatNumber = (value: number, maximumFractionDigits = 1): string =>
  value.toLocaleString("es-EC", { minimumFractionDigits: 0, maximumFractionDigits });

/**
 * Color fijo por opción: se asigna por número de opción (no por puesto en el ranking), así una opción
 * conserva su color aunque cambien los votos. Más de 8 opciones: un solo color (las barras se leen por su
 * etiqueta) o "Otras" en el pastel; nunca se repiten colores.
 */
function colorMap(options: ResultOption[]): Map<number, string> {
  const byNumber = [...options].sort((a, b) => a.number - b.number);
  const map = new Map<number, string>();
  byNumber.forEach((o, i) => map.set(o.optionId, byNumber.length <= SERIES_SLOTS ? `var(--viz-${i + 1})` : "var(--viz-1)"));
  return map;
}

interface Slice {
  id: number;
  name: string;
  votes: number;
  percent: number;
  color: string;
}

/** Porciones del pastel: hasta 7 opciones con nombre y el resto sumado en "Otras". */
function pieSlices(ranked: ResultOption[], colors: Map<number, string>): Slice[] {
  const totalVotes = ranked.reduce((sum, o) => sum + o.votes, 0);
  const share = (votes: number) => (totalVotes > 0 ? (votes * 100) / totalVotes : 0);
  if (ranked.length <= SERIES_SLOTS) {
    return ranked.filter((o) => o.votes > 0).map((o) => ({
      id: o.optionId, name: o.name, votes: o.votes, percent: share(o.votes), color: colors.get(o.optionId) ?? "var(--viz-1)",
    }));
  }
  const head = ranked.slice(0, SERIES_SLOTS - 1).filter((o) => o.votes > 0);
  const restVotes = ranked.slice(SERIES_SLOTS - 1).reduce((sum, o) => sum + o.votes, 0);
  const slices: Slice[] = head.map((o, i) => ({
    id: o.optionId, name: o.name, votes: o.votes, percent: share(o.votes), color: `var(--viz-${i + 1})`,
  }));
  if (restVotes > 0) {
    slices.push({ id: PIE_OTHER_ID, name: "Otras", votes: restVotes, percent: share(restVotes), color: `var(--viz-${SERIES_SLOTS})` });
  }
  return slices;
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: { name: string; votes: number; percent: number } }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md">
      <p className="font-semibold">{d.name}</p>
      <p className="tabular-nums">
        {d.votes} {d.votes === 1 ? "voto" : "votos"} · {formatNumber(d.percent)}%
      </p>
    </div>
  );
}

interface ResultOptionsChartProps {
  kind: ResultChartKind;
  /** Opciones ordenadas de más a menos votos. */
  ranked: ResultOption[];
  winnerIds: Set<number>;
}

/** Gráfico de resultados de una pregunta para proyectar: barras horizontales o pastel (dona) con leyenda y valores visibles. */
export function ResultOptionsChart({ kind, ranked, winnerIds }: ResultOptionsChartProps) {
  const colors = colorMap(ranked);

  if (kind === "pie") {
    const slices = pieSlices(ranked, colors);
    if (slices.length === 0) return null;
    // En el pastel el porcentaje es sobre el total de votos (suma 100%).
    return (
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-2">
        <div className="h-[min(55dvh,32rem)] min-h-[16rem] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={slices}
                dataKey="votes"
                nameKey="name"
                innerRadius="45%"
                outerRadius="85%"
                paddingAngle={0}
                stroke="var(--background)"
                strokeWidth={2}
                animationDuration={700}
              >
                {slices.map((s) => (
                  <Cell key={s.id} fill={s.color} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="w-full space-y-3 lg:max-w-xl" aria-label="Leyenda del gráfico">
          {slices.map((s) => (
            <li key={s.id} className="flex items-center gap-3">
              <span className="h-5 w-5 shrink-0 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden="true" />
              <span className={`min-w-0 flex-1 break-words text-lg sm:text-2xl ${winnerIds.has(s.id) ? "font-bold" : ""}`}>{s.name}</span>
              <span className="shrink-0 text-lg tabular-nums sm:text-2xl">
                <span className="font-semibold">{formatNumber(s.percent)}%</span>
                <span className="ml-2 text-muted-foreground">({s.votes})</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const data = ranked.map((o) => ({
    id: o.optionId,
    name: o.name,
    votes: o.votes,
    percent: o.percent,
    label: `${formatNumber(o.percent)}% (${o.votes})`,
    color: colors.get(o.optionId) ?? "var(--viz-1)",
  }));
  const height = Math.max(220, data.length * 64);

  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 140, bottom: 4, left: 8 }} barCategoryGap={12}>
          <XAxis type="number" domain={[0, 100]} hide />
          <YAxis
            type="category"
            dataKey="name"
            width={220}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--foreground)", fontSize: 18 }}
          />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--muted)" }} />
          <Bar dataKey="percent" radius={[0, 4, 4, 0]} minPointSize={3} animationDuration={700}>
            {data.map((d) => (
              <Cell key={d.id} fill={d.color} />
            ))}
            <LabelList dataKey="label" position="right" fill="var(--foreground)" fontSize={18} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
