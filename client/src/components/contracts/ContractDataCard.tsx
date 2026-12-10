// src/components/contracts/ContractDataCard.tsx
// "Datos del contrato" del detalle: arriba los campos de valor único y, separado por una línea, el puesto
// (o la comparación con el contrato original si es adenda: ContractComparison). Mismo estilo que ActionDataCard.
import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type { ContractDto } from '@/types/contract';

function Field({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-2 gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words font-medium">{value}</span>
    </div>
  );
}

const day = (v?: string | null) => (v ? String(v).slice(0, 10) : null);

export type ContractNames = {
  person?: string | null;
  contractType?: string | null;
  laborRegime?: string | null;
  workModality?: string | null;
};

type Props = {
  contract: ContractDto;
  names: ContractNames;
  /** Puesto o comparación con el contrato original, debajo de los datos. */
  children?: ReactNode;
};

export function ContractDataCard({ contract: c, names, children }: Props) {
  const hours = c.contractedHours != null && c.contractedHours > 0 ? `${c.contractedHours} h` : null;
  const updated = day(c.updatedAt);

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Datos del contrato</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-2">
          <div className="space-y-2">
            <Field label="Servidor" value={names.person} />
            <Field label="Tipo de contrato" value={names.contractType} />
            <Field label="Régimen laboral" value={names.laborRegime} />
            <Field label="Modalidad" value={names.workModality} />
            <Field label="Horas contratadas" value={hours} />
          </div>
          <div className="space-y-2">
            <Field label="Código" value={c.contractCode} />
            <Field label="Fecha de autorización" value={day(c.authorizationDate)} />
            <Field label="Rige desde" value={day(c.startDate)} />
            <Field label="Hasta" value={day(c.endDate)} />
          </div>
        </div>

        {children && (
          <>
            <Separator />
            {children}
          </>
        )}

        <p className="text-xs text-muted-foreground">
          Creado {day(c.createdAt)}
          {updated && ` · Actualizado ${updated}`}
        </p>
      </CardContent>
    </Card>
  );
}
