// src/components/contracts/ContractDialog.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  SearchableSelect,
  type SearchItem,
} from "@/components/contracts/SearchableSelect";
import {
  FileText,
  User,
  Building2,
  Briefcase,
  Workflow,
  Save,
  Edit3,
  Eye,
  AlertCircle,
  CheckCircle2,
  Clock,
  FolderOpen,
  History,
  Plus,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Award,
  Loader2,
} from "lucide-react";

import {
  ReusableDocumentManager,
  type ReusableDocumentManagerHandle,
} from "@/components/ReusableDocumentManager";
import {
  RequiredDocumentsChecklist,
  type RequiredDocumentsChecklistHandle,
} from "@/components/shared/RequiredDocumentsChecklist";
import { REF_TYPE_CATEGORIES } from "@/features/refTypeCategories";

import { PersonSearchCombobox } from "@/components/personnelActions/PersonSearchCombobox";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";

import {
  FinancialCertificationAPI,
  ContractTypeAPI,
  DepartamentosAPI,
  ContractsRHAPI,
  ContractRequestAPI,
  VwJobWithDegreeAndGroupAPI,
  DocumentsAPI,
  AcademicLadderAPI,
  VwAuthorityAPI,
} from "@/lib/api";
import { Switch } from "@/components/ui/switch";
import type { VwJobWithDegreeAndGroup } from "@/lib/api";
import type { DocumentUploadResultDto } from "@/types/documents";
import { useDirectoryParams } from "@/hooks/directoryParams/useDirectoryParams";
import { JobSelect } from "@/components/ui/JobSelect";
import { useRefTypesByCategory } from "@/hooks/useRefTypes";
import { DepartmentSelect } from "@/components/departments/DepartmentSelect";
import { EmployeeCombobox } from "@/components/ui/EmployeeCombobox";

import {
  CONTRACT_DIRECTORY_CODE,
  CONTRACT_ENTITY_TYPE,
  FINANCE_CERTIFICATION_DIRECTORY_CODE,
  FINANCE_CERTIFICATION_ENTITY_TYPE,
  CONTRACT_REQUEST_DIRECTORY_CODE,
  CONTRACT_REQUEST_ENTITY_TYPE,
} from "@/features/constants";
import { getEntityId, getEntityLabel } from "@/utils/options";


import { useToast } from "@/hooks/use-toast";
import { parseApiError } from "@/lib/error-handling";
import { dateRangeError } from "@/lib/dateRangeValidation";
import { useContractWorkflow } from "@/hooks/contracts/useContractWorkflow";
import { useContractDetail } from "@/hooks/contracts/useContractDetail";
import { ContractHistory } from "@/components/contracts/ContractHistory";
import { AddendumList } from "@/components/contracts/AddendumList";
import { ContractActions } from "@/components/contracts/ContractActions";
import { DocumentPreviewPanel } from "@/components/documents/DocumentPreviewPanel";
import {
  RequestPeoplePicker,
  type RequestPersonItem,
} from "@/components/contracts/RequestPeoplePicker";
import { logger } from "@/lib/logger";
import { useContractEligibility } from "@/hooks/contracts/useContractEligibility";
import { ContractEligibilityPanel } from "@/components/contracts/ContractEligibilityPanel";
import {
  CONTRACT_HOURS_FIELD_ID,
  extractEligibilityConflict,
  isEligibilitySatisfied,
} from "@/components/contracts/contractEligibility.utils";
import type { ContractEligibilityDto, ContractEligibilityParams } from "@/types/contract";

type DialogMode = "create" | "view" | "edit";

type ContractsCreateDto = {
  certificationID?: number | null;
  parentID?: number | null;
  contractCode: string;
  personID: number;
  contractTypeID: number;
  departmentID: number;
  jobID?: number | null;
  startDate: string;
  endDate: string;
  status: number;
  contractDescription?: string | null;
  authorityNominatorId?: number | null;
  dthDirectorId?: number | null;
  /** Indica si la firma se realiza por delegación (la autoridad nominadora es el delegado, no la Rectora). */
  isDelegation?: boolean;
  /** Auto-poblado desde solicitud al crear. Solo lectura. */
  laborRegimeID?: number | null;
  workModalityID?: number | null;
  contractedHours?: number | null;
  /** true solo desde "Ingresar Histórico": el backend exige fechas anteriores a hoy. */
  isHistoricalEntry?: boolean;
  /** Justificación (mín. 20 caracteres) cuando el contrato corre en paralelo con otro régimen. */
  parallelJustification?: string | null;
};

type ContractsUpdateDto = ContractsCreateDto & {
  contractID: number;
  rowVersion?: string | null;
};

type ContractLike = {
  contractID?: number;
  ContractID?: number;
  id?: number;
  rowVersion?: string | null;
  certificationID?: number | null;
  parentID?: number | null;
  contractCode?: string;
  personID?: number;
  contractTypeID?: number;
  departmentID?: number;
  jobID?: number | null;
  startDate?: string;
  endDate?: string;
  status?: number;
  contractDescription?: string | null;
  authorityNominatorId?: number | null;
  dthDirectorId?: number | null;
  isDelegation?: boolean;
  laborRegimeID?: number | null;
  laborRegimeName?: string | null;
  workModalityID?: number | null;
  workModalityName?: string | null;
  contractedHours?: number | null;
};

/**
 * Ejecuta una subida de documentos y lanza si no quedó completa (null = falló antes de subir;
 * `failed` > 0 = subida parcial). Con 0 archivos seleccionados no hace nada.
 */
async function assertUploadOk(
  selectedCount: number,
  upload: () => Promise<DocumentUploadResultDto | null | undefined> | undefined
): Promise<void> {
  if (selectedCount <= 0) return;
  const result = await upload();
  if (!result) throw new Error("Revise los archivos seleccionados: no se pudieron subir.");
  if (result.failed > 0 || result.uploaded < result.total) {
    const detail = result.items?.find((i) => !i.success)?.message ?? result.message;
    throw new Error(`${result.failed} archivo(s) no se subieron. ${detail ?? ""}`.trim());
  }
}

/** Mensaje de un fallo de subida: conserva el texto de assertUploadOk (parseApiError lo reemplaza por uno genérico). */
function uploadErrorText(err: unknown): string {
  return err instanceof Error ? err.message : parseApiError(err).message;
}

/** Id de un ref_Type: el servidor lo envía como `typeId`; `typeID` es el nombre heredado. */
function refTypeIdOf(rt: { typeId?: number; typeID?: number } | null | undefined): number {
  return Number(rt?.typeId ?? rt?.typeID ?? 0);
}

function getContractId(x?: ContractLike | null): number | undefined {
  const v = x?.contractID ?? x?.ContractID ?? x?.id;
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

function buildEmptyForm(
  initial?: Partial<ContractsCreateDto>
): ContractsCreateDto {
  return {
    contractCode: "",
    personID: 0,
    contractTypeID: 0,
    departmentID: 0,
    jobID: null,
    certificationID: null,
    parentID: null,
    startDate: "",
    endDate: "",
    status: 0,
    contractDescription: null,
    authorityNominatorId: null,
    dthDirectorId: null,
    isDelegation: false,
    laborRegimeID: null,
    workModalityID: null,
    contractedHours: null,
    ...initial,
  };
}

function buildFormFromSelected(
  selected?: ContractLike | null,
  initial?: Partial<ContractsCreateDto>
): ContractsCreateDto {
  return {
    certificationID: selected?.certificationID ?? null,
    parentID: selected?.parentID ?? null,
    contractCode: selected?.contractCode ?? "",
    personID: selected?.personID ?? 0,
    contractTypeID: selected?.contractTypeID ?? 0,
    departmentID: selected?.departmentID ?? 0,
    jobID: selected?.jobID ?? null,
    startDate: (selected?.startDate ?? "").slice(0, 10),
    endDate: (selected?.endDate ?? "").slice(0, 10),
    status: selected?.status ?? 0,
    contractDescription: selected?.contractDescription ?? null,
    authorityNominatorId: selected?.authorityNominatorId ?? null,
    dthDirectorId: selected?.dthDirectorId ?? null,
    isDelegation: selected?.isDelegation ?? false,
    laborRegimeID: (() => {
      const v = selected?.laborRegimeID ?? null;
      if (!v) return null;
      const legacyMap: Record<number, number> = { 2008: 57, 2009: 59, 2010: 58 };
      return legacyMap[v] ?? v;
    })(),
    workModalityID: selected?.workModalityID ?? null,
    contractedHours: selected?.contractedHours ?? null,
    ...initial,
  };
}

function extractNumericId(obj: unknown): number | undefined {
  const raw: any = obj;
  if (raw == null) return undefined;

  if (typeof raw === "number" && Number.isFinite(raw)) return raw;

  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s) return undefined;

    const n = Number(s);
    if (Number.isFinite(n)) return n;

    const m = s.match(/\d+/);
    if (m) {
      const n2 = Number(m[0]);
      if (Number.isFinite(n2)) return n2;
    }

    return undefined;
  }

  if (typeof raw === "object") {
    const candidates = [
      raw.id,
      raw.value,
      raw.typeID,
      raw.TypeID,

      raw.personId,
      raw.departmentId,
      raw.contractTypeId,
      raw.certificationId,
      raw.parentId,
      raw.jobId,
      raw.contractId,

      raw.personID,
      raw.PersonID,
      raw.departmentID,
      raw.DepartmentID,
      raw.jobID,
      raw.JobID,
      raw.certificationID,
      raw.CertificationID,
      raw.contractTypeID,
      raw.ContractTypeID,
      raw.parentID,
      raw.ParentID,
      raw.contractID,
      raw.ContractID,
    ];

    for (const c of candidates) {
      const n = extractNumericId(c);
      if (typeof n === "number") return n;
    }
  }

  return undefined;
}

function toSearchItems(items: any[]): SearchItem[] {
  const seen = new Set<number>();
  const out: SearchItem[] = [];

  for (const x of items ?? []) {
    const id = extractNumericId(getEntityId(x) ?? x);
    if (!id || !Number.isFinite(id)) continue;
    if (seen.has(id)) continue;

    seen.add(id);
    out.push({
      value: String(id),
      label: String(getEntityLabel(x) ?? id),
    });
  }

  return out;
}


export function ContractDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: DialogMode;
  setMode: (m: DialogMode) => void;
  selected?: ContractLike | null;
  initial?: Partial<ContractsCreateDto>;
  /** Se llama con el id del contrato recién creado, antes de cerrar el diálogo. */
  onCreated?: (contractId: number) => void;
  /**
   * Fecha máxima permitida (YYYY-MM-DD) para startDate/endDate del paso 2 del
   * wizard de creación. Usado únicamente por la pantalla de "Ingresar Histórico"
   * (un contrato histórico ya concluyó — no puede empezar ni terminar hoy o en
   * el futuro). Sin este prop, el comportamiento de creación normal no cambia.
   */
  maxDate?: string;
}) {
  const { open, onOpenChange, mode, setMode, selected, initial, maxDate, onCreated } = props;

  const isCreate = mode === "create";
  const isView = mode === "view";

  const qc = useQueryClient();
  const { toast } = useToast();
  const docManagerRef = useRef<ReusableDocumentManagerHandle>(null);
  const certDocManagerRef = useRef<ReusableDocumentManagerHandle>(null);
  const requestDocManagerRef = useRef<ReusableDocumentManagerHandle>(null);
  const requiredDocsRef = useRef<RequiredDocumentsChecklistHandle>(null);
  const dialogContentRef = useRef<HTMLDivElement>(null);

  // true mientras un cambio de `form` viene de un efecto del sistema (hidratación, valor
  // por defecto, refresco tras guardar) y no de una edición real del usuario — evita marcar
  // "cambios sin guardar" por algo que el propio formulario hizo solo.
  const isSystemFormUpdateRef = useRef(false);
  const [isSavingFromExitGuard, setIsSavingFromExitGuard] = useState(false);
  const {
    setIsFormDirty,
    handleOpenChange: guardedOpenChange,
    close: closeGuarded,
    confirmOpen,
    confirmExit,
    closeConfirm,
  } = useUnsavedChangesGuard(onOpenChange);

  const { data: accessModuleTypes } = useRefTypesByCategory(REF_TYPE_CATEGORIES.ACCESS_MODULE_TYPE);
  const contractsModuleId = useMemo(() => {
    const contractsModule = accessModuleTypes.find((rt: any) => rt.name === "CONTRACTS");
    return contractsModule ? ((contractsModule as any).typeId ?? (contractsModule as any).typeID ?? null) : null;
  }, [accessModuleTypes]);

  const [form, setForm] = useState<ContractsCreateDto>(() =>
    buildEmptyForm(initial)
  );
  const [activeTab, setActiveTab] = useState<string>("info");
  const [wizardStep, setWizardStep] = useState(1);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [showCertDocs, setShowCertDocs] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<number | null>(null);
  const [showRequestDocs, setShowRequestDocs] = useState(false);

  const [isReservingCode, setIsReservingCode] = useState(false);
  const [parallelJustification, setParallelJustification] = useState("");
  // Conflicto de elegibilidad devuelto por el servidor (409) al guardar; se limpia al cambiar los datos.
  const [eligibilityConflict, setEligibilityConflict] = useState<ContractEligibilityDto | null>(null);

  // persona del detalle de solicitud seleccionada para pre-completar el form
  const [selectedRequestPersonId, setSelectedRequestPersonId] = useState<number | null>(null);
  const [isPersonFromDetail, setIsPersonFromDetail] = useState(false);
  const [selectedPersonLabel, setSelectedPersonLabel] = useState<string | null>(null);

  const selectedId = useMemo(() => getContractId(selected), [selected]);

  useEffect(() => {
    if (!open) {
      return;
    }

    setIsFormDirty(false);
    isSystemFormUpdateRef.current = true;
    setForm(
      isCreate
        ? buildEmptyForm(initial)
        : buildFormFromSelected(selected, initial)
    );
    setActiveTab(isCreate ? "info" : "overview");
    setWizardStep(1);
    setValidationErrors([]);
    setShowCertDocs(false);
    setSelectedRequestId(null);
    setShowRequestDocs(false);
    setSelectedRequestPersonId(null);
    setIsPersonFromDetail(false);
    setSelectedPersonLabel(null);
    docManagerRef.current?.clearSelected();
    requiredDocsRef.current?.clearSelected();
    // Forzar carga de archivos cuando se abre un contrato existente
    if (!isCreate && selectedId) {
      setTimeout(() => {
        docManagerRef.current?.refresh(selectedId);
      }, 150);
    }
  }, [open, isCreate, selectedId, selected, initial]);

  // Cualquier cambio de `form` mientras el diálogo está abierto se considera una edición
  // real del usuario, salvo que venga marcado como actualización del sistema (hidratación,
  // valor por defecto, refresco tras guardar) — ver los `isSystemFormUpdateRef.current = true`
  // puestos justo antes de esos `setForm` puntuales.
  useEffect(() => {
    if (!open) return;
    if (isSystemFormUpdateRef.current) {
      isSystemFormUpdateRef.current = false;
      return;
    }
    if (isView) return;
    setIsFormDirty(true);
  }, [form, open, isView, setIsFormDirty]);

  // Lookups normales
  // Solo carga certificaciones APROBADAS para el selector de creación
  const qCerts = useQuery({
    queryKey: ["financial-certifications", "approved"],
    queryFn: () => FinancialCertificationAPI.paged({ statusName: "APROBADA", pageSize: 200 }),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const qTypes = useQuery({
    queryKey: ["contract-types"],
    queryFn: () => ContractTypeAPI.list(),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const qDepts = useQuery({
    queryKey: ["departments"],
    queryFn: () => DepartamentosAPI.list(),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const qJobs = useQuery({
    queryKey: ['vw-jobs-select', 'all'],
    queryFn: () => VwJobWithDegreeAndGroupAPI.getAll(),
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });

  const qAcademicLadder = useQuery({
    queryKey: ['academic-ladder', 'all'],
    queryFn: () => AcademicLadderAPI.getAll(),
    enabled: open,
    staleTime: 10 * 60 * 1000,
  });
  const academicLadders: any[] = (() => {
    const d = qAcademicLadder.data as any;
    if (d?.status === "success") return Array.isArray(d.data) ? d.data : [];
    if (d?.success) return Array.isArray(d.data) ? d.data : [];
    return [];
  })();


  // Autoridad activa vigente del departamento del contrato (ej. Decano de la facultad),
  // usada para preseleccionar la autoridad nominadora cuando el contrato es por delegación.
  const qDeptAuthority = useQuery({
    queryKey: ["dept-authority", form.departmentID],
    queryFn: () => VwAuthorityAPI.getByDepartment(form.departmentID),
    enabled: open && !!form.isDelegation && !!form.departmentID,
    staleTime: 60_000,
  });

  // Al activar "Es por delegación" en un contrato sin autoridad nominadora asignada,
  // preseleccionar automáticamente la autoridad activa del departamento (editable después).
  useEffect(() => {
    if (!form.isDelegation || form.authorityNominatorId || isView) return;
    const rows = qDeptAuthority.data?.status === "success" ? qDeptAuthority.data.data ?? [] : [];
    const active = rows.find((a) => a.isActive && !a.endDate) ?? rows[0];
    if (active) {
      setForm((f) => ({ ...f, authorityNominatorId: active.employeeID }));
    }
  }, [form.isDelegation, form.departmentID, qDeptAuthority.data, isView]);

  // paged devuelve { items, page, ... }
  const certs: any[] =
    qCerts.data?.status === "success"
      ? ((qCerts.data.data as any)?.items ?? [])
      : [];
  const types =
    qTypes.data?.status === "success" ? qTypes.data.data ?? [] : [];
  const depts =
    qDepts.data?.status === "success" ? qDepts.data.data ?? [] : [];
  const jobs: VwJobWithDegreeAndGroup[] =
    qJobs.data?.status === "success" ? qJobs.data.data ?? [] : [];

  const entityId = isCreate ? undefined : selectedId;

  const docDetail = useContractDetail(entityId ?? null);
  const docStatusCode = docDetail.docStatus?.documentStatus ?? "BORRADOR";

  // Tipos y tamaño permitidos los define HR.tbl_DirectoryParameters (lo mismo que valida el servidor).
  const { params: contractDirParams } = useDirectoryParams(CONTRACT_DIRECTORY_CODE);

  const wf = useContractWorkflow({
    enabled: open,
    currentStatusTypeId: form.status,
  });

  const qAttachments = useQuery({
    queryKey: ["contract-attachments", entityId],
    queryFn: () =>
      DocumentsAPI.listByEntity({
        directoryCode: CONTRACT_DIRECTORY_CODE,
        entityType: CONTRACT_ENTITY_TYPE,
        entityId: String(entityId!),
        status: 1,
      }),
    enabled: open && !!entityId,
    staleTime: 30_000,
  });
  const attachments: any[] =
    qAttachments.data?.status === "success" ? qAttachments.data.data ?? [] : [];

  const selectedType = useMemo(
    () =>
      types.find(
        (t: any) => extractNumericId(getEntityId(t) ?? t) === form.contractTypeID
      ),
    [types, form.contractTypeID]
  );

  const selectedDept = useMemo(
    () =>
      depts.find(
        (d) => extractNumericId(getEntityId(d) ?? d) === form.departmentID
      ),
    [depts, form.departmentID]
  );

  const selectedJob = useMemo(
    () => jobs.find((j) => j.jobID === (form.jobID ?? undefined)),
    [jobs, form.jobID]
  );

  const selectedCert = useMemo(
    () =>
      certs.find(
        (c: any) =>
          extractNumericId(getEntityId(c) ?? c) ===
          (form.certificationID ?? undefined)
      ) as any | undefined,
    [certs, form.certificationID]
  );

  // requestId de la solicitud de contrato asociada a la certificación seleccionada
  const certRequestId: number | null = useMemo(() => {
    if (!selectedCert) return null;
    const raw = selectedCert.requestId ?? selectedCert.RequestId ?? selectedCert.requestID ?? null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [selectedCert]);

  // Auto-vincula solicitud cuando la certificación tiene requestId
  useEffect(() => {
    if (!open || !form.certificationID) return;
    if (certRequestId != null && certRequestId > 0) {
      setSelectedRequestId(certRequestId);
      setShowRequestDocs(false);
    }
  }, [open, form.certificationID, certRequestId]);

  const isRootContract = !form.parentID;

  const isCertApproved = useMemo(() => {
    if (!form.certificationID) return true;
    const name = (selectedCert?.statusName ?? selectedCert?.StatusName ?? "").toUpperCase();
    return name === "APROBADA";
  }, [form.certificationID, selectedCert]);

  const isAdendumType = useMemo(() => {
    if (!form.contractTypeID) return false;
    const t = types.find(
      (t: any) => extractNumericId(getEntityId(t) ?? t) === form.contractTypeID
    ) as any;
    const name = (t ? getEntityLabel(t) : "").toLowerCase().trim();
    return name.includes("adendum") || name.includes("addendum");
  }, [types, form.contractTypeID]);

  const qParentContracts = useQuery({
    queryKey: ["contracts-rh", "parents-select"],
    queryFn: () => ContractsRHAPI.listPaged({ page: 1, pageSize: 200 }),
    enabled: open && (isAdendumType || !!form.parentID),
    staleTime: 60_000,
  });

  // Control de contratos en paralelo/duplicados: al editar solo se evalúa si cambió persona, tipo,
  // régimen o fechas (igual que el servidor); al crear, cuando ya hay persona, tipo y fechas.
  const eligibilityParams = useMemo<ContractEligibilityParams | null>(() => {
    if (!open || isView) return null;
    if (!form.personID || !form.contractTypeID || !form.startDate || !form.endDate) return null;
    if (form.endDate < form.startDate) return null;
    if (!isCreate) {
      const unchanged =
        form.personID === (selected?.personID ?? 0) &&
        form.contractTypeID === (selected?.contractTypeID ?? 0) &&
        (form.laborRegimeID ?? null) === (selected?.laborRegimeID ?? null) &&
        form.startDate === (selected?.startDate ?? "").slice(0, 10) &&
        form.endDate === (selected?.endDate ?? "").slice(0, 10);
      if (unchanged) return null;
    }
    return {
      personId: form.personID,
      contractTypeId: form.contractTypeID,
      startDate: form.startDate,
      endDate: form.endDate,
      parentId: form.parentID ?? null,
      excludeContractId: isCreate ? null : (selectedId ?? null),
      laborRegimeId: form.laborRegimeID ?? null,
      contractedHours: form.contractedHours ?? null,
      isHistoricalEntry: !!maxDate,
    };
  }, [open, isView, isCreate, form, selected, selectedId, maxDate]);

  const { eligibility, isChecking: isCheckingEligibility } = useContractEligibility(eligibilityParams);
  const effectiveEligibility = eligibilityConflict ?? eligibility;
  const eligibilitySatisfied = isEligibilitySatisfied(effectiveEligibility, parallelJustification);

  const eligibilityKey = eligibilityParams ? JSON.stringify(eligibilityParams) : null;
  useEffect(() => {
    setEligibilityConflict(null);
  }, [eligibilityKey]);

  const qPendingCount = useQuery({
    queryKey: ["contract-request-pending-count", certRequestId],
    queryFn: () => ContractRequestAPI.pendingCount(certRequestId!),
    enabled: open && isRootContract && certRequestId != null && certRequestId > 0,
    staleTime: 30_000,
  });

  // Fetch de la solicitud para obtener WorkModalityID y NumberHour (solo lectura en contratos)
  const qRequest = useQuery({
    queryKey: ["contract-request-detail", certRequestId],
    queryFn: () => ContractRequestAPI.get(certRequestId!),
    enabled: open && isRootContract && certRequestId != null && certRequestId > 0,
    staleTime: 60_000,
  });

  const requestDetail: any = (() => {
    const d = qRequest.data as any;
    if (d?.status === "success") return d.data;
    if (d?.success) return d.data;
    return null;
  })();

  // Auto-poblar laborRegimeID, workModalityID y contractedHours desde la solicitud
  useEffect(() => {
    if (!isCreate || !requestDetail) return;
    setForm((f) => ({
      ...f,
      workModalityID: f.workModalityID ?? (requestDetail.workModalityId ?? requestDetail.WorkModalityId ?? null),
      contractedHours: f.contractedHours ?? (requestDetail.numberHour ?? requestDetail.NumberHour ?? null),
    }));
  }, [isCreate, requestDetail]);

  // Normalizar valores legacy LABOR_REGIME (2008/2009/2010) → CONTRACT_TYPE (57/58/59)
  useEffect(() => {
    const legacyMap: Record<number, number> = { 2008: 57, 2009: 59, 2010: 58 };
    if (form.laborRegimeID && legacyMap[form.laborRegimeID]) {
      setForm((f) => ({ ...f, laborRegimeID: legacyMap[f.laborRegimeID!] }));
    }
  }, [form.laborRegimeID]);

  // Auto-derivar laborRegimeID desde PersonalContractTypeId del tipo seleccionado
  // PersonalContractTypeId ya migrado a CONTRACT_TYPE: 57=LOSEP, 58=LOES, 59=CT
  useEffect(() => {
    if (!form.contractTypeID || form.laborRegimeID) return;
    const selectedType = types.find((t: any) => extractNumericId(getEntityId(t) ?? t) === form.contractTypeID) as any;
    const pct = selectedType?.personalContractTypeId ?? selectedType?.PersonalContractTypeId ?? selectedType?.personalContractTypeID;
    if (!pct) return;
    const derived = pct === 57 ? 57 : pct === 58 ? 58 : pct === 59 ? 59 : null;
    if (derived && form.laborRegimeID !== derived) {
      setForm((f) => ({ ...f, laborRegimeID: derived }));
    }
  }, [form.contractTypeID, types]);

  // Nombres legibles para régimen y modalidad
  // Nombres exactos de ref_Types CONTRACT_TYPE
  const LABOR_REGIME_NAMES: Record<number, string> = { 57: "LOSEP", 58: "LOES", 59: "Código Trabajo" };
  const WORK_MODALITY_NAMES: Record<number, string> = { 143: "Medio Día", 144: "Día Completo", 145: "Por Horas" };

  const laborRegimeName  = form.laborRegimeID  ? (LABOR_REGIME_NAMES[form.laborRegimeID]  ?? `Régimen ${form.laborRegimeID}`)  : null;
  const workModalityName = form.workModalityID ? (WORK_MODALITY_NAMES[form.workModalityID] ?? `Modalidad ${form.workModalityID}`) : null;

  // ¿El contrato es régimen LOES (58)? → cargo desde AcademicLadder. LOSEP(57)/CT(59) → JobSelect
  const isLoesContract = form.laborRegimeID === 58;

  const pendingCount: number | null = useMemo(() => {
    if (!isRootContract) return null;
    if (qPendingCount.data?.status === "success") {
      return qPendingCount.data.data.pendingCount ?? null;
    }
    return null;
  }, [isRootContract, qPendingCount.data]);

  // Items enriquecidos para el SearchableSelect de certificaciones
  const certItems = useMemo<SearchItem[]>(() => {
    return certs
      .map((c: any) => {
        const id = extractNumericId(getEntityId(c) ?? c);
        if (!id) return null;
        const code = c.certCode ?? c.CertCode ?? '';
        const num = c.certNumber ?? c.CertNumber ?? '';
        const budget = c.budget ?? c.Budget ?? '';
        const parts = [code, num, budget].filter(Boolean);
        const label = parts.length > 0
          ? parts.join(' — ')
          : `Certificación #${id}`;
        return { value: String(id), label } as SearchItem;
      })
      .filter((x): x is SearchItem => x !== null);
  }, [certs]);


  const parentContractItems = useMemo<SearchItem[]>(() => {
    const raw =
      qParentContracts.data?.status === "success"
        ? ((qParentContracts.data.data as any)?.items ?? [])
        : [];
    return (raw as any[])
      .filter((c) => !c.parentID)
      .map((c) => {
        const id = c.contractID ?? c.ContractID;
        const code = c.contractCode ?? "";
        return {
          value: String(id),
          label: code ? `#${id} — ${code}` : `Contrato #${id}`,
        } as SearchItem;
      })
      .filter((x) => !!x.value && x.value !== "undefined" && x.value !== "0");
  }, [qParentContracts.data]);

  // ref_Types llega como `typeId` (hook cacheado); `typeID` queda solo por compatibilidad. Comparar
  // solo con `typeID` dejaba el estado como "Estado 152" y bloqueaba la edición de documentos.
  const statusPreview = useMemo(() => {
    const s = wf.statuses.find((x: any) => refTypeIdOf(x) === Number(form.status));
    return s ? s.name : `Estado ${form.status}`;
  }, [wf.statuses, form.status]);

  // Igual que ContractDetail.tsx: fuera de BORRADOR/GENERADO el contrato ya avanzó de
  // trámite — no se debe poder entrar a modo edición (ni adjuntar archivos) desde aquí. Para
  // corregir un contrato ya avanzado, usar la página de Corrección.
  const isEditableContractStatus = isCreate || ['BORRADOR', 'GENERADO'].includes(statusPreview);

  const borradorStatusId = useMemo(() => {
    const s = wf.statuses.find((x: any) => x.name === "BORRADOR");
    return s ? refTypeIdOf(s) : null;
  }, [wf.statuses]);

  // En create mode, fijar el estado inicial a BORRADOR cuando carguen los ref_types
  useEffect(() => {
    if (!isCreate || !open || !borradorStatusId) return;
    isSystemFormUpdateRef.current = true;
    setForm((f) => ({ ...f, status: borradorStatusId }));
  }, [isCreate, open, borradorStatusId]);

  function handleSelectRequestPerson(person: RequestPersonItem) {
    setSelectedRequestPersonId(person.requestPersonId);
    setIsPersonFromDetail(person.personId != null);
    setSelectedPersonLabel(person.personFullName ?? null);

    setForm((f) => ({
      ...f,
      ...(person.personId != null ? { personID: person.personId } : {}),
      ...(person.jobId > 0 ? { jobID: person.jobId } : {}),
      ...(person.startDate ? { startDate: person.startDate.slice(0, 10) } : {}),
      ...(person.endDate ? { endDate: person.endDate.slice(0, 10) } : {}),
    }));
  }

  const createMut = useMutation({
    mutationFn: (dto: ContractsCreateDto) => ContractsRHAPI.create(dto),
  });

  const updateMut = useMutation({
    mutationFn: async (dto: ContractsUpdateDto) => {
      const res = await ContractsRHAPI.update(dto.contractID, dto);
      if (res.status !== "success") throw res.error;
      return res;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["contracts-rh"] });

      const selCount = docManagerRef.current?.getSelectedCount() ?? 0;
      if (selCount > 0 && entityId) {
        try {
          await assertUploadOk(selCount, () => docManagerRef.current?.uploadAll(entityId));
        } catch (err) {
          toast({
            title: "⚠️ Contrato guardado",
            description: `Los datos se guardaron, pero los documentos no: ${uploadErrorText(err)}`,
            variant: "destructive",
          });
        }
      }

      setIsFormDirty(false);
      setMode("view");
    },
    onError: (err: unknown) => {
      const conflict = extractEligibilityConflict(err);
      if (conflict) {
        setEligibilityConflict(conflict);
        return;
      }
      toast({
        title: "❌ Error al guardar",
        description: parseApiError(err).message,
        variant: "destructive",
      });
    },
  });

  function validateForm(): string[] {
    const errors: string[] = [];

    if (!form.contractCode?.trim())
      errors.push("El código del contrato es obligatorio");
    if (!form.personID || form.personID <= 0)
      errors.push("Debe seleccionar una persona");
    if (!form.contractTypeID || form.contractTypeID <= 0)
      errors.push("Debe seleccionar un tipo de contrato");
    if (isAdendumType && !form.parentID)
      errors.push("El adendum requiere seleccionar un contrato padre");
    if (!form.departmentID || form.departmentID <= 0)
      errors.push("Debe seleccionar un departamento");
    if (!form.startDate)
      errors.push("La fecha de inicio es obligatoria");
    if (!form.endDate)
      errors.push("La fecha de fin es obligatoria");

    // Rango invertido: mismo texto arriba (visible tras el scroll) y bajo "Fecha de Fin".
    if (dateRangeMsg) errors.push(dateRangeMsg);

    // Registro histórico: el atributo `max` del <input type=date> no bloquea un valor
    // ya asignado (texto pegado, escritura manual) — hay que revalidar aquí antes de enviar.
    if (maxDate) {
      if (form.startDate && form.startDate > maxDate)
        errors.push("Registro histórico: la fecha de inicio debe ser anterior a hoy.");
      if (form.endDate && form.endDate > maxDate)
        errors.push("Registro histórico: la fecha de fin debe ser anterior a hoy.");
    }

    return errors;
  }

  /** Devuelve true si el guardado se completó (creado u actualizado), false si quedó bloqueado por validación o error. */
  async function handleSave(): Promise<boolean> {
    const errors = validateForm();

    // Solo aplica en creación: en edición la validación de documentos ya la hace el backend
    // (ContractsService.UpdateAsync) contra lo realmente subido al servidor.
    const docChecklistErrors = isCreate ? (requiredDocsRef.current?.getValidationErrors() ?? []) : [];
    errors.push(...docChecklistErrors);

    if (errors.length > 0) {
      setValidationErrors(errors);
      if (isCreate) {
        setWizardStep(docChecklistErrors.length > 0 ? 3 : dateRangeMsg ? 2 : 1);
      } else {
        setActiveTab("info");
      }
      // El diálogo tiene scroll interno — sin esto, el error puede quedar fuera de vista si
      // el usuario estaba desplazado hacia abajo (p.ej. viendo el Paso 3).
      dialogContentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      return false;
    }
    setValidationErrors([]);

    if (isCreate) {
      // Reservar el código correlativo en el backend antes de crear — salvo en registro
      // histórico, donde el código ya lo escribió el usuario a mano (es el número real
      // del documento que ya existía, no uno nuevo por generar).
      let finalContractCode = form.contractCode;
      if (!maxDate && form.contractTypeID > 0) {
        setIsReservingCode(true);
        try {
          const numRes = await ContractTypeAPI.getNextNumber(form.contractTypeID);
          if (numRes.status === "success" && numRes.data) {
            const d = numRes.data;
            finalContractCode = d.documentNumber?.trim()
              || (d.prefix
                ? `${d.prefix}-${d.year}-${String(d.sequence).padStart(3, '0')}`
                : `${d.year}-${String(d.sequence).padStart(3, '0')}`);
            setForm((f) => ({ ...f, contractCode: finalContractCode }));
          }
        } catch (e: unknown) {
          toast({ title: "❌ Error al reservar código de contrato", description: parseApiError(e).message, variant: "destructive" });
          setIsReservingCode(false);
          return false;
        } finally {
          setIsReservingCode(false);
        }
      }

      let newContractId: number | undefined;
      try {
        const res = await createMut.mutateAsync({
          ...form,
          contractCode: finalContractCode,
          isHistoricalEntry: !!maxDate,
          parallelJustification: effectiveEligibility?.requiresJustification ? parallelJustification.trim() : null,
        });
        if ((res as any).status !== "success") {
          const conflict = extractEligibilityConflict((res as any).error);
          if (conflict) {
            setEligibilityConflict(conflict);
            setWizardStep(2);
            dialogContentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
            return false;
          }
          toast({ title: "❌ Error al crear contrato", description: (res as any).error?.message ?? "Error desconocido.", variant: "destructive" });
          return false;
        }
        newContractId = (res as any).data?.contract?.contractID ?? (res as any).data?.contractID;
      } catch (e: unknown) {
        toast({ title: "❌ Error al crear contrato", description: parseApiError(e).message, variant: "destructive" });
        return false;
      }

      if (!newContractId) {
        toast({ title: "❌ Error", description: "No se pudo obtener el ID del contrato creado.", variant: "destructive" });
        return false;
      }

      // Subida de documentos — transacción compensatoria si falla
      const selCount =
        (docManagerRef.current?.getSelectedCount() ?? 0) +
        (requiredDocsRef.current?.getSelectedCount() ?? 0);
      if (selCount > 0) {
        try {
          // uploadAll devuelve null al fallar (no lanza) y un resultado con `failed` > 0 si solo
          // subieron algunos: ambos casos deben activar la reversión, no solo una excepción.
          await assertUploadOk(docManagerRef.current?.getSelectedCount() ?? 0, () => docManagerRef.current?.uploadAll(newContractId));
          await assertUploadOk(requiredDocsRef.current?.getSelectedCount() ?? 0, () => requiredDocsRef.current?.uploadAll(newContractId));
        } catch (err: unknown) {
          try {
            await ContractsRHAPI.delete(newContractId);
            qc.invalidateQueries({ queryKey: ["contracts-rh"] });
          } catch {
            toast({
              title: "⚠️ Error grave",
              description: `Falló la subida de documentos Y la reversión. El contrato #${newContractId} quedó sin documentos. Elimínelo manualmente.`,
              variant: "destructive",
            });
            onOpenChange(false);
            return false;
          }
          toast({
            title: "❌ Contrato no creado",
            description: `No se pudo subir los documentos. El contrato fue revertido. ${uploadErrorText(err)}`,
            variant: "destructive",
          });
          return false;
        }
      }

      // Vincular con detalle de solicitud (best-effort)
      if (isRootContract && certRequestId && certRequestId > 0) {
        try {
          if (selectedRequestPersonId != null) {
            await ContractRequestAPI.generateContractFromPerson(
              certRequestId, selectedRequestPersonId, { contractId: newContractId }
            );
          } else {
            await ContractRequestAPI.generateContractFromAvailablePerson(certRequestId, {
              personId: form.personID,
              contractId: newContractId,
              jobId: form.jobID ?? null,
            });
          }
          qc.invalidateQueries({ queryKey: ["contract-request-pending-count", certRequestId] });
          qc.invalidateQueries({ queryKey: ["contract-request-pending-people", certRequestId] });
          qc.invalidateQueries({ queryKey: ["contract-request-slots", certRequestId] });
          qc.invalidateQueries({ queryKey: ["/api/v1/rh/cv/contract-request"] });
        } catch (err) {
          logger.error("ContractDialog", "Error al vincular persona con la solicitud:", err);
        }
      }

      qc.invalidateQueries({ queryKey: ["contracts-rh"] });
      toast({ title: "✅ Contrato creado", description: `Contrato #${newContractId} guardado correctamente.` });
      setIsFormDirty(false);
      onCreated?.(newContractId);
      onOpenChange(false);
      return true;

    } else if (selectedId) {
      const dto: ContractsUpdateDto = {
        ...form,
        contractID: selectedId,
        rowVersion: selected?.rowVersion,
        parallelJustification: effectiveEligibility?.requiresJustification ? parallelJustification.trim() : null,
      };
      try {
        await updateMut.mutateAsync(dto);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  /**
   * "Guardar" desde el popup de "¿Salir sin guardar?". Corre el mismo guardado con
   * validación de siempre; si falla, deja el diálogo abierto mostrando los errores en
   * vez de salir. Si tiene éxito: en creación `handleSave` ya cierra el diálogo; en
   * edición solo cambia a modo vista, así que aquí se completa la salida que el
   * usuario pidió originalmente al hacer clic afuera.
   */
  async function handleSaveFromExitGuard() {
    setIsSavingFromExitGuard(true);
    try {
      const saved = await handleSave();
      closeConfirm();
      if (saved && !isCreate) {
        closeGuarded();
      }
    } finally {
      setIsSavingFromExitGuard(false);
    }
  }

  const dateRangeMsg = dateRangeError(form.startDate, form.endDate, {
    fromLabel: "Fecha de Inicio",
    toLabel: "Fecha de Fin",
  });
  // Límite superior del inicio: el más restrictivo entre el tope histórico y la fecha de fin.
  const startMax = form.endDate && (!maxDate || form.endDate < maxDate) ? form.endDate : maxDate;

  function canProceedStep(step: number): boolean {
    if (step === 1) {
      // 2026-08-06: laborRegimeID ya se marcaba obligatorio con asterisco rojo
      // (línea ~2260, se filtra el Tipo de Contrato por régimen) pero el gate no lo
      // exigía — se podía avanzar sin régimen y quedar con un Tipo de Contrato sin
      // filtrar. Tiene selector manual (línea ~2202) si la auto-derivación no aplica,
      // así que exigirlo aquí no bloquea ningún flujo legítimo.
      const base = !!(form.personID && form.contractTypeID && form.departmentID && form.laborRegimeID);
      if (isAdendumType && !form.parentID) return false;
      if (!isCertApproved) return false;
      // Bloquear si ya no hay cupos disponibles en la solicitud
      if (isRootContract && pendingCount !== null && pendingCount <= 0) return false;
      return base;
    }
    if (step === 2) {
      // 2026-08-06: Autoridad Nominadora y Director DTH ya se mostraban con asterisco
      // rojo (obligatorios visualmente) pero el gate no los exigía — bug real, se podía
      // crear un contrato sin ninguno de los dos. Ambos tienen su propio EmployeeCombobox.
      return !!(
        form.contractCode &&
        form.startDate &&
        form.endDate &&
        !dateRangeMsg &&
        form.authorityNominatorId &&
        form.dthDirectorId &&
        eligibilitySatisfied
      );
    }
    return true;
  }

  const isAddendum = !!form.parentID;

  /** Reinicia el formulario como adenda del contrato indicado (mismo arranque que "Nueva adenda" del historial). */
  function handleCreateAddendumFrom(parentId: number, parentCode: string | null) {
    isSystemFormUpdateRef.current = false;
    setMode("create");
    setWizardStep(1);
    setValidationErrors([]);
    setEligibilityConflict(null);
    setParallelJustification("");
    setForm({
      ...buildEmptyForm(initial),
      personID: form.personID,
      parentID: parentId,
      contractCode: parentCode ? `${parentCode}-ADD` : "ADD",
    });
  }

  return (
    <>
      <Dialog open={open} onOpenChange={guardedOpenChange}>
        <DialogContent ref={dialogContentRef} className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogTitle className="sr-only">
            {isCreate
              ? isAddendum
                ? "Nuevo Addendum"
                : "Nuevo Contrato"
              : `Contrato #${selectedId ?? ""}`}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Formulario de gestión de contratos
          </DialogDescription>

          <div className="space-y-2 pb-4 border-b">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold tracking-tight">
                  {isCreate
                    ? isAddendum
                      ? "Nuevo Addendum"
                      : "Nuevo Contrato"
                    : `Contrato #${selectedId}`}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {isCreate
                    ? "Complete la información del contrato en los pasos siguientes"
                    : isView
                      ? "Consulte los detalles del contrato"
                      : "Edite la información del contrato"}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {!isCreate && (
                  <Badge
                    variant={isView ? "secondary" : "default"}
                    className="text-xs"
                  >
                    {isView ? (
                      <>
                        <Eye className="h-3 w-3 mr-1" />
                        Solo lectura
                      </>
                    ) : (
                      <>
                        <Edit3 className="h-3 w-3 mr-1" />
                        Editando
                      </>
                    )}
                  </Badge>
                )}
                {isAddendum && (
                  <Badge variant="outline" className="text-xs">
                    <Plus className="h-3 w-3 mr-1" />
                    Addendum
                  </Badge>
                )}
              </div>
            </div>

            {isCreate && (
              <div className="flex items-center gap-2 pt-4">
                {[1, 2, 3].map((step) => (
                  <div key={step} className="flex items-center flex-1">
                    <div className="flex items-center gap-2 flex-1">
                      <div
                        className={`h-8 w-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${wizardStep > step
                          ? "bg-success text-success-foreground"
                          : wizardStep === step
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                          }`}
                      >
                        {wizardStep > step ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          step
                        )}
                      </div>
                      <div className="hidden min-w-0 flex-1 sm:block">
                        <div className="text-xs font-medium">
                          {step === 1
                            ? "Datos básicos"
                            : step === 2
                              ? "Fechas y código"
                              : "Documentos"}
                        </div>
                      </div>
                    </div>
                    {step < 3 && <div className="w-12 h-0.5 bg-muted" />}
                  </div>
                ))}
              </div>
            )}
          </div>

          {validationErrors.length > 0 && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <ul className="list-disc list-inside space-y-1">
                  {validationErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {!isCreate ? (
            <Tabs
              value={activeTab}
              onValueChange={setActiveTab}
              className="w-full"
            >
              <TabsList className="max-sm:flex max-sm:justify-start grid w-full grid-cols-4">
                <TabsTrigger value="overview">
                  <Eye className="h-4 w-4 mr-2" />
                  Resumen
                </TabsTrigger>
                <TabsTrigger value="info">
                  <FileText className="h-4 w-4 mr-2" />
                  Información
                </TabsTrigger>
                <TabsTrigger value="documents">
                  <FolderOpen className="h-4 w-4 mr-2" />
                  Documentos
                </TabsTrigger>
                <TabsTrigger value="history">
                  <History className="h-4 w-4 mr-2" />
                  Historial
                </TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-4 mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Resumen del Contrato</CardTitle>
                    <CardDescription>
                      Vista rápida de la información principal
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-primary/15 rounded-lg">
                          <FileText className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm text-muted-foreground">
                            Tipo de Contrato
                          </p>
                          <p className="font-medium">
                            {selectedType ? getEntityLabel(selectedType) : "—"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-accent rounded-lg">
                          <Building2 className="h-5 w-5 text-secondary-foreground" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm text-muted-foreground">
                            Departamento
                          </p>
                          <p className="font-medium">
                            {selectedDept ? getEntityLabel(selectedDept) : "—"}
                          </p>
                        </div>
                      </div>

                      {selectedJob && (
                        <div className="flex items-start gap-3">
                          <div className="p-2 bg-success/15 rounded-lg">
                            <Briefcase className="h-5 w-5 text-success" />
                          </div>
                          <div className="flex-1">
                            <p className="text-sm text-muted-foreground">
                              Cargo
                            </p>
                            <p className="font-medium">
                              {selectedJob.jobDescription ?? `Cargo #${selectedJob.jobID}`}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-secondary/15 rounded-lg">
                          <Clock className="h-5 w-5 text-secondary-foreground" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm text-muted-foreground">
                            Código
                          </p>
                          <p className="font-medium font-mono">
                            {form.contractCode || "—"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-success/15 rounded-lg">
                          <Clock className="h-5 w-5 text-success" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm text-muted-foreground">
                            Fecha de Inicio
                          </p>
                          <p className="font-medium">{form.startDate || "—"}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-destructive/15 rounded-lg">
                          <Clock className="h-5 w-5 text-destructive" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm text-muted-foreground">
                            Fecha de Fin
                          </p>
                          <p className="font-medium">{form.endDate || "—"}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <div className="p-2 bg-primary/15 rounded-lg">
                          <Workflow className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex-1">
                          <p className="text-sm text-muted-foreground">
                            Estado Actual
                          </p>
                          <Badge className="mt-1">{statusPreview}</Badge>
                        </div>
                      </div>
                    </div>

                    {/* Régimen / Modalidad / Horas — siempre visibles en overview */}
                    <div className="md:col-span-2 border-t pt-4">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                        Régimen y modalidad laboral
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <p className="text-xs text-muted-foreground">Régimen</p>
                          <p className="text-sm font-medium mt-0.5">
                            {laborRegimeName ?? <span className="text-muted-foreground">—</span>}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Modalidad</p>
                          <p className="text-sm font-medium mt-0.5">
                            {workModalityName ?? <span className="text-muted-foreground">—</span>}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Horas contratadas</p>
                          <p className="text-sm font-medium mt-0.5">
                            {form.contractedHours != null && form.contractedHours > 0
                              ? `${form.contractedHours}h`
                              : <span className="text-muted-foreground">—</span>}
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {form.contractDescription && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">
                        Descripción
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                        {form.contractDescription}
                      </p>
                    </CardContent>
                  </Card>
                )}

                {entityId && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider flex items-center justify-between">
                        <span>Flujo Documental</span>
                        <Badge variant="outline">{docStatusCode}</Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ContractActions
                        contractId={entityId}
                        status={docStatusCode}
                        isBusy={docDetail.isBusy}
                        onGenerateDocument={docDetail.generateDocument}
                        onMarkPending={docDetail.markPending}
                        onFinalize={docDetail.finalize}
                        onCancel={docDetail.cancelContract}
                        onUploadSuccess={docDetail.invalidate}
                        signedDocumentStoredFileId={docDetail.docStatus?.storedFileId}
                      />
                    </CardContent>
                  </Card>
                )}

                {entityId && (
                  <DocumentPreviewPanel
                    pdfBase64={docDetail.generatedPdfBase64 ?? undefined}
                    fileName={(docDetail.generatedFileName ?? docDetail.docStatus?.fileName) ?? undefined}
                    generatedDocumentId={docDetail.docStatus?.generatedDocumentId}
                    onRegenerate={() => docDetail.generateDocument({ forceRegenerate: true })}
                    isRegenerating={docDetail.isGeneratingDocument}
                  />
                )}

                {/* Archivos adjuntos — visibles siempre que exista el contrato */}
                {entityId && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm text-muted-foreground uppercase tracking-wider flex items-center justify-between">
                        <span className="flex items-center gap-2">
                          <FolderOpen className="h-4 w-4" />
                          Archivos adjuntos
                        </span>
                        {attachments.length > 0 && (
                          <Badge variant="secondary">{attachments.length}</Badge>
                        )}
                      </CardTitle>
                    </CardHeader>
                    {/* Solo resumen: la lista, la vista previa y la carga están en la pestaña Documentos
                        (antes se repetía aquí con otro diseño y otro visor). */}
                    <CardContent className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <p className="text-sm text-muted-foreground flex items-center gap-2">
                        {qAttachments.isLoading ? (
                          <><Loader2 className="h-4 w-4 animate-spin" /> Cargando archivos…</>
                        ) : attachments.length === 0 ? (
                          "Sin archivos adjuntos."
                        ) : (
                          `${attachments.length} ${attachments.length === 1 ? "archivo adjunto" : "archivos adjuntos"}.`
                        )}
                      </p>
                      <Button variant="outline" size="sm" onClick={() => setActiveTab("documents")}>
                        <FolderOpen className="mr-2 h-4 w-4" />
                        {isView ? "Ver archivos" : "Gestionar archivos"}
                      </Button>
                    </CardContent>
                  </Card>
                )}

              </TabsContent>

              <TabsContent value="info" className="space-y-4 mt-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Información del Contrato</CardTitle>
                    <CardDescription>
                      {isView
                        ? "Datos completos del contrato"
                        : "Edite los campos necesarios"}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-6">
                    <div>
                      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        Identificación
                      </h3>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="contractCode">
                            Código de Contrato <span className="text-destructive">*</span>
                          </Label>
                          <Input
                            id="contractCode"
                            value={form.contractCode}
                            readOnly
                            disabled
                            className="bg-muted"
                            placeholder="Generado automáticamente"
                          />
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="status">Estado</Label>
                          {!isCreate ? (
                            <div className="flex items-center gap-2 h-10 px-3 rounded-md border border-input bg-muted text-sm">
                              {wf.qStatuses.isLoading
                                ? <span className="text-muted-foreground">Cargando...</span>
                                : <Badge variant="secondary">{statusPreview}</Badge>
                              }
                            </div>
                          ) : (
                            <Select
                              value={form.status > 0 ? String(form.status) : undefined}
                              onValueChange={(v) =>
                                setForm((f) => ({
                                  ...f,
                                  status: Number(v),
                                }))
                              }
                              disabled={wf.qStatuses.isLoading}
                            >
                              <SelectTrigger id="status">
                                <SelectValue
                                  placeholder={
                                    wf.qStatuses.isLoading
                                      ? "Cargando..."
                                      : "Seleccione estado"
                                  }
                                />
                              </SelectTrigger>
                              <SelectContent>
                                {wf.statuses.map((s: any, i: number) => (
                                  <SelectItem
                                    key={`status-edit-${refTypeIdOf(s) || i}`}
                                    value={String(refTypeIdOf(s))}
                                  >
                                    {s.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="certification">
                            Certificación Financiera
                          </Label>
                          {!isCreate ? (
                            <div className="flex items-center h-10 px-3 rounded-md border border-input bg-muted text-sm">
                              {form.certificationID ? (
                                <span className="font-medium">
                                  {certItems.find(c => c.value === String(form.certificationID))?.label
                                    ?? `Certificación #${form.certificationID}`}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">Sin certificación financiera</span>
                              )}
                            </div>
                          ) : (
                            <Select
                              value={
                                form.certificationID
                                  ? String(form.certificationID)
                                  : ""
                              }
                              onValueChange={(v) =>
                                setForm((f) => ({
                                  ...f,
                                  certificationID: Number(v),
                                }))
                              }
                              disabled={qCerts.isLoading}
                            >
                              <SelectTrigger id="certification">
                                <SelectValue
                                  placeholder={
                                    qCerts.isLoading
                                      ? "Cargando..."
                                      : "Seleccione"
                                  }
                                />
                              </SelectTrigger>
                              <SelectContent>
                                {certs.map((c: any) => {
                                  const id = extractNumericId(
                                    getEntityId(c) ?? c
                                  );
                                  if (!id) return null;

                                  return (
                                    <SelectItem key={id} value={String(id)}>
                                      {getEntityLabel(c)}
                                    </SelectItem>
                                  );
                                })}
                              </SelectContent>
                            </Select>
                          )}

                          {/* Cupo disponible para contratos raíz */}
                          {isRootContract && form.certificationID && certRequestId && (
                            <div className={`text-xs rounded p-2 ${pendingCount === null
                              ? "text-muted-foreground"
                              : pendingCount > 0
                                ? "bg-success/10 text-success "
                                : "bg-destructive/10 text-destructive"
                              }`}>
                              {pendingCount === null
                                ? "Consultando cupo..."
                                : pendingCount > 0
                                  ? `Cupo disponible: ${pendingCount} persona(s) pendiente(s)`
                                  : "Sin cupo — no se pueden crear más contratos para esta solicitud"}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        Detalles del Contrato
                      </h3>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="contractType">
                            Tipo de Contrato <span className="text-destructive">*</span>
                          </Label>
                          <SearchableSelect
                            value={
                              form.contractTypeID
                                ? String(form.contractTypeID)
                                : null
                            }
                            items={toSearchItems(types)}
                            placeholder="Seleccione tipo"
                            searchPlaceholder="Buscar tipo..."
                            disabled={isView || qTypes.isLoading}
                            onChange={(v) => {
                              const typeId = Number(v) || 0;
                              const t = types.find(
                                (t: any) => extractNumericId(getEntityId(t) ?? t) === typeId
                              ) as any;
                              const typeName = (t ? getEntityLabel(t) : "").toLowerCase();
                              const newIsAdendum =
                                typeName.includes("adendum") || typeName.includes("addendum");
                              setForm((f) => ({
                                ...f,
                                contractTypeID: typeId,
                                parentID: newIsAdendum ? f.parentID : null,
                              }));
                            }}
                          />
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="department">Departamento <span className="text-destructive">*</span></Label>
                          <DepartmentSelect
                            value={form.departmentID || null}
                            onChange={(id) =>
                              setForm((f) => ({ ...f, departmentID: id ?? 0 }))
                            }
                            disabled={isView}
                            placeholder="Seleccione departamento"
                          />
                        </div>

                        {(isAdendumType || !!form.parentID) && (
                          <div className="space-y-2 md:col-span-2">
                            <Label htmlFor="parentContract">Contrato Padre <span className="text-destructive">*</span></Label>
                            {isView ? (
                              <p className="text-sm py-2 font-medium">
                                {form.parentID ? `Contrato #${form.parentID}` : "—"}
                              </p>
                            ) : (
                              <>
                                <SearchableSelect
                                  value={form.parentID ? String(form.parentID) : null}
                                  items={parentContractItems}
                                  placeholder={
                                    qParentContracts.isLoading
                                      ? "Cargando..."
                                      : "Seleccione contrato padre"
                                  }
                                  searchPlaceholder="Buscar por código..."
                                  disabled={qParentContracts.isLoading}
                                  isLoading={qParentContracts.isLoading}
                                  onChange={(v) =>
                                    setForm((f) => ({
                                      ...f,
                                      parentID: Number(v) || null,
                                    }))
                                  }
                                />
                                {isAdendumType && !form.parentID && (
                                  <p className="text-xs text-destructive">
                                    Seleccione el contrato que este adendum modifica.
                                  </p>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {/* Régimen / Modalidad / Horas */}
                        <div className="md:col-span-2 rounded-lg border border-border bg-muted/30 p-3 space-y-3">
                          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                            Régimen y modalidad laboral
                          </p>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">

                            {/* Régimen: editable si vacío y no es view */}
                            <div className="space-y-1">
                              <Label className="text-xs text-muted-foreground">
                                Régimen laboral {!isView && !form.laborRegimeID && <span className="text-destructive">*</span>}
                              </Label>
                              {(isView || form.laborRegimeID) ? (
                                <div className="flex items-center gap-1 h-9 px-3 rounded-md border border-input bg-background text-sm">
                                  {laborRegimeName
                                    ? <><span className="font-medium flex-1">{laborRegimeName}</span><span className="text-xs text-muted-foreground shrink-0">(auto)</span></>
                                    : <span className="italic text-muted-foreground">No especificado</span>}
                                </div>
                              ) : (
                                <Select
                                  value={form.laborRegimeID ? String(form.laborRegimeID) : ""}
                                  onValueChange={(v) => setForm((f) => ({ ...f, laborRegimeID: Number(v) || null, jobID: null }))}
                                >
                                  <SelectTrigger>
                                    <SelectValue placeholder="Seleccione régimen..." />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="57">LOSEP</SelectItem>
                                    <SelectItem value="58">LOES</SelectItem>
                                    <SelectItem value="59">Código Trabajo</SelectItem>
                                  </SelectContent>
                                </Select>
                              )}
                            </div>

                            {/* Modalidad: siempre solo lectura */}
                            <div className="space-y-1">
                              <Label className="text-xs text-muted-foreground">Modalidad</Label>
                              <div className="flex items-center gap-1 h-9 px-3 rounded-md border border-input bg-background text-sm">
                                {workModalityName
                                  ? <><span className="font-medium flex-1">{workModalityName}</span><span className="text-xs text-muted-foreground shrink-0">(auto)</span></>
                                  : <span className="italic text-muted-foreground">No especificada</span>}
                              </div>
                            </div>

                            {/* Horas: siempre solo lectura */}
                            <div className="space-y-1">
                              <Label className="text-xs text-muted-foreground">Horas contratadas</Label>
                              <div
                                id={CONTRACT_HOURS_FIELD_ID}
                                tabIndex={-1}
                                className={`flex items-center gap-1 h-9 px-3 rounded-md border border-input bg-background text-sm ${effectiveEligibility?.rule === "REQUIRE_HOURS" ? "ring-2 ring-warning" : ""}`}
                              >
                                {form.contractedHours != null && form.contractedHours > 0
                                  ? <><span className="font-medium flex-1">{form.contractedHours}h</span><span className="text-xs text-muted-foreground shrink-0">(auto)</span></>
                                  : <span className="italic text-muted-foreground">No especificadas</span>}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Cargo: condicional según régimen */}
                        <div className="space-y-2 md:col-span-2">
                          <Label htmlFor="job">
                            {isLoesContract ? "Cargo docente (LOES)" : "Cargo (Opcional)"}
                          </Label>
                          {isLoesContract ? (
                            <Select
                              value={form.jobID != null ? String(form.jobID) : ""}
                              onValueChange={(v) => setForm((f) => ({ ...f, jobID: v ? Number(v) : null }))}
                              disabled={isView}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Seleccione cargo docente..." />
                              </SelectTrigger>
                              <SelectContent>
                                {academicLadders
                                  .filter((al) => al.isActive)
                                  .sort((a: any, b: any) => a.sequence - b.sequence)
                                  .map((al: any) => (
                                    <SelectItem key={al.ladderId} value={String(al.ladderId)}>
                                      {al.name}
                                      {al.baseRmu ? ` — $${Number(al.baseRmu).toLocaleString("es-EC", { minimumFractionDigits: 2 })}` : ""}
                                    </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <JobSelect
                              value={form.jobID ?? null}
                              onChange={(id) => setForm((f) => ({ ...f, jobID: id }))}
                              disabled={isView}
                              placeholder="Seleccione cargo"
                            />
                          )}
                        </div>

                        <div className="space-y-2 md:col-span-2 flex items-center justify-between rounded-md border p-3">
                          <div>
                            <Label>¿Es por delegación?</Label>
                            <p className="text-xs text-muted-foreground">
                              Activar si el contrato lo firma un delegado (ej. Decano) en vez de la Rectora.
                            </p>
                          </div>
                          <Switch
                            checked={!!form.isDelegation}
                            disabled={isView}
                            onCheckedChange={(checked) => setForm((f) => ({ ...f, isDelegation: checked }))}
                          />
                        </div>

                        <div className="space-y-2">
                          <Label>Autoridad Nominadora</Label>
                          <EmployeeCombobox
                            value={form.authorityNominatorId ?? null}
                            onSelect={(id) => setForm((f) => ({ ...f, authorityNominatorId: id }))}
                            placeholder="Buscar autoridad por nombre o cédula..."
                            disabled={isView}
                            showAuthorityBadge
                          />
                        </div>

                        <div className="space-y-2">
                          <Label>Director DTH</Label>
                          <EmployeeCombobox
                            value={form.dthDirectorId ?? null}
                            onSelect={(id) => setForm((f) => ({ ...f, dthDirectorId: id }))}
                            placeholder="Buscar director por nombre o cédula..."
                            disabled={isView}
                            showAuthorityBadge
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                        <Clock className="h-4 w-4" />
                        Vigencia
                      </h3>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="startDate">Fecha de Inicio <span className="text-destructive">*</span></Label>
                          <Input
                            id="startDate"
                            type="date"
                            value={form.startDate}
                            max={form.endDate || undefined}
                            disabled={isView}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                startDate: e.target.value,
                              }))
                            }
                          />
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="endDate">Fecha de Fin <span className="text-destructive">*</span></Label>
                          <Input
                            id="endDate"
                            type="date"
                            value={form.endDate}
                            min={form.startDate || undefined}
                            disabled={isView}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                endDate: e.target.value,
                              }))
                            }
                          />
                          {dateRangeMsg && <p className="text-xs text-destructive">{dateRangeMsg}</p>}
                        </div>
                      </div>
                    </div>

                    {!isView && (
                      <ContractEligibilityPanel
                        eligibility={effectiveEligibility}
                        isChecking={isCheckingEligibility}
                        justification={parallelJustification}
                        onJustificationChange={setParallelJustification}
                        onCreateAddendum={handleCreateAddendumFrom}
                        onBeforeNavigate={closeGuarded}
                      />
                    )}

                    <div>
                      <h3 className="text-sm font-semibold mb-3">
                        Descripción
                      </h3>
                      <div className="space-y-2">
                        <Textarea
                          id="description"
                          value={form.contractDescription ?? ""}
                          disabled={isView}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              contractDescription: e.target.value,
                            }))
                          }
                          placeholder="Detalles adicionales del contrato..."
                          rows={4}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="documents" className="space-y-4 mt-4">
                <ReusableDocumentManager
                  ref={docManagerRef}
                  label="Documentos del Contrato"
                  directoryCode={CONTRACT_DIRECTORY_CODE}
                  entityType={CONTRACT_ENTITY_TYPE}
                  entityId={entityId}
                  entityReady={!!entityId}
                  allowSelectWhenNotReady={true}
                  showInternalUploadButton={true}
                  relativePath=""
                  accept={contractDirParams.accept || ".pdf"}
                  maxSizeMB={contractDirParams.maxSizeMB}
                  maxFiles={10}
                  disabled={isView || !isEditableContractStatus}
                  roles={{
                    canUpload: !isView && isEditableContractStatus,
                    canPreview: true,
                    canDownload: true,
                    canDelete: !isView && isEditableContractStatus,
                  }}
                  documentType={{ enabled: true, required: true }}
                  referenceFields={{
                    enabled: true,
                    numberLabel: "Número de resolución/oficio",
                    dateLabel: "Fecha de resolución/oficio",
                  }}
                  allowReplace={!isView && isEditableContractStatus}
                />
              </TabsContent>

              <TabsContent value="history" className="space-y-4 mt-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <ContractHistory
                    contractId={entityId ?? 0}
                    enabled={!!entityId}
                  />
                  <AddendumList
                    contractId={entityId ?? 0}
                    enabled={!!entityId}
                    onCreateAddendum={() => {
                      setMode("create");
                      setForm((f) => ({
                        ...buildEmptyForm(initial),
                        parentID: entityId,
                        contractCode: f.contractCode?.trim()
                          ? `${f.contractCode}-ADD`
                          : "ADD",
                      }));
                    }}
                    onOpenAddendum={(a) => {
                      const addendumId = a.contractID ?? a.ContractID;
                      if (addendumId) {
                        window.location.hash = `#contract-${addendumId}`;
                      }
                    }}
                  />
                </div>
              </TabsContent>
            </Tabs>
          ) : (
            <div className="space-y-6">
              {wizardStep === 1 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Paso 1: Datos Básicos</CardTitle>
                    <CardDescription>
                      Seleccione el tipo de contrato, certificación financiera y datos del contratado
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {/* ── 1. CERTIFICACIÓN FINANCIERA (primero) ── */}
                    <div className="border rounded-lg p-4 space-y-3">
                      <h4 className="text-sm font-semibold flex items-center gap-2">
                        <Award className="h-4 w-4 text-muted-foreground" />
                        Certificación Financiera
                        <span className="font-normal text-muted-foreground">
                          {isAdendumType ? "(del contrato padre)" : "(solo aprobadas)"}
                        </span>
                      </h4>

                      {/* Adendum con padre seleccionado: muestra info de la cert auto-cargada */}
                      {isAdendumType && form.parentID ? (
                        form.certificationID ? (
                          <p className="text-sm text-success flex items-center gap-1.5">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            Certificación <span className="font-medium">#{form.certificationID}</span> cargada desde el contrato padre.
                          </p>
                        ) : (
                          <p className="text-xs text-warning">
                            El contrato padre no tiene certificación financiera vinculada.
                          </p>
                        )
                      ) : (
                        <SearchableSelect
                          value={form.certificationID ? String(form.certificationID) : null}
                          items={certItems}
                          placeholder={
                            qCerts.isLoading ? "Cargando..." : "Seleccione certificación aprobada"
                          }
                          searchPlaceholder="Buscar por código o número..."
                          disabled={qCerts.isLoading}
                          onChange={(v) => {
                            setForm((f) => ({
                              ...f,
                              certificationID: Number(v) || null,
                            }));
                            setShowCertDocs(false);
                          }}
                        />
                      )}

                      {form.certificationID && (
                        <>
                          {!isCertApproved && (
                            <Alert variant="destructive" className="py-2">
                              <AlertCircle className="h-4 w-4" />
                              <AlertDescription className="text-xs">
                                La certificación no está aprobada. Solo se pueden crear contratos con certificaciones en estado <strong>APROBADA</strong>.
                              </AlertDescription>
                            </Alert>
                          )}

                          {certRequestId ? (
                            <p className="text-xs text-success flex items-center gap-1">
                              <FileText className="h-3 w-3" />
                              Solicitud <span className="font-medium">#{certRequestId}</span> vinculada automáticamente.
                            </p>
                          ) : (
                            <Alert className="py-2">
                              <AlertCircle className="h-4 w-4" />
                              <AlertDescription className="text-xs">
                                Esta certificación no tiene solicitud de contrato vinculada.
                              </AlertDescription>
                            </Alert>
                          )}

                          {isRootContract && certRequestId && (
                            <div className={`text-xs rounded p-2 ${pendingCount === null
                              ? "text-muted-foreground"
                              : pendingCount > 0
                                ? "bg-success/10 text-success "
                                : "bg-destructive/10 text-destructive"
                              }`}>
                              {pendingCount === null
                                ? "Consultando cupo..."
                                : pendingCount > 0
                                  ? `Cupo disponible: ${pendingCount} persona(s) pendiente(s)`
                                  : "Sin cupo — no se pueden crear más contratos para esta solicitud"}
                            </div>
                          )}

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="w-full"
                            onClick={() => setShowCertDocs((v) => !v)}
                          >
                            <FolderOpen className="h-4 w-4 mr-2" />
                            {showCertDocs
                              ? "Ocultar archivos de certificación"
                              : "Ver archivos de certificación"}
                            {showCertDocs
                              ? <ChevronUp className="h-4 w-4 ml-auto" />
                              : <ChevronDown className="h-4 w-4 ml-auto" />}
                          </Button>

                          {showCertDocs && (
                            <ReusableDocumentManager
                              ref={certDocManagerRef}
                              label=""
                              bare
                              directoryCode={FINANCE_CERTIFICATION_DIRECTORY_CODE}
                              entityType={FINANCE_CERTIFICATION_ENTITY_TYPE}
                              entityId={form.certificationID}
                              entityReady={true}
                              allowSelectWhenNotReady={false}
                              showInternalUploadButton={false}
                              relativePath=""
                              accept="*/*"
                              maxSizeMB={20}
                              maxFiles={50}
                              disabled={true}
                              roles={{
                                canUpload: false,
                                canPreview: true,
                                canDownload: true,
                                canDelete: false,
                              }}
                              documentType={{ enabled: false }}
                            />
                          )}
                        </>
                      )}
                    </div>

                    {/* ── Archivos de Solicitud de Contrato (auto-vinculada desde la cert) ── */}
                    {selectedRequestId && (
                      <div className="border rounded-lg p-4 space-y-3">
                        <h4 className="text-sm font-semibold flex items-center gap-2">
                          <FileText className="h-4 w-4 text-muted-foreground" />
                          Solicitud de Contrato
                          <span className="font-medium text-muted-foreground">
                            #{selectedRequestId}
                          </span>
                        </h4>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full"
                          onClick={() => setShowRequestDocs((v) => !v)}
                        >
                          <FolderOpen className="h-4 w-4 mr-2" />
                          {showRequestDocs
                            ? "Ocultar archivos de solicitud"
                            : "Ver archivos de solicitud"}
                          {showRequestDocs
                            ? <ChevronUp className="h-4 w-4 ml-auto" />
                            : <ChevronDown className="h-4 w-4 ml-auto" />}
                        </Button>

                        {showRequestDocs && (
                          <ReusableDocumentManager
                            ref={requestDocManagerRef}
                            label=""
                            bare
                            directoryCode={CONTRACT_REQUEST_DIRECTORY_CODE}
                            entityType={CONTRACT_REQUEST_ENTITY_TYPE}
                            entityId={selectedRequestId}
                            entityReady={true}
                            allowSelectWhenNotReady={false}
                            showInternalUploadButton={false}
                            relativePath=""
                            accept="*/*"
                            maxSizeMB={20}
                            maxFiles={50}
                            disabled={true}
                            roles={{
                              canUpload: false,
                              canPreview: true,
                              canDownload: true,
                              canDelete: false,
                            }}
                            documentType={{ enabled: false }}
                          />
                        )}
                      </div>
                    )}

                    {/* ── Personas sugeridas del detalle de solicitud ── */}
                    {isRootContract && certRequestId && certRequestId > 0 && (
                      <RequestPeoplePicker
                        requestId={certRequestId}
                        selectedRequestPersonId={selectedRequestPersonId}
                        onSelect={(person) => {
                          handleSelectRequestPerson(person);
                        }}
                      />
                    )}

                    {/* ── 2. RÉGIMEN Y MODALIDAD (después de certificación) ── */}
                    <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
                      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                        Régimen y modalidad laboral
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">

                        {/* Régimen: editable si vacío, solo lectura si viene de solicitud */}
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">
                            Régimen laboral {!form.laborRegimeID && <span className="text-destructive">*</span>}
                          </Label>
                          {form.laborRegimeID ? (
                            <div className="flex items-center gap-1 h-9 px-3 rounded-md border border-input bg-background text-sm">
                              <span className="font-medium flex-1">{laborRegimeName}</span>
                              <button
                                type="button"
                                className="text-xs text-muted-foreground underline shrink-0 hover:text-foreground"
                                onClick={() => setForm((f) => ({ ...f, laborRegimeID: null, contractTypeID: 0, jobID: null }))}
                              >
                                cambiar
                              </button>
                            </div>
                          ) : (
                            <Select
                              value=""
                              onValueChange={(v) => setForm((f) => ({ ...f, laborRegimeID: Number(v) || null, contractTypeID: 0, jobID: null }))}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Seleccione régimen..." />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="2008">LOSEP</SelectItem>
                                <SelectItem value="2010">LOES / Académico</SelectItem>
                                <SelectItem value="2009">Código del Trabajo</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        </div>

                        {/* Modalidad: editable si vacía, solo lectura si viene de solicitud */}
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Modalidad</Label>
                          {form.workModalityID ? (
                            <div className="flex items-center gap-1 h-9 px-3 rounded-md border border-input bg-background text-sm">
                              <span className="font-medium flex-1">{workModalityName}</span>
                              <button
                                type="button"
                                className="text-xs text-muted-foreground underline shrink-0 hover:text-foreground"
                                onClick={() => setForm((f) => ({ ...f, workModalityID: null }))}
                              >
                                cambiar
                              </button>
                            </div>
                          ) : (
                            <Select
                              value=""
                              onValueChange={(v) => setForm((f) => ({ ...f, workModalityID: Number(v) || null }))}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Seleccione modalidad..." />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="143">Medio Día</SelectItem>
                                <SelectItem value="144">Día Completo</SelectItem>
                                <SelectItem value="145">Por Horas</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                        </div>

                        {/* Horas: siempre solo lectura */}
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Horas contratadas</Label>
                          <div
                            id={CONTRACT_HOURS_FIELD_ID}
                            tabIndex={-1}
                            className={`flex items-center gap-1 h-9 px-3 rounded-md border border-input bg-background text-sm ${effectiveEligibility?.rule === "REQUIRE_HOURS" ? "ring-2 ring-warning" : ""}`}
                          >
                            {form.contractedHours != null && form.contractedHours > 0
                              ? <><span className="font-medium flex-1">{form.contractedHours}h</span><span className="text-xs text-muted-foreground shrink-0">(auto)</span></>
                              : <span className="italic text-muted-foreground">No especificadas</span>}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ── 3. TIPO DE CONTRATO (filtrado por régimen, aparece después de elegir régimen) ── */}
                    {form.laborRegimeID && (
                      <div className="space-y-2">
                        <Label htmlFor="wizard-type">Tipo de Contrato <span className="text-destructive">*</span></Label>
                        <SearchableSelect
                          value={form.contractTypeID ? String(form.contractTypeID) : null}
                          items={toSearchItems(
                            types.filter((t: any) => {
                              const pct = t.personalContractTypeId ?? t.PersonalContractTypeId ?? t.personalContractTypeID;
                              // PersonalContractTypeId ya migrado a CONTRACT_TYPE: 57=LOSEP, 58=LOES, 59=CT
                              if (form.laborRegimeID === 57) return pct === 57;
                              if (form.laborRegimeID === 58) return pct === 58;
                              if (form.laborRegimeID === 59) return pct === 59;
                              return true;
                            })
                          )}
                          placeholder={qTypes.isLoading ? "Cargando..." : "Seleccione tipo de contrato"}
                          searchPlaceholder="Buscar tipo..."
                          disabled={qTypes.isLoading}
                          onChange={(v) => {
                            const typeId = Number(v) || 0;
                            const t = types.find(
                              (t: any) => extractNumericId(getEntityId(t) ?? t) === typeId
                            ) as any;
                            const numberingPrefix = (t?.numberingPrefix ?? '') as string;
                            const year = (t?.numberingYear as number | undefined) ?? new Date().getFullYear();
                            const nextSeq = ((t?.numberingLastSequence as number | undefined) ?? 0) + 1;
                            const previewCode = numberingPrefix
                              ? `${numberingPrefix}-${year}-${String(nextSeq).padStart(3, '0')}`
                              : `${year}-${String(nextSeq).padStart(3, '0')}`;
                            const typeName = (t ? getEntityLabel(t) : "").toLowerCase();
                            const newIsAdendum = typeName.includes("adendum") || typeName.includes("addendum");
                            setForm((f) => ({
                              ...f,
                              contractTypeID: typeId,
                              // Registro histórico: el código real ya lo escribe el usuario
                              // (documento que ya existía) — no sobrescribir con el preview
                              // del correlativo automático.
                              contractCode: !maxDate && typeId > 0 ? previewCode : f.contractCode,
                              parentID: newIsAdendum ? f.parentID : null,
                              // NO limpiar certificationID al cambiar tipo de contrato
                            }));
                            setShowCertDocs(false);
                          }}
                        />
                        {/* Contrato Padre solo para adendum */}
                        {isAdendumType && (
                          <div className="space-y-2 mt-2">
                            <Label htmlFor="wizard-parent">
                              Contrato Padre <span className="text-destructive">*</span>
                              <span className="text-xs font-normal text-muted-foreground ml-2">requerido para adendum</span>
                            </Label>
                            <SearchableSelect
                              value={form.parentID ? String(form.parentID) : null}
                              items={parentContractItems}
                              placeholder={qParentContracts.isLoading ? "Cargando contratos..." : "Seleccione contrato padre"}
                              searchPlaceholder="Buscar por código..."
                              disabled={qParentContracts.isLoading}
                              isLoading={qParentContracts.isLoading}
                              onChange={(v) => {
                                const parentId = Number(v) || null;
                                const raw = qParentContracts.data?.status === "success"
                                  ? ((qParentContracts.data.data as any)?.items ?? []) : [];
                                const parent = (raw as any[]).find((c: any) => (c.contractID ?? c.ContractID) === parentId);
                                const parentCertId = parent?.certificationID ?? parent?.CertificationID ?? null;
                                setForm((f) => ({
                                  ...f,
                                  parentID: parentId,
                                  certificationID: parentCertId !== null ? parentCertId : f.certificationID,
                                }));
                                setShowCertDocs(false);
                              }}
                            />
                            {!form.parentID && (
                              <p className="text-xs text-destructive">Seleccione el contrato que este adendum modifica.</p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* ── Persona ── */}
                    <div className="space-y-2">
                      <Label htmlFor="wizard-person">
                        Persona <span className="text-destructive">*</span>
                        {isPersonFromDetail && (
                          <span className="ml-2 text-xs text-success font-normal">
                            (pre-completada desde el detalle)
                          </span>
                        )}
                      </Label>
                      <PersonSearchCombobox
                        value={form.personID || null}
                        staticLabel={isPersonFromDetail ? (selectedPersonLabel ?? undefined) : undefined}
                        onSelect={(personId) => {
                          setForm((f) => ({ ...f, personID: personId }));
                          setSelectedRequestPersonId(null);
                          setIsPersonFromDetail(false);
                          setSelectedPersonLabel(null);
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="wizard-dept">Departamento <span className="text-destructive">*</span></Label>
                        <DepartmentSelect
                          value={form.departmentID || null}
                          onChange={(id) =>
                            setForm((f) => ({ ...f, departmentID: id ?? 0 }))
                          }
                          placeholder="Seleccione departamento"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="wizard-job">
                          {isLoesContract ? "Cargo docente (LOES)" : "Cargo (Opcional)"}
                        </Label>
                        {isLoesContract ? (
                          <Select
                            value={form.jobID != null ? String(form.jobID) : ""}
                            onValueChange={(v) => setForm((f) => ({ ...f, jobID: v ? Number(v) : null }))}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Seleccione cargo docente..." />
                            </SelectTrigger>
                            <SelectContent>
                              {academicLadders
                                .filter((al) => al.isActive)
                                .sort((a: any, b: any) => a.sequence - b.sequence)
                                .map((al: any) => (
                                  <SelectItem key={al.ladderId} value={String(al.ladderId)}>
                                    {al.name}
                                    {al.baseRmu ? ` — $${Number(al.baseRmu).toLocaleString("es-EC", { minimumFractionDigits: 2 })}` : ""}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <JobSelect
                            value={form.jobID ?? null}
                            onChange={(id) => setForm((f) => ({ ...f, jobID: id }))}
                            placeholder="Seleccione cargo"
                          />
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-md border p-3">
                      <div>
                        <Label>¿Es por delegación?</Label>
                        <p className="text-xs text-muted-foreground">
                          Activar si el contrato lo firma un delegado (ej. Decano) en vez de la Rectora.
                        </p>
                      </div>
                      <Switch
                        checked={!!form.isDelegation}
                        onCheckedChange={(checked) => setForm((f) => ({ ...f, isDelegation: checked }))}
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Autoridad Nominadora <span className="text-destructive">*</span></Label>
                        <EmployeeCombobox
                          value={form.authorityNominatorId ?? null}
                          onSelect={(id) => setForm((f) => ({ ...f, authorityNominatorId: id }))}
                          placeholder="Buscar autoridad por nombre o cédula..."
                          showAuthorityBadge
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>Director DTH <span className="text-destructive">*</span></Label>
                        <EmployeeCombobox
                          value={form.dthDirectorId ?? null}
                          onSelect={(id) => setForm((f) => ({ ...f, dthDirectorId: id }))}
                          placeholder="Buscar director por nombre o cédula..."
                          showAuthorityBadge
                        />
                      </div>
                    </div>

                  </CardContent>
                </Card>
              )}

              {wizardStep === 2 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Paso 2: Fechas y Código</CardTitle>
                    <CardDescription>
                      Defina el código, vigencia y estado del contrato
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="wizard-code">Código del Contrato <span className="text-destructive">*</span></Label>
                      <Input
                        id="wizard-code"
                        value={form.contractCode}
                        readOnly={!maxDate}
                        disabled={!maxDate}
                        onChange={maxDate ? (e) => setForm((f) => ({ ...f, contractCode: e.target.value })) : undefined}
                        className={maxDate ? undefined : "bg-muted"}
                        placeholder={maxDate ? "Número real del documento histórico" : "Seleccione tipo en paso 1"}
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="wizard-start">
                          Fecha de Inicio <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="wizard-start"
                          type="date"
                          value={form.startDate}
                          max={startMax}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              startDate: e.target.value,
                            }))
                          }
                        />
                        {maxDate && (
                          <p className="text-xs text-muted-foreground">Registro histórico: debe ser anterior a hoy.</p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="wizard-end">Fecha de Fin <span className="text-destructive">*</span></Label>
                        <Input
                          id="wizard-end"
                          type="date"
                          value={form.endDate}
                          min={form.startDate || undefined}
                          max={maxDate}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              endDate: e.target.value,
                            }))
                          }
                        />
                        {maxDate && (
                          <p className="text-xs text-muted-foreground">Registro histórico: debe ser anterior a hoy.</p>
                        )}
                        {dateRangeMsg && <p className="text-xs text-destructive">{dateRangeMsg}</p>}
                      </div>
                    </div>

                    <ContractEligibilityPanel
                      eligibility={effectiveEligibility}
                      isChecking={isCheckingEligibility}
                      justification={parallelJustification}
                      onJustificationChange={setParallelJustification}
                      onCreateAddendum={handleCreateAddendumFrom}
                      onBeforeNavigate={closeGuarded}
                    />

                    <div className="space-y-2">
                      <Label>Estado</Label>
                      {isCreate ? (
                        <div className="flex items-center gap-2 h-10 px-3 rounded-md border border-input bg-muted text-sm">
                          <Badge variant="secondary">BORRADOR</Badge>
                          <span className="text-muted-foreground text-xs">asignado automáticamente</span>
                        </div>
                      ) : (
                        <Select
                          value={form.status > 0 ? String(form.status) : undefined}
                          onValueChange={(v) =>
                            setForm((f) => ({
                              ...f,
                              status: Number(v),
                            }))
                          }
                          disabled={wf.qStatuses.isLoading}
                        >
                          <SelectTrigger id="wizard-status">
                            <SelectValue
                              placeholder={
                                wf.qStatuses.isLoading
                                  ? "Cargando..."
                                  : "Seleccione estado"
                              }
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {wf.statuses.map((s: any, i: number) => (
                              <SelectItem
                                key={`status-wizard-${refTypeIdOf(s) || i}`}
                                value={String(refTypeIdOf(s))}
                              >
                                {s.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="wizard-desc">
                        Descripción (Opcional)
                      </Label>
                      <Textarea
                        id="wizard-desc"
                        value={form.contractDescription ?? ""}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            contractDescription: e.target.value,
                          }))
                        }
                        placeholder="Detalles adicionales..."
                        rows={3}
                      />
                    </div>
                  </CardContent>
                </Card>
              )}

              {wizardStep === 3 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Paso 3: Documentos</CardTitle>
                    <CardDescription>
                      Los documentos marcados como obligatorios deben adjuntarse aquí antes de crear
                      el contrato. Los demás son opcionales y puede adjuntarlos ahora o después.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {contractsModuleId != null && (
                      <RequiredDocumentsChecklist
                        ref={requiredDocsRef}
                        moduleTypeId={contractsModuleId}
                        specificTypeId={form.contractTypeID}
                        directoryCode={CONTRACT_DIRECTORY_CODE}
                        entityType={CONTRACT_ENTITY_TYPE}
                        entityId={undefined}
                        entityReady={false}
                        relativePath=""
                        maxSizeMB={contractDirParams.maxSizeMB}
                        accept={contractDirParams.accept || ".pdf"}
                      />
                    )}
                    <ReusableDocumentManager
                      ref={docManagerRef}
                      label="Otros Documentos del Contrato"
                      directoryCode={CONTRACT_DIRECTORY_CODE}
                      entityType={CONTRACT_ENTITY_TYPE}
                      entityId={undefined}
                      entityReady={false}
                      allowSelectWhenNotReady={true}
                      showInternalUploadButton={false}
                      relativePath=""
                      accept={contractDirParams.accept || ".pdf"}
                      maxSizeMB={contractDirParams.maxSizeMB}
                      maxFiles={10}
                      disabled={false}
                      roles={{
                        canUpload: true,
                        canPreview: true,
                        canDownload: true,
                        canDelete: true,
                      }}
                      documentType={{ enabled: true, required: true }}
                      referenceFields={{
                        enabled: true,
                        numberLabel: "Número de resolución/oficio",
                        dateLabel: "Fecha de resolución/oficio",
                      }}
                    />
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row justify-between gap-3 pt-4 border-t">
            {isCreate ? (
              <>
                <div className="flex gap-2">
                  {wizardStep > 1 && (
                    <Button
                      variant="outline"
                      onClick={() => setWizardStep((s) => s - 1)}
                    >
                      <ArrowLeft className="h-4 w-4 mr-2" />
                      Anterior
                    </Button>
                  )}
                </div>

                <div className="flex gap-2 flex-wrap">
                  {wizardStep < 3 ? (
                    <Button
                      onClick={() => setWizardStep((s) => s + 1)}
                      disabled={!canProceedStep(wizardStep)}
                    >
                      Siguiente
                      <ArrowRight className="h-4 w-4 ml-2" />
                    </Button>
                  ) : (
                    <Button
                      onClick={handleSave}
                      disabled={createMut.isPending || isReservingCode || !eligibilitySatisfied || (isRootContract && pendingCount !== null && pendingCount <= 0)}
                      title={isRootContract && pendingCount === 0 ? "Sin cupo disponible para esta solicitud" : undefined}
                    >
                      {isReservingCode ? (
                        <>Generando código...</>
                      ) : createMut.isPending ? (
                        <>Creando...</>
                      ) : (
                        <>
                          <Save className="h-4 w-4 mr-2" />
                          Crear Contrato
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cerrar
                </Button>

                {!isView && (
                  <div className="flex gap-2 flex-wrap">
                    <Button
                      variant="outline"
                      onClick={() => setMode("view")}
                    >
                      Cancelar edición
                    </Button>
                    <Button
                      onClick={handleSave}
                      disabled={updateMut.isPending || !eligibilitySatisfied} aria-label="Guardar">
                      {updateMut.isPending ? (
                        <>Guardando...</>
                      ) : (
                        <>
                          <Save className="h-4 w-4 mr-2" />
                          Guardar Cambios
                        </>
                      )}
                    </Button>
                  </div>
                )}

                {isView && isEditableContractStatus && (
                  <Button onClick={() => setMode("edit")}>
                    <Edit3 className="h-4 w-4 mr-2" />
                    Editar
                  </Button>
                )}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <UnsavedChangesDialog
        open={confirmOpen}
        onClose={closeConfirm}
        onConfirmExit={confirmExit}
        onSave={handleSaveFromExitGuard}
        isSaving={isSavingFromExitGuard}
      />
    </>
  );
}