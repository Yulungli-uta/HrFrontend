// src/components/personnelActions/ActionSituationCard.tsx
// "Situación actual y propuesta" del detalle de una acción (va dentro de "Datos de la acción"): los mismos valores y la misma regla que el
// documento generado (PersonnelActionService.BuildActionOverrides), para que la pantalla y el PDF coincidan.
// - Situación actual: la registrada en la acción; si falta, la que dejó la acción anterior del empleado.
// - Situación propuesta: solo si el tipo de acción la muestra ("Mostrar situación propuesta"); si no
//   (vacaciones, licencias…), el documento imprime solo el nombre de la acción y aquí se hace lo mismo.
import { ComparisonTable, type ComparisonRow } from '@/components/shared/ComparisonTable';
import { formatMoney } from '@/lib/money';
import type { PersonnelActionDetail } from '@/types/personnel-actions';

type Props = {
  action: PersonnelActionDetail;
  /** Nombres del catálogo para lo elegido en el formulario (proceso, nivel, lugar), si el detalle no los trae. */
  proposedNames: { institutionalProcess?: string | null; managementLevel?: string | null; workplace?: string | null };
};

export function ActionSituationCard({ action: a, proposedNames }: Props) {
  // Igual que el documento: sin el dato en el registro, el tipo decide por categoría (ENTRY/MOVEMENT/SALARY_CHANGE).
  const showsProposed = a.showProposedSituation !== false;
  const proposedLabel = a.leaveReasonName ? `${a.actionTypeName}: ${a.leaveReasonName}` : a.actionTypeName;

  const rows: ComparisonRow[] = [
    {
      label: 'Proceso institucional',
      left: a.originInstitutionalProcessName ?? a.previousInstitutionalProcessName,
      right: a.institutionalProcessName ?? proposedNames.institutionalProcess ?? a.destinationDepartmentTypeName,
    },
    {
      label: 'Nivel de gestión',
      left: a.originManagementLevelName ?? a.previousManagementLevelName,
      right: a.managementLevelName ?? proposedNames.managementLevel ?? a.destinationDepartmentTypeDescription,
    },
    { label: 'Unidad administrativa', left: a.originDepartmentName, right: a.destinationDepartmentName },
    {
      label: 'Lugar de trabajo',
      left: a.originWorkplaceName ?? a.previousWorkplaceName,
      right: a.workplaceName ?? proposedNames.workplace,
    },
    { label: 'Denominación del puesto', left: a.originJobTitle, right: a.destinationJobTitle },
    { label: 'Grupo ocupacional', left: a.originOccupationalGroupName, right: a.destinationOccupationalGroupName },
    { label: 'Grado', left: a.originGradeName, right: a.destinationGradeName },
    { label: 'Remuneración mensual (RMU)', left: formatMoney(a.previousRmu), right: formatMoney(a.newRmu) },
    { label: 'Partida presupuestaria', left: a.originBudgetCode, right: a.destinationBudgetCode },
    { label: 'Código presupuestario', left: a.originBudgetProgramCode, right: a.destinationBudgetProgramCode },
  ];

  return (
    <ComparisonTable
      ariaLabel="Situación actual y propuesta"
      leftTitle="Situación actual"
      rightTitle={showsProposed ? 'Situación propuesta' : undefined}
      mobileTitle={showsProposed ? 'Situación actual y propuesta' : 'Situación actual'}
      leftShort="Actual:"
      rightShort="Propuesta:"
      rows={rows}
      // Sin situación propuesta: solo el nombre de la acción, como en el documento.
      footer={showsProposed ? undefined : { label: 'Situación propuesta', value: proposedLabel }}
    />
  );
}
