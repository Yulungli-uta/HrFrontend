// src/components/contracts/ContractPositionSection.tsx
// Puesto del contrato dentro de "Datos del contrato".
// - Contrato normal: una sola columna (unidad, cargo, RMU).
// - Adenda (ParentID): "Contrato original | Adenda" con lo que cambia resaltado (sobre todo la fecha de fin),
//   y enlace al contrato original.
import { Link } from 'wouter';
import { ExternalLink, Loader2 } from 'lucide-react';
import { ComparisonTable, type ComparisonRow } from '@/components/shared/ComparisonTable';
import { useParentContract } from '@/hooks/contracts/useParentContract';
import { formatMoney } from '@/lib/money';
import type { ContractDto } from '@/types/contract';

type Props = {
  contract: ContractDto;
  /** Resuelve unidad y cargo con los catálogos ya cargados por la página. */
  positionNames: (c: ContractDto) => { department?: string | null; job?: string | null };
};

const day = (v?: string | null) => (v ? String(v).slice(0, 10) : null);

export function ContractPositionSection({ contract, positionNames }: Props) {
  const parentId = contract.parentID ?? null;
  const { parent, isLoading, isError } = useParentContract(parentId);
  const current = positionNames(contract);

  if (!parentId) {
    const rows: ComparisonRow[] = [
      { label: 'Unidad administrativa', left: current.department },
      { label: 'Denominación del puesto', left: current.job },
      { label: 'Remuneración mensual (RMU)', left: formatMoney(contract.baseSalary) },
    ];
    return <ComparisonTable ariaLabel="Puesto" leftTitle="Puesto" mobileTitle="Puesto" leftShort="" rows={rows} />;
  }

  if (isLoading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando contrato original…
      </p>
    );
  }

  const original = parent ? positionNames(parent) : null;
  const rows: ComparisonRow[] = [
    { label: 'Unidad administrativa', left: original?.department, right: current.department },
    { label: 'Denominación del puesto', left: original?.job, right: current.job },
    { label: 'Remuneración mensual (RMU)', left: formatMoney(parent?.baseSalary), right: formatMoney(contract.baseSalary) },
    { label: 'Rige desde', left: day(parent?.startDate), right: day(contract.startDate) },
    { label: 'Hasta', left: day(parent?.endDate), right: day(contract.endDate) },
  ];

  return (
    <div className="space-y-2">
      <ComparisonTable
        ariaLabel="Contrato original y adenda"
        leftTitle="Contrato original"
        rightTitle="Adenda"
        mobileTitle="Contrato original y adenda"
        leftShort="Original:"
        rightShort="Adenda:"
        rows={rows}
      />
      {isError || !parent ? (
        <p className="text-xs text-muted-foreground">No se pudo cargar el contrato original (#{parentId}).</p>
      ) : (
        <Link
          href={`/contracts/${parentId}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Ver contrato original {parent.contractCode || `#${parentId}`}
        </Link>
      )}
    </div>
  );
}
