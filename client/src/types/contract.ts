export type ContractDto = {
  contractID: number;

  certificationID?: number | null;
  parentID?: number | null;

  contractCode: string;

  personID: number;
  /** Solo viene en los listados paginados. */
  personFullName?: string | null;
  personIdCard?: string | null;
  contractTypeID: number;
  jobID?: number | null;

  startDate: string; // ISO
  endDate: string;   // ISO

  contractFileName?: string | null;
  contractFilepath?: string | null;

  status: number;
  contractDescription?: string | null;

  departmentID: number;
  authorizationDate?: string | null;

  resignationFileName?: string | null;
  resignationFilepath?: string | null;
  resignationCode?: string | null;

  regResignationDate?: string | null;
  resignationDate?: string | null;

  cancelReason?: string | null;
  cancelFilename?: string | null;
  cancelFilepath?: string | null;
  cancelCode?: string | null;

  registrationDateAnulCon?: string | null;

  nationality?: string | null;
  visa?: string | null;
  consulate?: string | null;
  workOf?: string | null;

  inicialContent?: string | null;
  resolucionContent?: string | null;

  relationshipType?: number | null;
  relationship?: string | null;

  competition?: string | null;
  competitionDate?: string | null;

  createdBy?: number | null;
  createdAt: string;
  updatedBy?: number | null;
  updatedAt?: string | null;

  rowVersion: string; // si lo envías como base64 desde backend; si no, ajusta

  /** Ya los devuelve el detalle (GET /contracts/{id}). */
  laborRegimeID?: number | null;
  laborRegimeName?: string | null;
  workModalityID?: number | null;
  workModalityName?: string | null;
  contractedHours?: number | null;
  baseSalary?: number | null;
};

export type ContractsCreateDto = {
  certificationID?: number | null;
  parentID?: number | null;

  contractCode: string;

  personID: number;
  contractTypeID: number;
  jobID?: number | null;

  startDate: string; // "YYYY-MM-DD"
  endDate: string;   // "YYYY-MM-DD"

  contractFileName?: string | null;
  contractFilepath?: string | null;

  status: number;

  contractDescription?: string | null;

  departmentID: number;

  authorizationDate?: string | null;

  resignationFileName?: string | null;
  resignationFilepath?: string | null;
  resignationCode?: string | null;

  regResignationDate?: string | null;
  resignationDate?: string | null;

  cancelReason?: string | null;
  cancelFilename?: string | null;
  cancelFilepath?: string | null;
  cancelCode?: string | null;

  registrationDateAnulCon?: string | null;

  nationality?: string | null;
  visa?: string | null;
  consulate?: string | null;
  workOf?: string | null;

  inicialContent?: string | null;
  resolucionContent?: string | null;

  relationshipType?: number | null;
  relationship?: string | null;

  competition?: string | null;
  competitionDate?: string | null;

  /** Justificación obligatoria (mín. 20 caracteres) cuando el contrato corre en paralelo con otro régimen. */
  parallelJustification?: string | null;
};

export type ContractsUpdateDto = ContractsCreateDto & {
  contractID: number;
  rowVersion?: string; // opcional si estás usando concurrencia
};

export type ContractSuggestedAction =
  | "EDIT_OPEN"
  | "VIEW_OPEN"
  | "CREATE_ADDENDUM"
  | "TERMINATE_EARLY"
  | "USE_PERSONNEL_ACTION"
  | "FIX_DATES"
  | "USE_LATEST_ADDENDUM";

export type RelatedContractDto = {
  contractId: number;
  contractCode: string;
  status: string;
  startDate: string;
  endDate: string;
  laborRegimeName?: string | null;
  isAddendum: boolean;
  contractedHours?: number | null;
};

/** Resultado de GET /contracts/eligibility (y base del 409 al crear/editar/activar). */
export type ContractEligibilityDto = {
  allowed: boolean;
  requiresJustification: boolean;
  rule?: string | null;
  message?: string | null;
  suggestedAction?: ContractSuggestedAction | null;
  blockingContractId?: number | null;
  blockingContractCode?: string | null;
  blockingContractStatus?: string | null;
  addendumTargetContractId?: number | null;
  weeklyHoursInUse?: number | null;
  maxWeeklyHours?: number | null;
  relatedContracts: RelatedContractDto[];
};

/** Fila de GET /contracts/started-unsigned: contrato con inicio cumplido y sin firmado cargado. */
export type ContractStartedUnsigned = {
  contractId: number;
  contractCode: string;
  personId: number;
  personFullName: string;
  personIdCard: string;
  contractTypeId: number;
  contractTypeName: string;
  status: string;
  startDate: string;
  endDate: string;
  daysSinceStart: number;
  departmentId: number;
  departmentName?: string | null;
};

export type ContractEligibilityParams = {
  personId: number;
  contractTypeId: number;
  startDate: string;
  endDate: string;
  parentId?: number | null;
  excludeContractId?: number | null;
  laborRegimeId?: number | null;
  contractedHours?: number | null;
  isHistoricalEntry?: boolean;
};

export type TerminateContractEarlyRequest = {
  endDate: string;
  reasonTypeId: number;
  comment: string;
  supportingStoredFileId?: number | null;
};
