// src/components/ReusableDocumentManager.tsx
import { RowAction } from "@/components/ui/row-action";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
} from "react";
import { DocumentsAPI, handleApiError } from "@/lib/api";
import { useRefTypesByCategory } from "@/hooks/useRefTypes";
import type { StoredFileDto, DocumentUploadResultDto } from "@/types/documents";
import { logger } from "@/lib/logger";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { fileMatchesAccept } from "@/lib/fileAccept";
import { formatDate, formatDateTime } from "@/lib/clock";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

import {
  Loader2,
  Upload,
  X,
  File as FileIcon,
  Eye,
  Download,
  Trash2,
  Replace,
  History,
  FolderOpen,
} from "lucide-react";

/**
 * ✅ Default interno para no repetir strings en todos los módulos.
 */
export const DEFAULT_DOCUMENT_TYPE_CATEGORY = "DOCUMENT_TYPE";

type RoleConfig = {
  canUpload?: boolean;
  canDelete?: boolean;
  canDownload?: boolean;
  canPreview?: boolean;
};

type RefTypeItem = {
  id?: number | string;
  refTypeId?: number | string;
  typeId?: number | string;
  valueId?: number | string;
  name?: string;
  description?: string;
  code?: string;
  metadata?: string | null;
};

function getRefTypeId(rt: RefTypeItem): string {
  const id = rt.id ?? rt.refTypeId ?? rt.typeId ?? rt.valueId;
  return id == null ? "" : String(id);
}
function getRefTypeLabel(rt: RefTypeItem): string {
  return (rt.name ?? rt.description ?? rt.code ?? "").toString() || `ID ${getRefTypeId(rt)}`;
}
/** Lee el flag requiresReference desde HR.ref_Types.Metadata (JSON), sin romper tipos sin metadata. */
function refTypeRequiresReference(rt: RefTypeItem): boolean {
  if (!rt.metadata) return false;
  try {
    return JSON.parse(rt.metadata)?.requiresReference === true;
  } catch {
    return false;
  }
}

type Props = {
  directoryCode: string;
  entityType: string;

  entityId?: string | number;
  relativePath?: string;

  /**
   * Rol del archivo en contratos y acciones de personal: "signed" (documento firmado), "attachment" (anexo),
   * "cancellation" (anulación) o "resignation" (renuncia). Sin valor se asume anexo. El backend decide la carpeta y el nombre.
   */
  documentRole?: "signed" | "attachment" | "cancellation" | "resignation";
  /** Archivos que no se listan aquí porque otro panel los muestra (p. ej. el documento firmado). */
  excludeFileIds?: number[];

  label?: string;
  accept?: string;
  maxSizeMB?: number;
  maxFiles?: number;

  disabled?: boolean;
  roles?: RoleConfig;

  entityReady?: boolean;
  allowSelectWhenNotReady?: boolean;

  showInternalUploadButton?: boolean;

  /**
   * ✅ Tipo de Documento
   */
  documentType?: {
    enabled: boolean;
    category?: string; // default: DOCUMENT_TYPE
    label?: string;
    required?: boolean;
    defaultValue?: string;
    clearOnSuccess?: boolean;
    /**
     * Nombres (ref_Types.Name) que NO se ofrecen al elegir el tipo de un archivo nuevo. Opt-in: los archivos ya
     * subidos con ese tipo siguen mostrando su etiqueta.
     */
    excludeTypeNames?: string[];
  };

  /**
   * ✅ Campos de Número/Fecha de referencia (opt-in, no afecta a quien no lo use).
   * Si se omite, el componente se comporta exactamente igual que antes.
   */
  referenceFields?: {
    enabled: boolean;
    /** Si se especifica, los campos solo aparecen cuando el tipo seleccionado está en esta lista. */
    appliesToDocTypeIds?: string[];
    numberLabel?: string;
    dateLabel?: string;
    required?: boolean;
  };

  onUploaded?: (result: DocumentUploadResultDto) => void;

  /**
   * ✅ Reemplazar documento (opt-in, no afecta a quien no lo use). Cuando está activo y el
   * archivo tiene permisos de subir+eliminar, agrega un botón "Reemplazar" (sube el nuevo
   * con el mismo tipo/referencia y recién si eso funciona hace soft-delete del anterior) y
   * un botón "Ver Historial" (lista, para ese mismo tipo de documento, todas las versiones
   * — activas y reemplazadas — con sus fechas).
   */
  allowReplace?: boolean;

  /**
   * Sin tarjeta propia (opt-in): para usarlo dentro de otra tarjeta o de un diálogo y evitar la
   * tarjeta doble. El título (si hay) y el botón Actualizar quedan en una fila simple.
   */
  bare?: boolean;
};

export type ReusableDocumentManagerHandle = {
  refresh: (entityIdOverride?: string | number) => Promise<void>;

  uploadAll: (entityIdOverride?: string | number) => Promise<DocumentUploadResultDto | null>;
  clearSelected: () => void;
  getSelectedCount: () => number;

  // opcional
  getSelectedDocumentTypeId: () => string | null;
  setSelectedDocumentTypeId: (id: string | null) => void;
};

/** Texto legible de la lista `accept` (".pdf" -> "Solo PDF"); vacío o "*\/*" -> "Cualquier tipo". */
function describeAccept(accept: string): string {
  const tokens = accept.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (tokens.length === 0 || tokens.includes("*/*") || tokens.includes("*")) return "Cualquier tipo";
  const names = tokens.map((t) =>
    t === "image/*" ? "imágenes"
      : t === "application/pdf" ? "PDF"
        : t.startsWith(".") ? t.slice(1).toUpperCase()
          : t
  );
  const unique = Array.from(new Set(names));
  return unique.length === 1 ? `Solo ${unique[0]}` : unique.join(", ");
}

/** dd/mm/aaaa y dd/mm/aaaa hh:mm (hora de Ecuador vía @/lib/clock). */
const DATE_OPTS: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" };
const DATE_TIME_OPTS: Intl.DateTimeFormatOptions = { ...DATE_OPTS, hour: "2-digit", minute: "2-digit" };

function isPdfName(name: string) {
  return name.toLowerCase().endsWith(".pdf");
}function isImageName(name: string) {
  const n = name.toLowerCase();
  return (
    n.endsWith(".png") ||
    n.endsWith(".jpg") ||
    n.endsWith(".jpeg") ||
    n.endsWith(".gif") ||
    n.endsWith(".webp") ||
    n.endsWith(".bmp")
  );
}
function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const k = 1024;
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${units[i]}`;
}
function makeStableKey(it: StoredFileDto, idx: number) {
  const anyIt = it as any;
  return (
    it.fileGuid ||
    String(anyIt.fileId ?? "") ||
    `${it.storedFileName ?? it.originalFileName ?? "file"}-${it.createdAt ?? "na"}-${idx}`
  );
}

type DocTypeMode = "BATCH" | "PER_FILE";

/** Tarjeta propia (por defecto) o bloque simple cuando el componente ya vive dentro de otra tarjeta o diálogo. */
function Wrapper({ bare, header, children }: { bare: boolean; header: React.ReactNode; children: React.ReactNode }) {
  if (bare) {
    return (
      <div className="w-full space-y-4">
        <div className="flex items-center justify-between gap-2 text-sm font-semibold">{header}</div>
        {children}
      </div>
    );
  }
  return (
    <Card className="w-full">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center justify-between gap-2">{header}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

type SelectedItem = {
  file: File;
  documentTypeId: string | null; // solo usado si modo PER_FILE
  referenceNumber?: string; // solo usado si modo PER_FILE + referenceFields.enabled
  referenceDate?: string;
};

export const ReusableDocumentManager = forwardRef<ReusableDocumentManagerHandle, Props>(
  (
    {
      directoryCode,
      entityType,
      entityId,
      relativePath,
      documentRole,
      label = "Documentos",
      accept = "*/*",
      maxSizeMB = 20,
      maxFiles,
      disabled,
      roles,
      entityReady = true,
      allowSelectWhenNotReady = true,
      showInternalUploadButton = true,
      documentType,
      referenceFields,
      onUploaded,
      allowReplace = false,
      bare = false,
      excludeFileIds,
    },
    ref
  ) => {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const replaceInputRef = useRef<HTMLInputElement | null>(null);
    const [replacingGuid, setReplacingGuid] = useState<string | null>(null);
    const [historyOpen, setHistoryOpen] = useState(false);
    const [historyDocTypeId, setHistoryDocTypeId] = useState<number | null>(null);
    const [historyItems, setHistoryItems] = useState<StoredFileDto[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);

    // ✅ ahora guardamos selected como items (para soportar tipo por archivo)
    const [selected, setSelected] = useState<SelectedItem[]>([]);
    const [dragOver, setDragOver] = useState(false);

    const [items, setItems] = useState<StoredFileDto[]>([]);
    const visibleItems = useMemo(
      () => (excludeFileIds?.length ? items.filter((it) => !excludeFileIds.includes(it.fileId)) : items),
      [items, excludeFileIds]
    );
    const [loadingList, setLoadingList] = useState(false);

    const [uploading, setUploading] = useState(false);
    const [uploadResult, setUploadResult] = useState<DocumentUploadResultDto | null>(null);
    const [errorText, setErrorText] = useState<string | null>(null);

    const [previewOpen, setPreviewOpen] = useState(false);
    const [previewItem, setPreviewItem] = useState<StoredFileDto | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);

    // ✅ PASO 1: Calcular permisos y bandera showUploadUi
    const canUpload = roles?.canUpload ?? true;
    const canDelete = roles?.canDelete ?? true;
    const canDownload = roles?.canDownload ?? true;
    const canPreview = roles?.canPreview ?? true;

    // ✅ Si no puede subir, no mostramos UI de subida
    const showUploadUi = canUpload;

    const sizeLimitBytes = useMemo(() => maxSizeMB * 1024 * 1024, [maxSizeMB]);

    // -----------------------------
    // ✅ PASO 2: Tipo de Documento solo si hay UI de subida
    // -----------------------------
    const docTypeEnabled = showUploadUi && !!documentType?.enabled;
    const docTypeRequired = !!documentType?.required;
    const docTypeCategory = documentType?.category ?? DEFAULT_DOCUMENT_TYPE_CATEGORY;

    // selector de modo (en el componente)
    const [docTypeMode, setDocTypeMode] = useState<DocTypeMode>("BATCH");

    // tipo por lote (solo si modo BATCH)
    const [selectedDocTypeId, setSelectedDocTypeId] = useState<string | null>(
      documentType?.defaultValue ?? null
    );

    // -----------------------------
    // ✅ Campos de referencia (Número/Fecha) — opt-in, solo si referenceFields.enabled
    // -----------------------------
    const refFieldsEnabled = showUploadUi && !!referenceFields?.enabled;
    const refFieldsRequired = !!referenceFields?.required;
    const [batchReferenceNumber, setBatchReferenceNumber] = useState("");
    const [batchReferenceDate, setBatchReferenceDate] = useState("");

    // si cambia defaultValue desde props
    useEffect(() => {
      if (!docTypeEnabled) return;
      if (documentType?.defaultValue != null) setSelectedDocTypeId(documentType.defaultValue);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [docTypeEnabled, documentType?.defaultValue]);

    const {
      data: refTypes,
      isLoading: isLoadingRefTypes,
      isFetching: isFetchingRefTypes,
      error: refTypesError,
      refetch: refetchRefTypes,
    } = useRefTypesByCategory(docTypeCategory, { enabled: !!docTypeCategory });

    // Tipos que se pueden elegir al subir (los excluidos solo se ocultan de las listas, no del mapa de etiquetas).
    const selectableRefTypes = useMemo(() => {
      const excluded = documentType?.excludeTypeNames;
      if (!excluded?.length) return refTypes;
      return refTypes.filter((rt) => !excluded.includes(String(rt.name ?? "")));
    }, [refTypes, documentType?.excludeTypeNames]);

    const docTypeMap = useMemo(() => {
      const m = new Map<string, string>();
      refTypes.forEach((rt) => {
        const id = getRefTypeId(rt);
        if (!id) return;
        m.set(id, getRefTypeLabel(rt));
      });
      return m;
    }, [refTypes]);

    // Mapa tipoId -> requiere referencia, leído de HR.ref_Types.Metadata (evita hardcodear IDs por consumidor).
    const docTypeRequiresRefMap = useMemo(() => {
      const m = new Map<string, boolean>();
      refTypes.forEach((rt) => {
        const id = getRefTypeId(rt);
        if (!id) return;
        m.set(id, refTypeRequiresReference(rt));
      });
      return m;
    }, [refTypes]);

    const docTypeNeedsReference = useCallback(
      (docTypeId: string | null) => {
        if (!refFieldsEnabled) return false;
        // Si el consumidor fija una lista explícita, se respeta ese contrato (compatibilidad).
        if (referenceFields?.appliesToDocTypeIds?.length) {
          return !!docTypeId && referenceFields.appliesToDocTypeIds.includes(docTypeId);
        }
        // Data-driven: el propio catálogo de tipos de documento decide (HR.ref_Types.Metadata).
        return !!docTypeId && (docTypeRequiresRefMap.get(docTypeId) ?? false);
      },
      [refFieldsEnabled, referenceFields?.appliesToDocTypeIds, docTypeRequiresRefMap]
    );

    const pickFiles = () => inputRef.current?.click();

    // -----------------------------
    // ✅ Validaciones
    // -----------------------------
    const validateFiles = useCallback(
      (files: File[]) => {
        if (!files || files.length === 0) return "No se seleccionaron archivos.";
        if (maxFiles && files.length > maxFiles) return `Máximo ${maxFiles} archivos.`;
        for (const f of files) {
          // El selector ya filtra por `accept`, pero arrastrar y soltar no: se valida aquí igual
          // que lo hará el servidor (con "*/*" no se restringe nada, como antes).
          if (!fileMatchesAccept(f, accept)) return `El archivo "${f.name}" no es de un tipo permitido (${accept}).`;
          if (f.size > sizeLimitBytes) return `El archivo "${f.name}" excede ${maxSizeMB} MB.`;
        }
        return null;
      },
      [maxFiles, sizeLimitBytes, maxSizeMB, accept]
    );

    const validateBeforeUpload = useCallback(() => {
      if (!docTypeEnabled) return null;

      // modo batch: solo validar selectedDocTypeId (si required)
      if (docTypeMode === "BATCH") {
        if (docTypeRequired && (!selectedDocTypeId || selectedDocTypeId.trim() === "")) {
          return "Debe seleccionar un tipo de documento (para el lote).";
        }
        if (refFieldsRequired && docTypeNeedsReference(selectedDocTypeId) && !batchReferenceNumber.trim()) {
          return `Debe ingresar ${referenceFields?.numberLabel ?? "el número de referencia"} (para el lote).`;
        }
        return null;
      }

      // modo per-file: validar cada archivo (si required)
      if (docTypeRequired) {
        const missing = selected.find((s) => !s.documentTypeId || s.documentTypeId.trim() === "");
        if (missing) return "Debe seleccionar el tipo de documento para cada archivo.";
      }
      if (refFieldsRequired) {
        const missingRef = selected.find(
          (s) => docTypeNeedsReference(s.documentTypeId) && !s.referenceNumber?.trim()
        );
        if (missingRef) return `Debe ingresar ${referenceFields?.numberLabel ?? "el número de referencia"} para cada archivo que lo requiera.`;
      }
      return null;
    }, [
      docTypeEnabled,
      docTypeMode,
      docTypeRequired,
      selectedDocTypeId,
      selected,
      refFieldsRequired,
      docTypeNeedsReference,
      batchReferenceNumber,
      referenceFields?.numberLabel,
    ]);

    // -----------------------------
    // ✅ Agregar archivos (validando total)
    // -----------------------------
    const addFiles = useCallback(
      (newFiles: File[]) => {
        if (!newFiles || newFiles.length === 0) return;

        const combined = [...selected.map((s) => s.file), ...newFiles];
        const err = validateFiles(combined);
        if (err) {
          setErrorText(err);
          return;
        }

        setErrorText(null);

        setSelected((prev) => [
          ...prev,
          ...newFiles.map((f) => ({
            file: f,
            // si estamos en PER_FILE y ya hay un tipo batch seleccionado, lo prellenamos
            documentTypeId: docTypeMode === "PER_FILE" ? (selectedDocTypeId ?? null) : null,
          })),
        ]);
      },
      [selected, validateFiles, docTypeMode, selectedDocTypeId]
    );

    const onSelect: React.ChangeEventHandler<HTMLInputElement> = (e) => {
      const fs = Array.from(e.target.files || []);
      if (fs.length) addFiles(fs);
      if (inputRef.current) inputRef.current.value = "";
    };

    const onDrop = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOver(false);

      if (disabled || uploading || !canUpload) return;
      if (!entityReady && !allowSelectWhenNotReady) return;

      addFiles(Array.from(e.dataTransfer.files || []));
    };

    const onDragOver = (e: React.DragEvent) => {
      if (disabled || uploading || !canUpload) return;
      if (!entityReady && !allowSelectWhenNotReady) return;

      e.preventDefault();
      e.stopPropagation();
      setDragOver(true);
    };

    const onDragLeave = (e: React.DragEvent) => {
      if (disabled || uploading || !canUpload) return;
      if (!entityReady && !allowSelectWhenNotReady) return;

      e.preventDefault();
      e.stopPropagation();
      setDragOver(false);
    };

    const clearSelected = () => setSelected([]);

    // -----------------------------
    // ✅ refresh
    // -----------------------------
    const refresh = useCallback(
      async (entityIdOverride?: string | number) => {
        setErrorText(null);

        if (!directoryCode || !entityType) return;

        if (!entityReady) {
          setItems([]);
          return;
        }

        const effectiveEntityId = entityIdOverride ?? entityId;
        if (effectiveEntityId === undefined || effectiveEntityId === null || String(effectiveEntityId).trim() === "") {
          setItems([]);
          return;
        }

        setLoadingList(true);

        const resp = await DocumentsAPI.listByEntity({
          directoryCode,
          entityType,
          entityId: String(effectiveEntityId),
          status: 1,
        });

        if (resp.status === "success") {
          setItems(resp.data || []);
        } else {
          setErrorText(handleApiError(resp.error, "Error listando documentos."));
        }

        setLoadingList(false);
      },
      [directoryCode, entityType, entityId, entityReady]
    );

    useEffect(() => {
      refresh();
    }, [refresh]);

    // -----------------------------
    // ✅ PASO 5: uploadAll con protección canUpload
    // -----------------------------
    const uploadAll = useCallback(
      async (entityIdOverride?: string | number): Promise<DocumentUploadResultDto | null> => {
        setErrorText(null);
        setUploadResult(null);

        // ✅ Protección: no subir si no tiene permisos
        if (!canUpload) {
          setErrorText("No tienes permisos para subir archivos.");
          return null;
        }

        if (uploading) return null;

        if (!directoryCode || !entityType) {
          setErrorText("Faltan parámetros del módulo (directoryCode/entityType).");
          return null;
        }

        const effectiveEntityId = entityIdOverride ?? entityId;
        if (effectiveEntityId === undefined || effectiveEntityId === null || String(effectiveEntityId).trim() === "") {
          setErrorText("Falta entityId real para subir.");
          return null;
        }

        if (!selected.length) {
          setErrorText("No hay archivos para subir.");
          return null;
        }

        const errFiles = validateFiles(selected.map((s) => s.file));
        if (errFiles) {
          setErrorText(errFiles);
          return null;
        }

        const errDocType = validateBeforeUpload();
        if (errDocType) {
          setErrorText(errDocType);
          return null;
        }

        setUploading(true);

        let resp: any = null;

        // (A) MODO BATCH: 1 tipo para todos
        if (!docTypeEnabled || docTypeMode === "BATCH") {
          const batchNeedsRef = docTypeNeedsReference(selectedDocTypeId);
          resp = await DocumentsAPI.upload({
            directoryCode,
            entityType,
            entityId: String(effectiveEntityId),
            relativePath,
            documentRole,
            files: selected.map((s) => s.file),
            documentTypeId: docTypeEnabled ? (selectedDocTypeId ?? undefined) : undefined,
            documentReferenceNumber: batchNeedsRef ? (batchReferenceNumber.trim() || undefined) : undefined,
            documentReferenceDate: batchNeedsRef ? (batchReferenceDate || undefined) : undefined,
          } as any);
        } else {
          // (B) MODO PER_FILE: tipo por archivo
          if (selected.length === 1) {
            // usar uploadSingle
            const needsRef = docTypeNeedsReference(selected[0].documentTypeId);
            resp = await DocumentsAPI.uploadSingle({
              directoryCode,
              entityType,
              entityId: String(effectiveEntityId),
              relativePath,
              documentRole,
              file: selected[0].file,
              documentTypeId: selected[0].documentTypeId ?? undefined,
              documentReferenceNumber: needsRef ? (selected[0].referenceNumber?.trim() || undefined) : undefined,
              documentReferenceDate: needsRef ? (selected[0].referenceDate || undefined) : undefined,
            } as any);
          } else {
            // usar uploadMapped
            resp = await DocumentsAPI.uploadMapped({
              directoryCode,
              entityType,
              entityId: String(effectiveEntityId),
              relativePath,
              documentRole,
              items: selected.map((s) => {
                const needsRef = docTypeNeedsReference(s.documentTypeId);
                return {
                  file: s.file,
                  documentTypeId: s.documentTypeId ?? "",
                  documentReferenceNumber: needsRef ? (s.referenceNumber?.trim() || undefined) : undefined,
                  documentReferenceDate: needsRef ? (s.referenceDate || undefined) : undefined,
                };
              }),
            } as any);
          }
        }

        if (resp.status === "success") {
          setUploadResult(resp.data);
          onUploaded?.(resp.data);

          await refresh(effectiveEntityId);

          if (resp.data?.uploaded > 0) {
            setSelected([]);
            if (documentType?.clearOnSuccess) {
              setSelectedDocTypeId(null);
            }
            setBatchReferenceNumber("");
            setBatchReferenceDate("");
          }

          setUploading(false);
          return resp.data;
        }

        setErrorText(handleApiError(resp.error, "Error subiendo documentos."));
        const details = resp.error.details as any;
        if (details && typeof details === "object" && "items" in details) {
          setUploadResult(details as DocumentUploadResultDto);
        }

        setUploading(false);
        return null;
      },
      [
        canUpload,
        uploading,
        directoryCode,
        entityType,
        entityId,
        relativePath,
        selected,
        validateFiles,
        validateBeforeUpload,
        docTypeEnabled,
        docTypeMode,
        selectedDocTypeId,
        documentType?.clearOnSuccess,
        onUploaded,
        refresh,
        docTypeNeedsReference,
        batchReferenceNumber,
        batchReferenceDate,
      ]
    );

    useImperativeHandle(
      ref,
      () => ({
        refresh,
        uploadAll,
        clearSelected,
        getSelectedCount: () => selected.length,
        getSelectedDocumentTypeId: () => selectedDocTypeId,
        setSelectedDocumentTypeId: (id: string | null) => setSelectedDocTypeId(id),
      }),
      [refresh, uploadAll, selected.length, selectedDocTypeId]
    );

    // -----------------------------
    // ✅ Preview/Download/Delete
    // -----------------------------
    const download = async (it: StoredFileDto) => {
      if (!canDownload) {
        setErrorText("No tienes permisos para descargar.");
        return;
      }

      try {
        const resp = await DocumentsAPI.download(it.fileGuid);
        if (resp.status === "error") {
          setErrorText(handleApiError(resp.error, "Error descargando."));
          return;
        }

        const blob = resp.data;
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = it.originalFileName || it.storedFileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      } catch (error) {
        logger.error("ReusableDocumentManager", "[download] ERROR", error);
        setErrorText("No se pudo descargar el archivo. Intenta nuevamente.");
      }
    };

    const openPreview = async (it: StoredFileDto) => {
      if (!canPreview) {
        setErrorText("No tienes permisos para previsualizar.");
        return;
      }

      if (previewUrl) window.URL.revokeObjectURL(previewUrl);

      setPreviewItem(it);
      setPreviewOpen(true);
      setPreviewLoading(true);
      setPreviewUrl(null);

      try {
        const resp = await DocumentsAPI.download(it.fileGuid);
        if (resp.status === "error") {
          setErrorText(handleApiError(resp.error, "Error cargando vista previa."));
          setPreviewLoading(false);
          return;
        }

        const displayName = it.originalFileName || it.storedFileName;

        if (isImageName(displayName)) {
          // El CSP (img-src 'self' data: https:) no permite blob: en <img>; usamos
          // data: URL vía FileReader (mismo fix ya aplicado en PersonAvatarPreview).
          const reader = new FileReader();
          reader.onload = () => {
            setPreviewUrl(reader.result as string);
            setPreviewLoading(false);
          };
          reader.onerror = () => {
            setErrorText("No se pudo cargar la vista previa. Intenta nuevamente.");
            setPreviewLoading(false);
          };
          reader.readAsDataURL(resp.data);
        } else {
          // PDF (<iframe>): no está sujeto a img-src, blob: sigue siendo válido aquí.
          const url = window.URL.createObjectURL(resp.data);
          setPreviewUrl(url);
          setPreviewLoading(false);
        }
      } catch (error) {
        logger.error("ReusableDocumentManager", "[openPreview] ERROR", error);
        setErrorText("No se pudo cargar la vista previa. Intenta nuevamente.");
        setPreviewLoading(false);
      }
    };

    useEffect(() => {
      return () => {
        if (previewUrl) window.URL.revokeObjectURL(previewUrl);
      };
    }, [previewUrl]);

    const removeServer = async (it: StoredFileDto) => {
      if (!canDelete) {
        setErrorText("No tienes permisos para eliminar.");
        return;
      }

      const resp = await DocumentsAPI.remove(it.fileGuid, false);
      if (resp.status === "error") {
        setErrorText(handleApiError(resp.error, "Error eliminando."));
        return;
      }

      await refresh();
    };

    const startReplace = (it: StoredFileDto) => {
      if (!allowReplace || !canUpload || !canDelete) return;
      setReplacingGuid(it.fileGuid);
      replaceInputRef.current?.click();
    };

    const handleReplaceFileSelected = async (file: File | null) => {
      const original = items.find((it) => it.fileGuid === replacingGuid);
      setReplacingGuid(null);
      if (!file || !original) return;

      const effectiveEntityId = entityId;
      if (effectiveEntityId === undefined || effectiveEntityId === null) return;

      setErrorText(null);
      setUploading(true);
      try {
        // Primero sube el nuevo con el mismo tipo/referencia del original; si falla, el
        // original queda intacto (no se toca hasta confirmar que el reemplazo funcionó).
        const uploadResp = await DocumentsAPI.uploadSingle({
          directoryCode,
          entityType,
          entityId: String(effectiveEntityId),
          relativePath: relativePath ?? "",
          documentRole,
          file,
          documentTypeId: original.documentTypeId != null ? String(original.documentTypeId) : "",
          documentReferenceNumber: original.documentReferenceNumber ?? undefined,
          documentReferenceDate: original.documentReferenceDate ?? undefined,
        });
        if (uploadResp.status === "error") {
          setErrorText(handleApiError(uploadResp.error, "Error subiendo el reemplazo."));
          return;
        }

        const deleteResp = await DocumentsAPI.remove(original.fileGuid, false);
        if (deleteResp.status === "error") {
          setErrorText(
            "El nuevo archivo se subió, pero no se pudo retirar el anterior automáticamente: " +
              handleApiError(deleteResp.error, "")
          );
        }

        await refresh();
      } finally {
        setUploading(false);
      }
    };

    const openHistory = async (it: StoredFileDto) => {
      if (it.documentTypeId == null) return;
      const effectiveEntityId = entityId;
      if (effectiveEntityId === undefined || effectiveEntityId === null) return;

      setHistoryDocTypeId(it.documentTypeId);
      setHistoryOpen(true);
      setHistoryLoading(true);
      try {
        // Sin filtro de status: trae activos Y reemplazados/eliminados (soft-delete) para
        // reconstruir el histórico de este tipo de documento.
        const resp = await DocumentsAPI.listByEntity({
          directoryCode,
          entityType,
          entityId: String(effectiveEntityId),
        });
        const all = resp.status === "success" ? resp.data ?? [] : [];
        setHistoryItems(
          all
            .filter((f) => f.documentTypeId === it.documentTypeId)
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        );
      } finally {
        setHistoryLoading(false);
      }
    };

    const canInteractSelect = !disabled && !uploading && canUpload && (entityReady || allowSelectWhenNotReady);

    const canSubmitNow =
      !uploading &&
      !disabled &&
      canUpload &&
      entityReady &&
      selected.length > 0 &&
      (!docTypeEnabled || validateBeforeUpload() == null);

    // -----------------------------
    // ✅ Cambio de modo docType (prellenar)
    // -----------------------------
    const onChangeDocTypeMode = (mode: DocTypeMode) => {
      setDocTypeMode(mode);
      setErrorText(null);

      // si pasa a PER_FILE: prellenar con el tipo batch actual
      if (mode === "PER_FILE") {
        setSelected((prev) =>
          prev.map((s) => ({
            ...s,
            documentTypeId: s.documentTypeId ?? selectedDocTypeId ?? null,
          }))
        );
      }
    };

    return (
      <>
        <Wrapper bare={bare}
          header={
            <>
              <span>{label}</span>
              <RowAction action="refresh" onClick={() => refresh()} disabled={loadingList || uploading || !entityReady} title={!entityReady ? "Guarda primero para habilitar la lista" : "Actualizar lista"} />
            </>
          }
        >
            {/* ✅ PASO 3: Selector modo + tipo SOLO si showUploadUi */}
            {showUploadUi && docTypeEnabled && (
              <div className="space-y-3">
                {/* Tipo por lote */}
                {docTypeMode === "BATCH" && (
                  <div className="space-y-2">
                    <Label>{documentType?.label ?? "Tipo de documento"}</Label>

                    <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                      <div className="flex-1 min-w-0">
                        <Select
                          value={selectedDocTypeId ?? ""}
                          onValueChange={(v) => {
                            setSelectedDocTypeId(v || null);
                            setErrorText(null);
                          }}
                          disabled={disabled || uploading || !canUpload || isLoadingRefTypes}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={isLoadingRefTypes ? "Cargando tipos..." : "Seleccione un tipo"} />
                          </SelectTrigger>
                          <SelectContent>
                            {selectableRefTypes.map((rt) => {
                              const id = getRefTypeId(rt);
                              if (!id) return null;
                              return (
                                <SelectItem key={id} value={id}>
                                  {getRefTypeLabel(rt)}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>

                        {(isLoadingRefTypes || isFetchingRefTypes) && (
                          <p className="text-xs text-muted-foreground mt-1">Cargando catálogo...</p>
                        )}

                        {refTypesError && (
                          <div className="flex items-center gap-2 mt-1">
                            <p className="text-xs text-destructive">Error al cargar catálogo.</p>
                            <Button type="button" variant="ghost" size="sm" onClick={() => refetchRefTypes()} disabled={disabled || uploading}>
                              Reintentar
                            </Button>
                          </div>
                        )}

                        {docTypeRequired && <p className="text-xs text-muted-foreground mt-1">Campo obligatorio para subir.</p>}
                      </div>

                    </div>

                    {/* ✅ Número/Fecha de referencia (opt-in) — solo si aplica al tipo elegido */}
                    {docTypeNeedsReference(selectedDocTypeId) && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="flex-1 space-y-1">
                          <Label className="text-xs">{referenceFields?.numberLabel ?? "Número"}</Label>
                          <Input
                            value={batchReferenceNumber}
                            onChange={(e) => setBatchReferenceNumber(e.target.value)}
                            disabled={disabled || uploading}
                            placeholder={referenceFields?.numberLabel ?? "Número de referencia"}
                          />
                        </div>
                        <div className="flex-1 space-y-1">
                          <Label className="text-xs">{referenceFields?.dateLabel ?? "Fecha"}</Label>
                          <Input
                            type="date"
                            value={batchReferenceDate}
                            onChange={(e) => setBatchReferenceDate(e.target.value)}
                            disabled={disabled || uploading}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ✅ PASO 4: Selector archivos SOLO si showUploadUi */}
            {showUploadUi && (
              <div className="space-y-2">
                <Label>Subir archivos</Label>

                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  accept={accept}
                  disabled={!canInteractSelect}
                  onChange={onSelect}
                  className="hidden"
                />

                <div
                  onDrop={onDrop}
                  onDragOver={onDragOver}
                  onDragLeave={onDragLeave}
                  onClick={() => canInteractSelect && pickFiles()}
                  className={[
                    "rounded-xl border p-4 sm:p-5 border-dashed",
                    "flex items-start gap-3 cursor-pointer",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    dragOver ? "ring-2 ring-offset-2 border-primary bg-primary/5" : "",
                    !canInteractSelect ? "opacity-60 pointer-events-none" : "",
                  ].join(" ")}
                  onKeyDown={(e) => {
                    if (canInteractSelect && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      pickFiles();
                    }
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <Upload className="h-6 w-6 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="text-sm">
                      Arrastra y suelta o <span className="underline">haz clic</span> para seleccionar.
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {describeAccept(accept)} · hasta {maxSizeMB} MB por archivo
                      {maxFiles ? ` · máximo ${maxFiles} ${maxFiles === 1 ? "archivo" : "archivos"}` : ""}
                    </p>

                    {!entityReady && (
                      <p className="text-xs text-muted-foreground mt-2">
                        Aún no se ha creado la entidad. Puedes seleccionar archivos, pero se subirán cuando presiones Guardar.
                      </p>
                    )}
                  </div>
                </div>

                {/* Lista seleccionados */}
                {selected.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className="text-sm text-muted-foreground">
                          Seleccionados: <b>{selected.length}</b>
                        </p>
                        {docTypeEnabled && (selected.length > 1 || docTypeMode === "PER_FILE") && (
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="h-auto p-0"
                            onClick={() => onChangeDocTypeMode(docTypeMode === "PER_FILE" ? "BATCH" : "PER_FILE")}
                            disabled={disabled || uploading}
                          >
                            {docTypeMode === "PER_FILE" ? "Usar un solo tipo para todos" : "Elegir un tipo para cada archivo"}
                          </Button>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={clearSelected}
                          disabled={uploading}
                          className="w-full sm:w-auto"
                        >
                          Limpiar
                        </Button>

                        {showInternalUploadButton && (
                          <Button
                            size="sm"
                            onClick={() => uploadAll()}
                            disabled={!canSubmitNow}
                            title={!entityReady ? "Guarda primero para subir" : "Subir ahora"}
                            className="w-full sm:w-auto"
                          >
                            {uploading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Subir
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="scrollbar-subtle max-h-[min(14rem,60dvh)] overflow-auto space-y-2">
                      {selected.map((s, i) => (
                        <div
                          key={`${s.file.name}-${s.file.size}-${s.file.lastModified}-${i}`}
                          className="border rounded-lg p-2 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex items-center gap-2">
                              <FileIcon className="h-4 w-4 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm [overflow-wrap:anywhere]">{s.file.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {[
                                    formatBytes(s.file.size),
                                    // Lote: muestra con qué tipo se guardará cada archivo.
                                    docTypeEnabled && docTypeMode === "BATCH" && selectedDocTypeId
                                      ? docTypeMap.get(selectedDocTypeId) ?? null
                                      : null,
                                  ].filter(Boolean).join(" · ")}
                                </p>
                              </div>
                            </div>

                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Quitar archivo de la selección"
                              onClick={() => setSelected((prev) => prev.filter((_, idx) => idx !== i))}
                              disabled={uploading}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>

                          {/* ✅ Tipo por archivo */}
                          {docTypeEnabled && docTypeMode === "PER_FILE" && (
                            <div className="space-y-1">
                              <Label className="text-xs">Tipo de documento</Label>
                              <Select
                                value={s.documentTypeId ?? ""}
                                onValueChange={(v) => {
                                  setSelected((prev) =>
                                    prev.map((p, idx) => (idx === i ? { ...p, documentTypeId: v || null } : p))
                                  );
                                  setErrorText(null);
                                }}
                                disabled={disabled || uploading || isLoadingRefTypes}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder={isLoadingRefTypes ? "Cargando..." : "Seleccione un tipo"} />
                                </SelectTrigger>
                                <SelectContent>
                                  {selectableRefTypes.map((rt) => {
                                    const id = getRefTypeId(rt);
                                    if (!id) return null;
                                    return (
                                      <SelectItem key={id} value={id}>
                                        {getRefTypeLabel(rt)}
                                      </SelectItem>
                                    );
                                  })}
                                </SelectContent>
                              </Select>
                              {docTypeRequired && <p className="text-xs text-muted-foreground">Obligatorio.</p>}
                            </div>
                          )}

                          {/* ✅ Número/Fecha de referencia por archivo (opt-in) */}
                          {docTypeMode === "PER_FILE" && docTypeNeedsReference(s.documentTypeId) && (
                            <div className="flex flex-col sm:flex-row gap-2">
                              <div className="flex-1 space-y-1">
                                <Label className="text-xs">{referenceFields?.numberLabel ?? "Número"}</Label>
                                <Input
                                  value={s.referenceNumber ?? ""}
                                  onChange={(e) =>
                                    setSelected((prev) =>
                                      prev.map((p, idx) => (idx === i ? { ...p, referenceNumber: e.target.value } : p))
                                    )
                                  }
                                  disabled={uploading}
                                  placeholder={referenceFields?.numberLabel ?? "Número de referencia"}
                                />
                              </div>
                              <div className="flex-1 space-y-1">
                                <Label className="text-xs">{referenceFields?.dateLabel ?? "Fecha"}</Label>
                                <Input
                                  type="date"
                                  value={s.referenceDate ?? ""}
                                  onChange={(e) =>
                                    setSelected((prev) =>
                                      prev.map((p, idx) => (idx === i ? { ...p, referenceDate: e.target.value } : p))
                                    )
                                  }
                                  disabled={uploading}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {uploading && (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">Subiendo…</p>
                    <Progress value={undefined as any} className="h-2" />
                  </div>
                )}

                {uploadResult && (
                  <div role="status" className={`${uploadResult.failed > 0 ? "alert-error" : "alert-success"} text-sm p-3`}>
                    <p className="font-medium">{uploadResult.message}</p>
                    <p>
                      {uploadResult.uploaded} de {uploadResult.total} subido(s)
                      {uploadResult.failed > 0 ? ` · ${uploadResult.failed} con error` : ""}
                    </p>
                  </div>
                )}
              </div>
            )}

            {errorText && <div role="alert" className="alert-error text-sm p-3">{errorText}</div>}

            {/* Lista items - SIEMPRE visible */}
            <div className="space-y-2">
              <Label>{showUploadUi ? "Archivos cargados" : "Archivos"}</Label>

              {!entityReady ? (
                <p className="text-sm text-muted-foreground">Los archivos aparecerán aquí después de guardar.</p>
              ) : loadingList ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
                </div>
              ) : visibleItems.length === 0 ? (
                <div className="flex items-center gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                  <FolderOpen className="h-4 w-4 shrink-0" /> Todavía no hay archivos cargados.
                </div>
              ) : (
                <div className="scrollbar-subtle max-h-[min(18rem,60dvh)] overflow-auto space-y-2">
                  {visibleItems.map((it, idx) => {
                    const displayName = it.originalFileName || it.storedFileName;
                    const canShowPreview = canPreview && (isPdfName(displayName) || isImageName(displayName));
                    const rowKey = makeStableKey(it, idx);

                    // Solo el nombre del tipo; un id sin nombre (0 o de otro catálogo) no se muestra.
                    const typeLabel =
                      it.documentTypeId != null && it.documentTypeId > 0 ? (docTypeMap.get(String(it.documentTypeId)) ?? null) : null;
                    const meta = [
                      formatBytes(it.sizeBytes),
                      formatDateTime(it.createdAt, "es-EC", DATE_TIME_OPTS),
                      it.documentReferenceNumber ? `N° ${it.documentReferenceNumber}` : null,
                      it.documentReferenceDate ? formatDate(it.documentReferenceDate, "es-EC", DATE_OPTS) : null,
                    ].filter(Boolean).join(" · ");

                    return (
                      <div key={rowKey} className="border rounded-lg p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3">
                        <div className="min-w-0 flex-1 flex items-start gap-2">
                          <FileIcon className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
                          {/* Con tipo de documento, el tipo es lo principal y el nombre del archivo va debajo. */}
                          <div className="min-w-0">
                            {typeLabel && <p className="text-sm font-semibold [overflow-wrap:anywhere]">{typeLabel}</p>}
                            <p className={typeLabel ? "text-xs [overflow-wrap:anywhere]" : "text-sm font-medium [overflow-wrap:anywhere]"}>
                              {displayName}
                            </p>
                            <p className="text-xs text-muted-foreground">{meta}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-1 shrink-0">
                          <TooltipProvider>
                            {canShowPreview && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button tooltip={false} variant="ghost" size="icon" 
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      openPreview(it);
                                    }} aria-label="Vista previa">
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Vista previa</TooltipContent>
                              </Tooltip>
                            )}

                            {canDownload && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button tooltip={false} variant="ghost" size="icon" onClick={() => download(it)} aria-label="Descargar">
                                    <Download className="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Descargar</TooltipContent>
                              </Tooltip>
                            )}

                            {canDelete && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button tooltip={false} variant="ghost" size="icon" onClick={() => removeServer(it)} aria-label="Eliminar">
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Eliminar</TooltipContent>
                              </Tooltip>
                            )}

                            {allowReplace && canUpload && canDelete && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button tooltip={false} variant="ghost" size="icon" onClick={() => startReplace(it)} disabled={uploading} aria-label="Reemplazar">
                                    <Replace className="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Reemplazar</TooltipContent>
                              </Tooltip>
                            )}

                            {allowReplace && it.documentTypeId != null && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button tooltip={false} variant="ghost" size="icon" onClick={() => openHistory(it)} aria-label="Ver historial">
                                    <History className="h-4 w-4" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Ver historial</TooltipContent>
                              </Tooltip>
                            )}
                          </TooltipProvider>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
        </Wrapper>

        {/* Preview dialog - SIEMPRE disponible */}
        <Dialog
          modal={false}
          open={previewOpen}
          onOpenChange={(v) => {
            setPreviewOpen(v);
            if (!v) {
              setPreviewItem(null);
              if (previewUrl) window.URL.revokeObjectURL(previewUrl);
              setPreviewUrl(null);
            }
          }}
        >
          <DialogContent className="w-[95vw] sm:max-w-4xl h-[90vh] flex flex-col"
            onPointerDownOutside={(e) => e.preventDefault()}
            onInteractOutside={(e) => e.preventDefault()}
            onOpenAutoFocus={(e) => e.preventDefault()}
            onCloseAutoFocus={(e) => e.preventDefault()}>
            <DialogHeader>
              <DialogTitle>Vista previa</DialogTitle>
              <DialogDescription>
                {previewItem ? previewItem.originalFileName || previewItem.storedFileName : ""}
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 min-h-0 border rounded-lg overflow-hidden flex items-center justify-center">
              {previewLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
                </div>
              ) : previewUrl && previewItem ? (
                isPdfName(previewItem.originalFileName || previewItem.storedFileName) ? (
                  <iframe className="w-full h-full" src={previewUrl} title="preview-pdf" />
                ) : isImageName(previewItem.originalFileName || previewItem.storedFileName) ? (
                  <img className="max-h-full max-w-full object-contain" src={previewUrl} alt="preview-img" />
                ) : (
                  <div className="text-sm text-muted-foreground p-4">No hay vista previa para este tipo. Usa Descargar.</div>
                )
              ) : (
                <div className="text-sm text-muted-foreground p-4">Sin contenido.</div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-4 flex-wrap">
              {previewItem && canDownload && (
                <Button variant="outline" onClick={() => download(previewItem)}>
                  <Download className="h-4 w-4 mr-2" /> Descargar
                </Button>
              )}
              <Button onClick={() => setPreviewOpen(false)}>Cerrar</Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Input oculto para "Reemplazar" — compartido, dirigido por replacingGuid */}
        {allowReplace && (
          <input
            ref={replaceInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              handleReplaceFileSelected(file);
              e.target.value = "";
            }}
          />
        )}

        {/* Historial de versiones de un tipo de documento (activo + reemplazados) */}
        {allowReplace && (
          <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Historial del documento</DialogTitle>
                <DialogDescription>
                  {docTypeMap.get(String(historyDocTypeId ?? "")) ?? "Todas las versiones subidas para este tipo."}
                </DialogDescription>
              </DialogHeader>
              {historyLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                  <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
                </div>
              ) : historyItems.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">Sin historial.</p>
              ) : (
                <div className="scrollbar-subtle space-y-2 max-h-[min(24rem,60dvh)] overflow-auto">
                  {historyItems.map((h) => {
                    const isActive = h.status === 1;
                    return (
                      <div key={h.fileGuid} className="border rounded-lg p-3 text-sm space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium truncate">{h.originalFileName || h.storedFileName}</span>
                          <span
                            className={`text-xs rounded-full px-2 py-0.5 shrink-0 ${
                              isActive ? "bg-success-subtle text-success" : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {isActive ? "Activo" : "Reemplazado"}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">Subido: {formatDateTime(h.createdAt, "es-EC", DATE_TIME_OPTS)}</p>
                        {!isActive && h.deletedAt && (
                          <p className="text-xs text-muted-foreground">Reemplazado: {formatDateTime(h.deletedAt, "es-EC", DATE_TIME_OPTS)}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </DialogContent>
          </Dialog>
        )}
      </>
    );
  }
);

ReusableDocumentManager.displayName = "ReusableDocumentManager";