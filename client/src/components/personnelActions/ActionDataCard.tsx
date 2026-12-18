// src/components/personnelActions/ActionDataCard.tsx
// "Datos de la acción" del detalle: solo los campos de valor único (servidor, tipo, número, fechas,
// declaraciones). Lo que cambia entre antes y después (departamento, cargo, RMU…) va en ActionSituationCard.
import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type { PersonnelActionDetail } from '@/types/personnel-actions';
import { weekdaysLabel } from '@/lib/attendanceControlFormat';

function Field({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-2 gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 break-words font-medium">{value}</span>
    </div>
  );
}

const yesNo = (v?: boolean | null) => (v == null ? null : v ? 'Sí' : 'No');
const dateTime = (d?: string | null, t?: string | null) => (d ? `${d.slice(0, 10)} ${(t ?? '').slice(0, 5)}`.trim() : null);

/** `children`: la situación actual y propuesta, debajo de los datos y separada por una línea. */
export function ActionDataCard({ action: a, children }: { action: PersonnelActionDetail; children?: ReactNode }) {
  const effectiveTo = a.endDate && !a.endDate.startsWith('9999') ? a.endDate.slice(0, 10) : null;
  const attendanceRange = a.attendanceTimeFrom && a.attendanceTimeTo
    ? `${a.attendanceTimeFrom.slice(0, 5)}–${a.attendanceTimeTo.slice(0, 5)} · ${weekdaysLabel(a.attendanceWeekdays)}`
    : null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Datos de la acción</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-2">
          <div className="space-y-2">
            <Field label="Servidor" value={a.employeeFullName} />
            <Field label="Cédula" value={a.employeeIdCard} />
            <Field label="Régimen laboral" value={a.employeeTypeName} />
            <Field
              label="Tipo de acción"
              value={a.actionTypeParentName ? `${a.actionTypeParentName} › ${a.actionTypeName}` : a.actionTypeName}
            />
            <Field label="Motivo de la licencia" value={a.leaveReasonName} />
          </div>
          <div className="space-y-2">
            <Field label="N.º de acción" value={a.actionNumber} />
            <Field label="Fecha de la acción" value={a.actionDate?.slice(0, 10)} />
            <Field label="Rige desde" value={a.effectiveDate?.slice(0, 10)} />
            <Field label="Hasta" value={effectiveTo} />
            <Field label="Rango de asistencia" value={attendanceRange} />
            <Field label="Declaración juramentada" value={yesNo(a.swornDeclaration)} />
            <Field label="Posesión del puesto" value={yesNo(a.possessionEnabled)} />
            {a.notificationEnabled && (
              <>
                <Field label="Comunicación electrónica" value={dateTime(a.notificationDate, a.notificationTime)} />
                <Field label="Firma del servidor" value={dateTime(a.employeeSignatureDate, a.employeeSignatureTime)} />
              </>
            )}
          </div>
        </div>
        {children && (
          <>
            <Separator />
            {children}
          </>
        )}
      </CardContent>
    </Card>
  );
}
