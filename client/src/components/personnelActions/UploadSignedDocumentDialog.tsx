// src/components/personnelActions/UploadSignedDocumentDialog.tsx
// Carga del firmado de una acción: usa el diálogo único (components/documents/UploadSignedDialog) y agrega
// solo lo propio de acciones — finalizar y deshabilitar/crear cuenta AD según el tipo.
import { useToast } from '@/hooks/use-toast';
import { UploadSignedDialog } from '@/components/documents/UploadSignedDialog';
// Servicio: HrBackend — POST /api/v1/rh/personnel-actions/{id}/upload-signed-document
import { PersonnelActionsAPI } from '@/lib/api/services/contracts';
// Servicio: RepositoryUta — POST /api/provisioning/employees/by-hr-id/{hrEmployeeId}/disable
import { ProvisioningAPI } from '@/lib/api/services/provisioning';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actionId: number;
  onSuccess?: () => void;
  // Comportamiento automático post-carga según el tipo de acción
  requiresAdUserDisable?: boolean;  // Baja/Renuncia: auto-finaliza + deshabilita cuenta AD
  requiresAdUserCreation?: boolean; // Ingreso: auto-finaliza + finaliza acción vigente anterior
  employeeId?: number;              // Necesario para llamar disableByHrEmployeeId
  onAutoFinalize?: () => Promise<void>;
  onFinalizePreviousAction?: () => Promise<void>;
  /** 2026-07-06: si el tipo participa en la cadena de "vigente", el backend ya
   * transicionó FIRMADO_CARGADO->VIGENTE y cerró la anterior automáticamente
   * dentro de la misma llamada de carga — no se debe llamar onAutoFinalize ni
   * onFinalizePreviousAction (eso movería la acción recién vigente a FINALIZADO). */
  reachesVigente?: boolean;
  /**
   * true solo desde la pantalla de "Ingresar Histórico": le indica al backend que
   * omita aprovisionamiento/bloqueo de cuenta AD y cierre de régimen por separación
   * (un registro histórico no debe disparar efectos de "evento en vivo"). Por eso
   * mismo, la pantalla de histórico tampoco debe pasar requiresAdUserDisable/
   * requiresAdUserCreation/employeeId/onAutoFinalize/onFinalizePreviousAction —
   * deben quedar en sus valores por defecto para que este diálogo no dispare esos
   * efectos por su cuenta desde el frontend tampoco.
   */
  isHistoricalEntry?: boolean;
};

export function UploadSignedDocumentDialog({
  open,
  onOpenChange,
  actionId,
  onSuccess,
  requiresAdUserDisable = false,
  requiresAdUserCreation = false,
  employeeId,
  onAutoFinalize,
  onFinalizePreviousAction,
  reachesVigente = false,
  isHistoricalEntry = false,
}: Props) {
  const { toast } = useToast();

  // Pasos posteriores según el tipo de acción.
  // 2026-07-06: si reachesVigente=true, el backend ya hizo todo (transición a VIGENTE + cierre de la
  // anterior + registro de movimiento/régimen) dentro de la misma llamada — aquí solo se informa.
  const afterRegister = async () => {
    if (reachesVigente) {
      toast({ title: 'Acción vigente', description: 'La acción quedó vigente automáticamente al cargar el documento firmado.' });
      return;
    }

    if (requiresAdUserDisable) {
      // Auto-finaliza la acción y deshabilita la cuenta AD.
      // Servicio: HrBackend — POST /api/v1/rh/personnel-actions/{id}/finalize
      if (onAutoFinalize) {
        try {
          await onAutoFinalize();
        } catch {
          toast({ variant: 'destructive', title: 'Error al finalizar la acción automáticamente.' });
        }
      }
      // Servicio: RepositoryUta — quita al empleado del grupo activo y mueve su cuenta a OU Inactivos.
      if (employeeId) {
        const disableResp = await ProvisioningAPI.disableByHrEmployeeId(employeeId);
        if (disableResp.status === 'success') {
          toast({ title: 'Cuenta AD deshabilitada', description: 'Usuario removido del grupo activo y movido a OU Inactivos.' });
        } else {
          toast({ variant: 'destructive', title: 'No se pudo deshabilitar la cuenta AD', description: disableResp.error?.message });
        }
      }
    } else if (requiresAdUserCreation) {
      // Auto-finaliza la acción actual y cierra la vigente anterior.
      // Servicio: HrBackend — POST /api/v1/rh/personnel-actions/{id}/finalize
      if (onAutoFinalize) {
        try {
          await onAutoFinalize();
        } catch {
          toast({ variant: 'destructive', title: 'Error al finalizar la acción automáticamente.' });
        }
      }
      // Servicio: HrBackend — GET by-employee + POST {prevId}/finalize
      if (onFinalizePreviousAction) {
        try {
          await onFinalizePreviousAction();
        } catch {
          toast({ variant: 'destructive', title: 'Error al finalizar la acción vigente anterior.' });
        }
      }
    }
  };

  return (
    <UploadSignedDialog
      open={open}
      onOpenChange={onOpenChange}
      kind="action"
      id={actionId}
      description={
        <>
          Sube el documento con las firmas manuales para continuar el trámite.
          {(requiresAdUserDisable || requiresAdUserCreation) && (
            <span className="block mt-1 text-warning text-xs font-medium">
              {requiresAdUserDisable
                ? 'Al confirmar, la acción se finalizará automáticamente y se deshabilitará la cuenta AD del empleado.'
                : 'Al confirmar, la acción se finalizará automáticamente y se cerrará la acción de personal vigente anterior.'}
            </span>
          )}
        </>
      }
      register={(payload) => PersonnelActionsAPI.uploadSignedDocument(actionId, { ...payload, isHistoricalEntry })}
      invalidateKeys={[
        ['personnel-action', actionId],
        ['personnel-actions'],
        ['personnel-action-history', actionId],
      ]}
      successDescription="La acción pasó a FIRMADO_CARGADO."
      afterRegister={afterRegister}
      onSuccess={onSuccess}
    />
  );
}
