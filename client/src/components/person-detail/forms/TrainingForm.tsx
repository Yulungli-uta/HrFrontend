import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RefreshCw } from "lucide-react";
import { ReusableFileUpload } from "@/components/ReusableFileUpload";
import { CountrySelect } from "@/components/ui/CountrySelect";

import type { Training } from "@/types/person";
import {
  type RefType,
  AreaConocimientoAPI,
  CapacitacionesAPI,
} from "@/lib/api";
import { useRefTypesByCategory } from "@/hooks/useRefTypes";
import { REF_TYPE_CATEGORIES } from "@/features/refTypeCategories";
import { TRAINING_CERTIFICATE_DIRECTORY_CODE, TRAINING_CERTIFICATE_ENTITY_TYPE } from "@/features/constants";
import { logger } from "@/lib/logger";
import { useToast } from "@/hooks/use-toast";
import { todayEcuador } from "@/lib/clock";

// =============================
// Zod schema
// =============================
const trainingFormSchema = z.object({
  title: z.string().min(1, "El título es requerido").max(200, "No puede exceder 200 caracteres"),
  institution: z.string().min(1, "La institución es requerida").max(150, "No puede exceder 150 caracteres"),

  location: z.string().max(100, "No puede exceder 100 caracteres").optional(),

  eventTypeId: z
    .number({
      required_error: "El tipo de evento es requerido",
      invalid_type_error: "El tipo de evento es requerido",
    })
    .int()
    .positive(),

  certificateTypeId: z
    .number({
      required_error: "El tipo de certificación es requerido",
      invalid_type_error: "El tipo de certificación es requerido",
    })
    .int()
    .positive()
    .optional(),

  approvalTypeId: z
    .number({
      required_error: "El tipo de aprobación es requerido",
      invalid_type_error: "El tipo de aprobación es requerido",
    })
    .int()
    .positive()
    .optional(),

  knowledgeAreaTypeId: z.number().int().nonnegative().optional(),

  // 2026-10-08: Pedagógica/Específica -- gobierna si knowledgeAreaTypeId se muestra/guarda.
  isPedagogical: z.boolean().optional(),

  // 2026-10-08: existían en el modelo/BD (agregados para academic-promotion) pero el
  // formulario nunca los exponía -- mismo hallazgo que isPedagogical.
  trainingDirectionTypeId: z.number().int().positive().optional(),
  modalityTypeId: z.number().int().positive().optional(),
  countryId: z.string().optional(),

  certifiedBy: z.string().max(150, "No puede exceder 150 caracteres").optional(),

  startDate: z.string().min(1, "La fecha de inicio es requerida"),
  // Obligatoria: a diferencia de Experiencia Laboral (que sí permite "trabajo actual" sin
  // fecha de fin), una capacitación siempre tiene fecha de finalización definida — el
  // backend la exige como DateOnly no-nulable (HR.tbl_Trainings.EndDate NOT NULL). Antes el
  // formulario la dejaba opcional y el guardado fallaba en el servidor con un 400 crudo
  // ("The JSON value could not be converted to System.DateOnly") en vez de validar antes de
  // enviar (hallazgo real 2026-10-02).
  endDate: z.string().min(1, "La fecha de finalización es requerida"),

  hours: z
    .number({
      invalid_type_error: "Las horas deben ser un número",
    })
    .int()
    .nonnegative()
    .max(10000, "Las horas no pueden exceder 10000")
    .optional(),
}).superRefine((data, ctx) => {
  // Hallazgo informe UTA-DITIC-PS-027-2026, observación 31.
  if (new Date(data.startDate) > new Date()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["startDate"],
      message: "La fecha de inicio no puede ser mayor a la fecha actual",
    });
  }
  if (data.endDate && new Date(data.startDate) > new Date(data.endDate)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["startDate"],
      message: "La fecha de inicio no puede ser mayor a la fecha de finalización",
    });
  }
});

export type TrainingFormData = z.infer<typeof trainingFormSchema>;

interface TrainingFormProps {
  personId: number;
  training?: Training | null;
  onSubmit: (data: any) => Promise<void> | void;
  onCancel: () => void;
  isLoading?: boolean;
  onDirtyChange?: (isDirty: boolean) => void;
  closeAndRefresh?: () => void;
}

const MAX_FILE_MB = 10;

// Helper RefType
function getRefTypeId(t: any): number | undefined {
  return t?.typeID ?? t?.typeId ?? t?.id;
}

// Tipo KnowledgeArea (igual que en PublicationForm)
type KnowledgeArea = {
  id: number;
  code: string;
  name: string;
  parentId: number | null;
  levels: number;
  isActive: boolean;
};

export default function TrainingForm({
  personId,
  training,
  onSubmit,
  onCancel,
  isLoading = false,
  onDirtyChange,
  closeAndRefresh,
}: TrainingFormProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedDocTypeId, setSelectedDocTypeId] = useState<string>("");
  const [isSavingWithDocument, setIsSavingWithDocument] = useState(false);
  const [fileUploadKey, setFileUploadKey] = useState(0);

  const { data: docTypesRaw } = useRefTypesByCategory(REF_TYPE_CATEGORIES.CV_DOCUMENT_TYPE);
  const docTypes: RefType[] = docTypesRaw.filter((t: any) => t.isActive);

  // =============================
  // TIPOS DE REFERENCIA
  // =============================

  // EVENT_TYPE
  const {
    data: eventTypesRaw,
    isLoading: loadingEventTypes,
    error: eventTypesError,
  } = useRefTypesByCategory(REF_TYPE_CATEGORIES.EVENT_TYPE);

  const eventTypes: RefType[] = eventTypesRaw.filter((t: any) => t.isActive);

  // CERTIFICATION_TYPE
  const {
    data: certTypesRaw,
    isLoading: loadingCertTypes,
    error: certTypesError,
  } = useRefTypesByCategory(REF_TYPE_CATEGORIES.CERTIFICATION_TYPE);

  const certTypes: RefType[] = certTypesRaw.filter((t: any) => t.isActive);

  // CERT_APPROVAL_TYPE
  const {
    data: approvalTypesRaw,
    isLoading: loadingApprovalTypes,
    error: approvalTypesError,
  } = useRefTypesByCategory(REF_TYPE_CATEGORIES.CERT_APPROVAL_TYPE);

  const approvalTypes: RefType[] = approvalTypesRaw.filter((t: any) => t.isActive);

  // TRAINING_DIRECTION / TRAINING_MODALITY
  const { data: directionTypesRaw } = useRefTypesByCategory(REF_TYPE_CATEGORIES.TRAINING_DIRECTION);
  const directionTypes: RefType[] = directionTypesRaw.filter((t: any) => t.isActive);

  const { data: modalityTypesRaw } = useRefTypesByCategory(REF_TYPE_CATEGORIES.TRAINING_MODALITY);
  const modalityTypes: RefType[] = modalityTypesRaw.filter((t: any) => t.isActive);

  // =============================
  // ÁREAS DE CONOCIMIENTO (simple)
  // =============================
  const {
    data: knowledgeAreasResponse,
    error: knowledgeAreasError,
  } = useQuery({
    queryKey: ["knowledgeArea", "all"],
    queryFn: () => AreaConocimientoAPI.list(),
  });

  const knowledgeAreas: KnowledgeArea[] =
    knowledgeAreasResponse?.status === "success"
      ? (knowledgeAreasResponse.data as KnowledgeArea[]).filter(
          (a) => a.isActive
        )
      : [];

  // =============================
  // useForm
  // =============================
  const form = useForm<TrainingFormData>({
    resolver: zodResolver(trainingFormSchema) as any,
    mode: "onTouched",
    defaultValues: {
      title: training?.title ?? "",
      institution: training?.institution ?? "",
      location: training?.location ?? "",

      eventTypeId: training?.eventTypeId
        ? Number(training.eventTypeId)
        : 0,

      certificateTypeId: training?.certificateTypeId
        ? Number(training.certificateTypeId)
        : undefined,

      approvalTypeId: training?.approvalTypeId
        ? Number(training.approvalTypeId)
        : undefined,

      knowledgeAreaTypeId: training?.knowledgeAreaTypeId
        ? Number(training.knowledgeAreaTypeId)
        : undefined,

      isPedagogical: training?.isPedagogical ?? undefined,

      trainingDirectionTypeId: training?.trainingDirectionTypeId
        ? Number(training.trainingDirectionTypeId)
        : undefined,
      modalityTypeId: training?.modalityTypeId
        ? Number(training.modalityTypeId)
        : undefined,
      countryId: training?.countryId ?? undefined,

      certifiedBy: training?.certifiedBy ?? "",

      startDate: training?.startDate ?? "",
      endDate: training?.endDate ?? "",

      hours: training?.hours ? Number(training.hours) : undefined,
    },
  });

  const _onDirtyChangeRef = useRef(onDirtyChange);
  _onDirtyChangeRef.current = onDirtyChange;
  const _isDirty = form.formState.isDirty;
  useEffect(() => {
    _onDirtyChangeRef.current?.(_isDirty);
  }, [_isDirty]);

  // Pedagógica/Específica: al elegir Pedagógica, se limpia el área de conocimiento para no
  // dejar guardado un valor oculto que el usuario ya no puede ver ni corregir.
  const watchedIsPedagogical = form.watch("isPedagogical");
  useEffect(() => {
    if (watchedIsPedagogical === true) {
      form.setValue("knowledgeAreaTypeId", undefined, { shouldValidate: true });
    }
  }, [watchedIsPedagogical]); // eslint-disable-line react-hooks/exhaustive-deps

  // =============================
  // SUBMIT
  // =============================
  const handleSubmit = async (data: TrainingFormData) => {
    // Camino con documento adjunto: solo al crear.
    if (!training && selectedFile) {
      setIsSavingWithDocument(true);
      try {
        const formData = new FormData();
        formData.append("PersonId", String(personId));
        if (data.location) formData.append("Location", data.location);
        formData.append("Title", data.title);
        formData.append("Institution", data.institution);
        if (data.knowledgeAreaTypeId) formData.append("KnowledgeAreaTypeId", String(data.knowledgeAreaTypeId));
        if (data.isPedagogical !== undefined) formData.append("IsPedagogical", String(data.isPedagogical));
        if (data.trainingDirectionTypeId) formData.append("TrainingDirectionTypeId", String(data.trainingDirectionTypeId));
        if (data.modalityTypeId) formData.append("ModalityTypeId", String(data.modalityTypeId));
        if (data.countryId) formData.append("CountryId", data.countryId);
        formData.append("EventTypeId", String(data.eventTypeId));
        if (data.certifiedBy) formData.append("CertifiedBy", data.certifiedBy);
        if (data.certificateTypeId) formData.append("CertificateTypeId", String(data.certificateTypeId));
        formData.append("StartDate", data.startDate);
        if (data.endDate) formData.append("EndDate", data.endDate);
        if (data.hours != null) formData.append("Hours", String(data.hours));
        if (data.approvalTypeId) formData.append("ApprovalTypeId", String(data.approvalTypeId));
        formData.append("File", selectedFile);
        if (selectedDocTypeId) formData.append("DocumentTypeId", selectedDocTypeId);

        const res = await CapacitacionesAPI.createWithDocument(formData);
        if (res.status === "error") {
          throw new Error(res.error?.message || "No se pudo crear la capacitación con el documento adjunto.");
        }

        await queryClient.invalidateQueries({ queryKey: ["trainings", String(personId)] });
        toast({ title: "✅ Éxito", description: "Capacitación y documento registrados correctamente." });
        form.reset();
        setSelectedFile(null);
        setFileUploadKey((k) => k + 1);
        closeAndRefresh?.();
      } catch (error: any) {
        logger.error("TrainingForm", "[TrainingForm] createWithDocument ERROR", error);
        toast({
          title: "❌ Error",
          description: error?.message || "No se pudo registrar la capacitación con el documento.",
          variant: "destructive",
        });
      } finally {
        setIsSavingWithDocument(false);
      }
      return;
    }

    const now = new Date();

    const normalizeId = (value: number | null | undefined) =>
      value !== null && value !== undefined && value !== 0 ? value : undefined;

    const payload: any = {
      trainingId: training?.trainingId ?? 0,
      personId,
      title: data.title,
      institution: data.institution,
      location: data.location || null,

      eventTypeId: data.eventTypeId,

      certifiedBy: data.certifiedBy || null,

      startDate: data.startDate,
      endDate: data.endDate && data.endDate !== "" ? data.endDate : null,

      hours: data.hours ?? 0,

      createdAt: training?.createdAt ?? now.toISOString(),
    };

    payload.isPedagogical = data.isPedagogical ?? null;
    payload.trainingDirectionTypeId = normalizeId(data.trainingDirectionTypeId as number | undefined) ?? null;
    payload.modalityTypeId = normalizeId(data.modalityTypeId as number | undefined) ?? null;
    payload.countryId = data.countryId || null;

    // Si es Pedagógica, nunca se envía área de conocimiento -- misma regla que ya aplica
    // el backend (TrainingsService.NormalizePedagogy), reforzada aquí para que el payload
    // sea consistente con lo que el usuario ve en pantalla.
    const knowledgeAreaTypeId = data.isPedagogical === true
      ? undefined
      : normalizeId(data.knowledgeAreaTypeId as number | undefined);
    if (knowledgeAreaTypeId !== undefined) {
      payload.knowledgeAreaTypeId = knowledgeAreaTypeId;
    }

    const certificateTypeId = normalizeId(
      data.certificateTypeId as number | undefined
    );
    if (certificateTypeId !== undefined) {
      payload.certificateTypeId = certificateTypeId;
    }

    const approvalTypeId = normalizeId(
      data.approvalTypeId as number | undefined
    );
    if (approvalTypeId !== undefined) {
      payload.approvalTypeId = approvalTypeId;
    }

    try {
      await onSubmit(payload);
    } catch (error) {
      logger.error("TrainingForm", "[TrainingForm] onSubmit ERROR", error);
    }
  };

  const saving = isLoading || isSavingWithDocument;

  // =============================
  // UI
  // =============================
  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit as any)}
        className="space-y-6"
        data-testid="training-form"
      >
        {/* DATOS GENERALES */}
        <div className="space-y-2">
          <h3 className="text-base sm:text-lg font-semibold">
            Datos de la capacitación
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Título */}
            <FormField
              control={form.control as any}
              name="title"
              render={({ field }) => (
                <FormItem className="md:col-span-2">
                  <FormLabel required>Título</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={200} placeholder="Nombre de la capacitación" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Institución */}
            <FormField
              control={form.control as any}
              name="institution"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>Institución</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={150} placeholder="Institución que dicta" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Ubicación */}
            <FormField
              control={form.control as any}
              name="location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Ubicación</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={100} placeholder="Ciudad, país" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Certificado emitido por */}
            <FormField
              control={form.control as any}
              name="certifiedBy"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Certificado por</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      maxLength={150}
                      placeholder="Entidad que emite el certificado"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* TIPOS / REFERENCIAS */}
        <div className="space-y-2">
          <h3 className="text-base sm:text-lg font-semibold">
            Clasificación y certificación
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Tipo de evento */}
            <FormField
              control={form.control as any}
              name="eventTypeId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>Tipo de evento</FormLabel>
                  <Select
                    disabled={loadingEventTypes || saving}
                    value={field.value ? String(field.value) : ""}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar tipo de evento" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {eventTypes.map((t) => {
                        const id = getRefTypeId(t);
                        if (id == null) return null;
                        return (
                          <SelectItem key={id} value={String(id)}>
                            {t.name ?? t.description ?? `Tipo ${id}`}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                  {eventTypesError && (
                    <p className="text-xs text-destructive mt-1">
                      No se pudieron cargar los tipos de evento.
                    </p>
                  )}
                </FormItem>
              )}
            />

            {/* Tipo de certificación */}
            <FormField
              control={form.control as any}
              name="certificateTypeId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de certificación</FormLabel>
                  <Select
                    disabled={loadingCertTypes || saving}
                    value={field.value ? String(field.value) : ""}
                    onValueChange={(v) =>
                      field.onChange(v === "" ? undefined : Number(v))
                    }
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar tipo de certificación" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {certTypes.map((t) => {
                        const id = getRefTypeId(t);
                        if (id == null) return null;
                        return (
                          <SelectItem key={id} value={String(id)}>
                            {t.name ?? t.description ?? `Tipo ${id}`}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                  {certTypesError && (
                    <p className="text-xs text-destructive mt-1">
                      No se pudieron cargar los tipos de certificación.
                    </p>
                  )}
                </FormItem>
              )}
            />

            {/* Tipo de aprobación */}
            <FormField
              control={form.control as any}
              name="approvalTypeId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de aprobación</FormLabel>
                  <Select
                    disabled={loadingApprovalTypes || saving}
                    value={field.value ? String(field.value) : ""}
                    onValueChange={(v) =>
                      field.onChange(v === "" ? undefined : Number(v))
                    }
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar tipo de aprobación" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {approvalTypes.map((t) => {
                        const id = getRefTypeId(t);
                        if (id == null) return null;
                        return (
                          <SelectItem key={id} value={String(id)}>
                            {t.name ?? t.description ?? `Tipo ${id}`}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                  {approvalTypesError && (
                    <p className="text-xs text-destructive mt-1">
                      No se pudieron cargar los tipos de aprobación.
                    </p>
                  )}
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* FECHAS Y HORAS */}
        <div className="space-y-2">
          <h3 className="text-base sm:text-lg font-semibold">
            Fechas y duración
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField
              control={form.control as any}
              name="startDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>Fecha de inicio</FormLabel>
                  <FormControl>
                    <Input
                      type="date"
                      max={todayEcuador()}
                      value={field.value ?? ""}
                      onChange={(e) => field.onChange(e.target.value)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control as any}
              name="endDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>Fecha de finalización</FormLabel>
                  <FormControl>
                    <Input
                      type="date"
                      min={form.watch("startDate") || undefined}
                      value={field.value ?? ""}
                      onChange={(e) => field.onChange(e.target.value)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control as any}
              name="hours"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Horas</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      max={10000}
                      value={field.value ?? ""}
                      onChange={(e) =>
                        field.onChange(
                          e.target.value === ""
                            ? undefined
                            : Number(e.target.value)
                        )
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        {/* ÁREA DE CONOCIMIENTO */}
        <div className="space-y-2">
          <h3 className="text-base sm:text-lg font-semibold">
            Área de conocimiento
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField
              control={form.control as any}
              name="isPedagogical"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de Formación</FormLabel>
                  <Select
                    disabled={saving}
                    value={field.value === undefined ? "" : String(field.value)}
                    onValueChange={(v) => field.onChange(v === "true")}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccione tipo" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="true">Pedagógica</SelectItem>
                      <SelectItem value="false">Específica</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {watchedIsPedagogical === false && (
              <FormField
                control={form.control as any}
                name="knowledgeAreaTypeId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Área de conocimiento</FormLabel>
                    <Select
                      disabled={saving}
                      value={field.value ? String(field.value) : ""}
                      onValueChange={(v) => field.onChange(Number(v))}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccione área" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {knowledgeAreas.map((a) => (
                          <SelectItem key={a.id} value={String(a.id)}>
                            {a.code} - {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                    {knowledgeAreasError && (
                      <p className="text-xs text-destructive mt-1">
                        No se pudieron cargar las áreas de conocimiento.
                      </p>
                    )}
                  </FormItem>
                )}
              />
            )}
          </div>
        </div>

        {/* ROL, MODALIDAD Y PAÍS -- usados por el módulo de Ascenso de Categoría Académica */}
        <div className="space-y-2">
          <h3 className="text-base sm:text-lg font-semibold">
            Rol en la Capacitación, Modalidad y País
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField
              control={form.control as any}
              name="trainingDirectionTypeId"
              render={({ field }) => (
                <FormItem>
                  {/* 2026-10-12: antes "Dirección" -- traducción literal del inglés "Direction"
                      (quién recibió vs quién dio la capacitación), confuso en español porque
                      suena a domicilio o gerencia. No es TRAINING_DIRECTION como concepto, es
                      el rol de la persona en esa capacitación. */}
                  <FormLabel>Rol en la Capacitación (opcional)</FormLabel>
                  <Select
                    disabled={saving}
                    value={field.value ? String(field.value) : ""}
                    onValueChange={(v) => field.onChange(v ? Number(v) : undefined)}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {directionTypes.map((t) => {
                        const id = getRefTypeId(t);
                        if (id == null) return null;
                        return (
                          <SelectItem key={id} value={String(id)}>
                            {t.name}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control as any}
              name="modalityTypeId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Modalidad (opcional)</FormLabel>
                  <Select
                    disabled={saving}
                    value={field.value ? String(field.value) : ""}
                    onValueChange={(v) => field.onChange(v ? Number(v) : undefined)}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {modalityTypes.map((t) => {
                        const id = getRefTypeId(t);
                        if (id == null) return null;
                        return (
                          <SelectItem key={id} value={String(id)}>
                            {t.name}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control as any}
              name="countryId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>País (opcional)</FormLabel>
                  <CountrySelect
                    value={field.value ?? null}
                    onChange={field.onChange}
                    disabled={saving}
                    placeholder="Seleccionar país"
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </div>

        {!training && (
          <div className="space-y-3 rounded-xl border border-dashed p-4">
            <Label>Certificado de capacitación (opcional)</Label>
            <ReusableFileUpload
              key={fileUploadKey}
              directoryCode={TRAINING_CERTIFICATE_DIRECTORY_CODE}
              relativePath={TRAINING_CERTIFICATE_ENTITY_TYPE.toLowerCase()}
              accept=".pdf,.jpg,.jpeg,.png"
              maxSizeMB={MAX_FILE_MB}
              label="Certificado de capacitación"
              disabled={saving}
              deferUpload
              onFileSelected={setSelectedFile}
            />

            {selectedFile && docTypes.length > 0 && (
              <div className="space-y-1">
                <Label className="text-xs">Tipo de documento</Label>
                <Select value={selectedDocTypeId} onValueChange={setSelectedDocTypeId} disabled={saving}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar tipo (opcional)" />
                  </SelectTrigger>
                  <SelectContent>
                    {docTypes.map((t) => {
                      const id = getRefTypeId(t);
                      if (id == null) return null;
                      return (
                        <SelectItem key={id} value={String(id)}>
                          {t.name ?? `Tipo ${id}`}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Si adjuntas un archivo, el registro y el documento se guardan juntos — si algo falla, no queda ninguno de los dos a medias.
            </p>
          </div>
        )}

        {/* BOTONES */}
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="submit"
            disabled={
              saving ||
              loadingEventTypes ||
              loadingCertTypes ||
              loadingApprovalTypes
            }
          >
            {saving ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                Guardando...
              </>
            ) : training ? (
              "Actualizar"
            ) : (
              "Crear"
            )}
          </Button>

          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        </div>
      </form>
    </Form>
  );
}
