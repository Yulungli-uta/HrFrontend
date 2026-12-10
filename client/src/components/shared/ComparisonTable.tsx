// src/components/shared/ComparisonTable.tsx
// Tabla "antes | después" con banner, línea separadora entre columnas y filas que cambian resaltadas.
// La usan la situación actual/propuesta de las acciones y la comparación contrato original/adenda.
// Sin columna derecha (`rightTitle` ausente) muestra solo la izquierda; `footer` va debajo, alineado a las filas.
import type { ReactNode } from 'react';

export type ComparisonRow = { label: string; left?: string | null; right?: string | null };

type Props = {
  ariaLabel: string;
  leftTitle: string;
  /** Ausente = una sola columna (sin comparación). */
  rightTitle?: string;
  /** Título del banner en móvil (una sola franja). */
  mobileTitle: string;
  /** Prefijos de cada valor en móvil ("Actual:", "Propuesta:"…). */
  leftShort: string;
  rightShort?: string;
  rows: ComparisonRow[];
  /** Fila final (etiqueta y valor), p. ej. la propuesta de una acción sin movimiento. */
  footer?: { label: string; value: ReactNode };
};

const norm = (v?: string | null) => (v ?? '').trim().toUpperCase();

export function ComparisonTable({ ariaLabel, leftTitle, rightTitle, mobileTitle, leftShort, rightShort, rows, footer }: Props) {
  const compare = !!rightTitle;
  const cols = compare
    ? 'sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)_minmax(0,1.2fr)]'
    : 'sm:grid-cols-[minmax(0,0.9fr)_minmax(0,2.4fr)]';

  return (
    <section aria-label={ariaLabel} className="text-sm">
      {/* Banner: en escritorio los títulos de cada columna; en móvil un solo título */}
      <div className="sm:hidden rounded-md border bg-muted/60 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {mobileTitle}
      </div>
      <div className={`hidden sm:grid ${cols} gap-3 rounded-md border border-l-2 border-l-transparent bg-muted/60 py-2 pl-2 pr-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground`}>
        <span aria-hidden="true" />
        <span>{leftTitle}</span>
        {compare && <span className="border-l pl-3">{rightTitle}</span>}
      </div>

      {rows.map((r) => {
        const changed = compare && !!r.left && !!r.right && norm(r.left) !== norm(r.right);
        return (
          <div
            key={r.label}
            className={`grid grid-cols-1 ${cols} gap-1 sm:gap-3 border-b border-l-2 py-2 pl-2 last:border-b-0 ${
              changed ? 'border-l-primary bg-primary/5' : 'border-l-transparent'
            }`}
          >
            <span className="text-muted-foreground">
              {r.label}
              {changed && <span className="ml-2 text-xs font-medium text-primary">Cambia</span>}
            </span>
            <span className="min-w-0 break-words font-medium">
              <span className="sm:hidden text-xs text-muted-foreground">{leftShort} </span>
              {r.left || '—'}
            </span>
            {compare && (
              <span className="min-w-0 break-words font-medium sm:border-l sm:pl-3">
                <span className="sm:hidden text-xs text-muted-foreground">{rightShort} </span>
                {r.right || '—'}
              </span>
            )}
          </div>
        );
      })}

      {footer && (
        <div className={`grid grid-cols-1 ${cols} gap-1 sm:gap-3 border-t border-l-2 border-l-transparent pt-2 pl-2 mt-1`}>
          <span className="text-xs font-semibold uppercase text-muted-foreground">{footer.label}</span>
          <span className="min-w-0 break-words font-medium">{footer.value}</span>
        </div>
      )}
    </section>
  );
}
