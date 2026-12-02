// src/pages/ReferenceTypesPage.tsx
import { useState, useEffect, useMemo } from 'react';
import { CategoryCard } from "@/components/reference-types/CategoryCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Tag, Edit, Trash2, RefreshCw, AlertCircle, Search, X, Save, List } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/features/auth";
import { TiposReferenciaAPI } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataPagination } from "@/components/ui/DataPagination";
import { useClientInfiniteSlice } from "@/hooks/pagination/useClientInfiniteSlice";
import { parseApiError } from '@/lib/error-handling';
import { logger } from "@/lib/logger";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { UnsavedChangesDialog } from "@/components/ui/UnsavedChangesDialog";
import { DB_FIELD_LIMITS } from "@/features/dbFieldLimits";

// -----------------------------------------------------------------------------
// Tipos reales del backend (camelCase) y tipos de la UI (PascalCase)
// -----------------------------------------------------------------------------

type ReferenceTypeRaw = {
  typeId?: number;
  category?: string;
  name?: string;
  description?: string | null;
  isActive?: boolean | number | string;
  createdAt?: string | number;
  siiesLabel?: string | null;
  sortOrder?: number;
};

interface ReferenceType {
  TypeID?: number;
  Category: string;
  Name: string;
  Description?: string;
  IsActive: boolean;
  CreatedAt?: string;
  /** Denominación exacta del catálogo SIIES (CACES) para este valor, cuando aplica. */
  SiiesLabel?: string;
  /** Orden/jerarquía dentro de la categoría (mayor = más alto). Usado por reportes que deben
   * elegir "el valor más alto" de un conjunto (ej. Nivel/Grado académico) sin hardcodear la
   * jerarquía en código. */
  SortOrder?: number;
}

// Helpers de normalización
const toBool = (v: any) => v === true || v === 'true' || v === 1 || v === '1';

const normalizeRefType = (raw: ReferenceTypeRaw): ReferenceType => ({
  TypeID: raw?.typeId,
  Category: raw?.category ?? '',
  Name: raw?.name ?? '',
  Description: (raw?.description ?? undefined) || undefined,
  IsActive: toBool(raw?.isActive ?? true),
  CreatedAt: raw?.createdAt ? String(raw.createdAt) : undefined,
  SiiesLabel: (raw?.siiesLabel ?? undefined) || undefined,
  SortOrder: raw?.sortOrder ?? 0,
});

const toRaw = (ui: ReferenceType): ReferenceTypeRaw => ({
  typeId: ui.TypeID,
  category: ui.Category,
  name: ui.Name,
  description: ui.Description ?? null,
  isActive: ui.IsActive,
  createdAt: ui.CreatedAt,
  siiesLabel: ui.SiiesLabel ?? null,
  sortOrder: ui.SortOrder ?? 0,
});

// Minúsculas y sin tildes, para comparar lo escrito en la búsqueda
const normalizeSearch = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// “Bonito” para la categoría en UI (sin afectar filtros/API)
const prettyCategory = (cat: string) =>
  (cat || '')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/^\w|\s\w/g, (m) => m.toUpperCase());

// -----------------------------------------------------------------------------
// Categorías sugeridas (se combinan con las que vienen del backend)
// -----------------------------------------------------------------------------
const COMMON_CATEGORIES = [
  'DocumentType',
  'EmployeeType',
  'ContractType',
  'PermissionType',
  'MaritalStatus',
  'EducationLevel',
  'BloodType',
  'Gender',
  'PaymentMethod',
  'OvertimeType',
  'Status',
  'Priority'
];

// Tipo para el modo de inserción múltiple
interface BatchReferenceType {
  Name: string;
  Description?: string;
  IsActive: boolean;
  SortOrder?: number;
}

export default function ReferenceTypesPage() {
  const { toast } = useToast();
  const { user, employeeDetails } = useAuth();
  const [referenceTypes, setReferenceTypes] = useState<ReferenceType[]>([]);
  const [filteredTypes, setFilteredTypes] = useState<ReferenceType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingType, setEditingType] = useState<ReferenceType | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [typeToDelete, setTypeToDelete] = useState<ReferenceType | null>(null);
  const [categories, setCategories] = useState<string[]>([]);

  // Estado para nuevo tipo de referencia
  const [newType, setNewType] = useState<ReferenceType>({
    Category: '',
    Name: '',
    Description: '',
    IsActive: true,
    SiiesLabel: '',
    SortOrder: 0
  });

  // Estados para inserción múltiple
  const [batchMode, setBatchMode] = useState(false);
  const [batchTypes, setBatchTypes] = useState<BatchReferenceType[]>([
    { Name: '', Description: '', IsActive: true, SortOrder: 0 }
  ]);

  // Modo para categoría (select vs personalizada)
  const [categoryMode, setCategoryMode] = useState<'select' | 'custom'>('select');

  // Filtros
  const [filters, setFilters] = useState({
    category: 'all',
    status: 'all'
  });
  const [searchTerm, setSearchTerm] = useState('');

  // Paginación en memoria (el catálogo completo ya está cargado): una para la tabla y otra para las tarjetas de categorías
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState(20);
  const [catPage, setCatPage] = useState(1);
  const [catPageSize, setCatPageSize] = useState(12);

  // Cargar tipos de referencia
  useEffect(() => {
    loadReferenceTypes();
  }, []);

  // Filtrar tipos cuando cambian los filtros o la búsqueda
  useEffect(() => {
    filterTypes();
  }, [referenceTypes, filters, searchTerm]);

  // Al cambiar filtros o búsqueda se vuelve a la primera página; al guardar o eliminar un tipo se conserva la página actual
  useEffect(() => {
    setTablePage(1);
    setCatPage(1);
  }, [filters, searchTerm]);

  // Categorías que tienen resultados con los filtros actuales (sin recorrer la lista por cada categoría)
  const categoriesWithTypes = useMemo(() => {
    const present = new Set(filteredTypes.map((t) => t.Category));
    return categories.filter((c) => present.has(c));
  }, [categories, filteredTypes]);
  const typesByCategory = useMemo(() => {
    const map = new Map<string, ReferenceType[]>();
    filteredTypes.forEach((t) => map.set(t.Category, [...(map.get(t.Category) ?? []), t]));
    return map;
  }, [filteredTypes]);

  const tableSlice = useClientInfiniteSlice(filteredTypes, { page: tablePage, setPage: setTablePage, pageSize: tablePageSize });
  const categorySlice = useClientInfiniteSlice(categoriesWithTypes, { page: catPage, setPage: setCatPage, pageSize: catPageSize });
  const tableTotalPages = Math.max(1, Math.ceil(filteredTypes.length / tablePageSize));
  const catTotalPages = Math.max(1, Math.ceil(categoriesWithTypes.length / catPageSize));

  // Si tras eliminar quedan menos páginas que la actual, se retrocede a la última
  useEffect(() => {
    if (tablePage > tableTotalPages) setTablePage(tableTotalPages);
    if (catPage > catTotalPages) setCatPage(catTotalPages);
  }, [tablePage, tableTotalPages, catPage, catTotalPages]);

  const loadReferenceTypes = async () => {
    try {
      setIsLoading(true);
      const response = await TiposReferenciaAPI.list(); // devuelve ReferenceTypeRaw[]

      if (response.status === 'success') {
        const arr = Array.isArray(response.data) ? response.data : [];
        const normalized = arr.map(normalizeRefType);

        setReferenceTypes(normalized);

        // Extraer categorías únicas (de datos normalizados)
        const uniqueCategories = Array.from(new Set(normalized.map((t: any) => t.Category).filter(Boolean)));
        setCategories(uniqueCategories.sort());
      } else {
        logger.error("ReferenceTypes", 'Error loading reference types:', response.error);
        setReferenceTypes([]);
        toast({
          title: "Error",
          description: "Error al cargar los tipos de referencia",
          variant: "destructive",
        });
      }
    } catch (error) {
      logger.error("ReferenceTypes", 'Error in loadReferenceTypes:', error);
      setReferenceTypes([]);
      toast({
        title: "Error",
        description: "Error de conexión al cargar los tipos de referencia",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const filterTypes = () => {
    let filtered = [...referenceTypes];

    // Filtrar por categoría
    if (filters.category !== 'all') {
      filtered = filtered.filter(type => type.Category === filters.category);
    }

    // Filtrar por estado
    if (filters.status !== 'all') {
      filtered = filtered.filter(type => {
        if (filters.status === 'active') return type.IsActive;
        if (filters.status === 'inactive') return !type.IsActive;
        return true;
      });
    }

    // Filtrar por búsqueda
    // Busca por categoría, nombre y descripción: por palabras (todas deben aparecer en alguno de los tres campos), sin importar
    // tildes ni mayúsculas, y la categoría también coincide con como se ve en pantalla ("Blood Type" además de BLOOD_TYPE)
    const words = normalizeSearch(searchTerm).split(/\s+/).filter(Boolean);
    if (words.length > 0) {
      filtered = filtered.filter(type => {
        const haystack = normalizeSearch(
          `${type.Category || ''} ${prettyCategory(type.Category)} ${type.Name || ''} ${type.Description || ''}`
        );
        return words.every(word => haystack.includes(word));
      });
    }

    setFilteredTypes(filtered);
  };

  // Estadísticas
  const getStats = () => {
    const totalTypes = referenceTypes.length;
    const activeTypes = referenceTypes.filter(t => t.IsActive).length;
    const totalCategories = categories.length;
    const inactiveTypes = totalTypes - activeTypes;

    return { totalTypes, activeTypes, totalCategories, inactiveTypes };
  };

  const stats = getStats();

  // Obtener estadísticas por categoría
  const getCategoryStats = (source: ReferenceType[] = referenceTypes) => {
    const categoryStats: { [key: string]: { total: number; active: number } } = {};
    source.forEach(type => {
      const key = type.Category || 'Sin categoría';
      if (!categoryStats[key]) {
        categoryStats[key] = { total: 0, active: 0 };
      }
      categoryStats[key].total++;
      if (type.IsActive) {
        categoryStats[key].active++;
      }
    });
    return categoryStats;
  };

  // Manejar creación/edición de tipos (modo simple)
  const handleSaveType = async () => {
    if (!newType.Category || !newType.Name) {
      toast({
        title: "Error",
        description: "La categoría y el nombre son requeridos",
        variant: "destructive",
      });
      return;
    }

    try {
      if (editingType?.TypeID) {
        // Editar tipo existente
        const payload = toRaw(newType);
        const response = await TiposReferenciaAPI.update(editingType.TypeID, payload);
        if (response.status === 'success') {
          toast({
            title: "Éxito",
            description: "Tipo de referencia actualizado correctamente",
          });
        } else {
          throw new Error(response.error?.message || 'Error updating reference type');
        }
      } else {
        // Crear nuevo tipo
        const payload = toRaw(newType);
        const response = await TiposReferenciaAPI.create(payload);
        if (response.status === 'success') {
          toast({
            title: "Éxito",
            description: "Tipo de referencia creado correctamente",
          });
        } else {
          throw new Error(response.error?.message || 'Error creating reference type');
        }
      }

      setIsFormDirty(false);
      setIsDialogOpen(false);
      setEditingType(null);
      resetForm();
      await loadReferenceTypes();
    } catch (error: unknown) {
      logger.error("ReferenceTypes", 'Error saving reference type:', error);
      toast({
        title: "Error",
        description: parseApiError(error).message || "Error al guardar el tipo de referencia",
        variant: "destructive",
      });
    }
  };

  // Manejar inserción múltiple
  const handleBatchSave = async () => {
    if (!newType.Category) {
      toast({
        title: "Error",
        description: "La categoría es requerida",
        variant: "destructive",
      });
      return;
    }

    const validTypes = batchTypes.filter(type => type.Name.trim() !== '');
    if (validTypes.length === 0) {
      toast({
        title: "Error",
        description: "Debe agregar al menos un tipo válido",
        variant: "destructive",
      });
      return;
    }

    try {
      const promises = validTypes.map(type => 
        TiposReferenciaAPI.create(toRaw({
          Category: newType.Category,
          Name: type.Name,
          Description: type.Description,
          IsActive: type.IsActive,
          SortOrder: type.SortOrder ?? 0
        }))
      );

      const results = await Promise.allSettled(promises);
      const successful = results.filter(result => 
        result.status === 'fulfilled' && result.value.status === 'success'
      ).length;
      const failed = results.length - successful;

      if (successful > 0) {
        toast({
          title: "Éxito",
          description: `Se crearon ${successful} tipos de referencia${failed > 0 ? `, ${failed} fallaron` : ''}`,
        });
      }

      if (failed > 0) {
        toast({
          title: "Advertencia",
          description: `${failed} tipos no se pudieron crear`,
          variant: "destructive",
        });
      }

      setIsFormDirty(false);
      setIsDialogOpen(false);
      resetBatchForm();
      await loadReferenceTypes();
    } catch (error: unknown) {
      logger.error("ReferenceTypes", 'Error in batch creation:', error);
      toast({
        title: "Error",
        description: "Error al crear los tipos de referencia",
        variant: "destructive",
      });
    }
  };

  // Manejar eliminación de tipo
  const handleDeleteType = async () => {
    if (!typeToDelete?.TypeID) return;

    try {
      const response = await TiposReferenciaAPI.remove(typeToDelete.TypeID);
      if (response.status === 'success') {
        toast({
          title: "Éxito",
          description: "Tipo de referencia eliminado correctamente",
        });
        setIsDeleteDialogOpen(false);
        setTypeToDelete(null);
        await loadReferenceTypes();
      } else {
        throw new Error(response.error?.message || 'Error deleting reference type');
      }
    } catch (error: unknown) {
      logger.error("ReferenceTypes", 'Error deleting reference type:', error);
      toast({
        title: "Error",
        description: parseApiError(error).message || "Error al eliminar el tipo de referencia",
        variant: "destructive",
      });
    }
  };

  // Abrir diálogo de edición
  const handleEditType = (type: ReferenceType) => {
    setEditingType(type);
    setNewType({ ...type });
    setBatchMode(false);
    setCategoryMode('select');
    setIsDialogOpen(true);
  };

  // Abrir diálogo de eliminación
  const handleDeleteClick = (type: ReferenceType) => {
    setTypeToDelete(type);
    setIsDeleteDialogOpen(true);
  };

  // Resetear formulario simple
  const resetForm = () => {
    setNewType({
      Category: '',
      Name: '',
      Description: '',
      IsActive: true,
      SiiesLabel: '',
      SortOrder: 0
    });
    setCategoryMode('select');
    setBatchMode(false);
  };

  // Resetear formulario de inserción múltiple
  const resetBatchForm = () => {
    setBatchTypes([{ Name: '', Description: '', IsActive: true, SortOrder: 0 }]);
    setNewType({
      Category: '',
      Name: '',
      Description: '',
      IsActive: true
    });
    setCategoryMode('select');
  };

  // Resetear formulario al cerrar diálogo
  const handleDialogClose = () => {
    setIsDialogOpen(false);
    setEditingType(null);
    setBatchMode(false);
    resetForm();
  };

  // Guardia de "salir sin guardar": el clic afuera / Escape / X ahora pasan siempre por
  // handleDialogClose (antes lo saltaban y dejaban editingType/newType con datos de la
  // edición anterior filtrados a la siguiente apertura del diálogo).
  const {
    setIsFormDirty,
    handleOpenChange: guardedDialogOpenChange,
    confirmOpen: unsavedConfirmOpen,
    confirmExit: confirmUnsavedExit,
    closeConfirm: closeUnsavedConfirm,
  } = useUnsavedChangesGuard((open) => {
    if (!open) handleDialogClose();
    else setIsDialogOpen(true);
  });

  // Manejar inserción múltiple
  const addBatchRow = () => {
    setBatchTypes([...batchTypes, { Name: '', Description: '', IsActive: true, SortOrder: 0 }]);
    setIsFormDirty(true);
  };

  const removeBatchRow = (index: number) => {
    if (batchTypes.length > 1) {
      setBatchTypes(batchTypes.filter((_, i) => i !== index));
      setIsFormDirty(true);
    }
  };

  const updateBatchRow = (index: number, field: keyof BatchReferenceType, value: string | boolean | number) => {
    const updated = [...batchTypes];
    updated[index] = { ...updated[index], [field]: value };
    setBatchTypes(updated);
    setIsFormDirty(true);
  };

  // Formatear fecha
  const formatDate = (dateInput?: string | number) => {
    if (dateInput === undefined || dateInput === null || dateInput === '') return 'N/A';
    try {
      const d = typeof dateInput === 'number' ? new Date(dateInput) : new Date(String(dateInput));
      if (isNaN(d.getTime())) return 'Fecha inválida';
      return d.toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'Fecha inválida';
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto p-4 sm:p-6">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <RefreshCw className="mx-auto h-8 w-8 animate-spin mb-4" />
            <p>Cargando tipos de referencia...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground truncate">Gestión de Tipos de Referencia</h1>
          <p className="text-muted-foreground mt-2 text-sm sm:text-base">
            Administre los tipos de referencia y categorías del sistema de recursos humanos
          </p>
        </div>

        <Dialog open={isDialogOpen} onOpenChange={guardedDialogOpenChange}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 w-full sm:w-auto">
              <Plus className="mr-2 h-4 w-4" />
              Nuevo Tipo
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingType ? 'Editar Tipo de Referencia' : 'Crear Tipos de Referencia'}
              </DialogTitle>
              <DialogDescription>
                {editingType
                  ? 'Modifique la información del tipo de referencia'
                  : 'Complete la información para crear tipos de referencia'
                }
              </DialogDescription>
            </DialogHeader>

            {!editingType && (
              <div className="flex space-x-2 border-b pb-4">
                <Button
                  type="button"
                  variant={batchMode ? "outline" : "default"}
                  className="flex-1"
                  onClick={() => { setBatchMode(false); setIsFormDirty(true); }}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Tipo Individual
                </Button>
                <Button
                  type="button"
                  variant={batchMode ? "default" : "outline"}
                  className="flex-1"
                  onClick={() => { setBatchMode(true); setIsFormDirty(true); }}
                >
                  <List className="mr-2 h-4 w-4" />
                  Múltiples Tipos
                </Button>
              </div>
            )}

            <div className="space-y-4">
              {/* Categoría - Compartida para ambos modos */}
              <div className="space-y-2">
                <Label htmlFor="category">Categoría *</Label>
                <Select
                  value={categoryMode === 'select' ? (newType.Category || 'none') : 'custom'}
                  onValueChange={(value) => {
                    if (value === 'custom') {
                      setCategoryMode('custom');
                      setNewType({ ...newType, Category: '' });
                    } else {
                      setCategoryMode('select');
                      setNewType({ ...newType, Category: value === 'none' ? '' : value });
                    }
                    setIsFormDirty(true);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Seleccionar…</SelectItem>
                    {/* Sugeridas */}
                    {COMMON_CATEGORIES.map(category => (
                      <SelectItem key={category} value={category}>
                        {category}
                      </SelectItem>
                    ))}
                    {/* Desde backend */}
                    {categories
                      .filter(cat => !COMMON_CATEGORIES.includes(cat))
                      .map(category => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    <SelectItem value="custom">Personalizada…</SelectItem>
                  </SelectContent>
                </Select>

                {categoryMode === 'custom' && (
                  <>
                    <Input
                      placeholder="Escriba una nueva categoría (se guardará tal cual)"
                      value={newType.Category}
                      onChange={(e) => { setNewType({ ...newType, Category: e.target.value }); setIsFormDirty(true); }}
                      maxLength={DB_FIELD_LIMITS.refTypes.category}
                    />
                    <p className="text-xs text-muted-foreground mt-1">Máximo {DB_FIELD_LIMITS.refTypes.category} caracteres.</p>
                  </>
                )}
              </div>

              {batchMode ? (
                /* Modo inserción múltiple */
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <Label>Tipos a crear ({batchTypes.filter(t => t.Name.trim()).length})</Label>
                    <Button type="button" variant="outline" /* size="sm" */ onClick={addBatchRow}>
                      <Plus className="h-4 w-4 mr-1" />
                      Agregar Fila
                    </Button>
                  </div>
                  
                  <div className="scrollbar-subtle space-y-3 max-h-[min(15rem,60dvh)] overflow-y-auto">
                    {batchTypes.map((batchType, index) => (
                      <div key={index} className="flex gap-2 items-start p-3 border rounded-lg">
                        <div className="flex-1 grid gap-2">
                          <Input
                            placeholder="Nombre del tipo *"
                            value={batchType.Name}
                            onChange={(e) => updateBatchRow(index, 'Name', e.target.value)}
                            maxLength={DB_FIELD_LIMITS.refTypes.name}
                          />
                          <Input
                            placeholder="Descripción (opcional)"
                            value={batchType.Description || ''}
                            onChange={(e) => updateBatchRow(index, 'Description', e.target.value)}
                            maxLength={DB_FIELD_LIMITS.refTypes.description}
                          />
                          <Input
                            type="number"
                            placeholder="Orden / jerarquía (opcional, 0 por defecto)"
                            value={batchType.SortOrder ?? 0}
                            onChange={(e) => updateBatchRow(index, 'SortOrder', Number(e.target.value) || 0)}
                          />
                        </div>
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center space-x-2">
                            <Switch
                              checked={batchType.IsActive}
                              onCheckedChange={(checked) => updateBatchRow(index, 'IsActive', checked)}
                              /* size="sm" */
                            />
                          </div>
                          {batchTypes.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              /* size="sm" */
                              onClick={() => removeBatchRow(index)}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                /* Modo individual */
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Nombre *</Label>
                    <Input
                      id="name"
                      value={newType.Name}
                      onChange={(e) => { setNewType({ ...newType, Name: e.target.value }); setIsFormDirty(true); }}
                      placeholder="Nombre del tipo"
                      maxLength={DB_FIELD_LIMITS.refTypes.name}
                    />
                    <p className="text-xs text-muted-foreground mt-1">Máximo {DB_FIELD_LIMITS.refTypes.name} caracteres.</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="description">Descripción</Label>
                    <Textarea
                      id="description"
                      value={newType.Description || ''}
                      onChange={(e) => { setNewType({ ...newType, Description: e.target.value }); setIsFormDirty(true); }}
                      placeholder="Descripción del tipo de referencia..."
                      rows={3}
                      maxLength={DB_FIELD_LIMITS.refTypes.description}
                    />
                    <p className="text-xs text-muted-foreground mt-1">Máximo {DB_FIELD_LIMITS.refTypes.description} caracteres.</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="siiesLabel">Denominación SIIES (opcional)</Label>
                    <Input
                      id="siiesLabel"
                      value={newType.SiiesLabel || ''}
                      onChange={(e) => { setNewType({ ...newType, SiiesLabel: e.target.value }); setIsFormDirty(true); }}
                      placeholder="Ej: MASCULINO, INDIGENA, FISICA MOTORA..."
                      maxLength={DB_FIELD_LIMITS.refTypes.siiesLabel}
                    />
                    <p className="text-xs text-muted-foreground">
                      Valor exacto exigido por el catálogo SIIES (CACES) cuando este tipo se usa en el
                      reporte SIIES Funcionarios. Dejar vacío si no aplica. Máximo {DB_FIELD_LIMITS.refTypes.siiesLabel} caracteres.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="sortOrder">Orden / jerarquía (opcional)</Label>
                    <Input
                      id="sortOrder"
                      type="number"
                      value={newType.SortOrder ?? 0}
                      onChange={(e) => { setNewType({ ...newType, SortOrder: Number(e.target.value) || 0 }); setIsFormDirty(true); }}
                      placeholder="0"
                    />
                    <p className="text-xs text-muted-foreground">
                      Mayor número = más alto/preferido dentro de esta categoría. Usado por reportes
                      que eligen automáticamente "el valor más alto" (ej. el título de mayor nivel de
                      un profesor). Dejar en 0 si esta categoría no necesita jerarquía.
                    </p>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Switch
                      checked={newType.IsActive}
                      onCheckedChange={(checked) => { setNewType({ ...newType, IsActive: checked }); setIsFormDirty(true); }}
                    />
                    <Label htmlFor="isActive">Tipo activo</Label>
                  </div>

                  {editingType && !newType.IsActive && (
                    <div className="bg-warning/10 p-3 rounded-md flex items-center space-x-2">
                      <AlertCircle className="h-4 w-4 text-warning" />
                      <span className="text-sm text-warning">
                        Desactivar este tipo puede afectar funcionalidades que lo utilicen.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={() => guardedDialogOpenChange(false)} className="w-full sm:w-auto">
                Cancelar
              </Button>
              <Button
                onClick={batchMode ? handleBatchSave : handleSaveType}
                className="w-full sm:w-auto"
              >
                {batchMode ? (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Crear {batchTypes.filter(t => t.Name.trim()).length} Tipos
                  </>
                ) : editingType ? (
                  'Actualizar'
                ) : (
                  'Crear Tipo'
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <UnsavedChangesDialog
          open={unsavedConfirmOpen}
          onClose={closeUnsavedConfirm}
          onConfirmExit={confirmUnsavedExit}
        />
      </div>

      {/* Tarjetas de estadísticas */}
      <div className="grid gap-4 sm:gap-6 grid-cols-2 lg:grid-cols-4">
        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm sm:text-lg flex items-center">
              <Tag className="mr-2 h-4 w-4 sm:h-5 sm:w-5 text-primary" />
              Total Tipos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl sm:text-2xl font-bold text-primary">{stats.totalTypes}</div>
            <p className="text-xs sm:text-sm text-muted-foreground">tipos registrados</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm sm:text-lg flex items-center">
              <Tag className="mr-2 h-4 w-4 sm:h-5 sm:w-5 text-success" />
              Activos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl sm:text-2xl font-bold text-success">{stats.activeTypes}</div>
            <p className="text-xs sm:text-sm text-muted-foreground">tipos en uso</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm sm:text-lg flex items-center">
              <Tag className="mr-2 h-4 w-4 sm:h-5 sm:w-5 text-secondary-foreground" />
              Categorías
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl sm:text-2xl font-bold text-secondary-foreground">{stats.totalCategories}</div>
            <p className="text-xs sm:text-sm text-muted-foreground">categorías diferentes</p>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm sm:text-lg flex items-center">
              <Tag className="mr-2 h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground" />
              Inactivos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-xl sm:text-2xl font-bold text-muted-foreground">{stats.inactiveTypes}</div>
            <p className="text-xs sm:text-sm text-muted-foreground">tipos deshabilitados</p>
          </CardContent>
        </Card>
      </div>

      {/* Pestañas para vista por tabla y por categoría */}
      <Tabs defaultValue="table" className="space-y-4">
        <TabsList className="max-sm:flex max-sm:justify-start grid w-full grid-cols-2">
          <TabsTrigger value="table" className="text-xs sm:text-sm">Vista de Tabla</TabsTrigger>
          <TabsTrigger value="categories" className="text-xs sm:text-sm">Vista por Categorías</TabsTrigger>
        </TabsList>

        <TabsContent value="table">
          {/* Filtros y búsqueda */}
          <Card>
            <CardHeader>
              <div className="flex flex-col space-y-4 sm:space-y-0 sm:flex-row justify-between items-stretch sm:items-center gap-4">
                <div className="flex-1 min-w-0">
                  <CardTitle className="text-lg sm:text-xl">Tipos de Referencia</CardTitle>
                  <CardDescription className="text-sm">
                    Lista de todos los tipos de referencia registrados en el sistema
                  </CardDescription>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:flex-none">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Buscar por categoría, nombre o descripción..."
                      className="pl-8 text-sm"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Select
                      value={filters.category}
                      onValueChange={(value) => setFilters({ ...filters, category: value })}
                    >
                      <SelectTrigger className="w-full sm:w-40 text-sm">
                        <SelectValue placeholder="Categoría" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todas las categorías</SelectItem>
                        {categories.map(category => (
                          <SelectItem key={category} value={category}>
                            {category}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={filters.status}
                      onValueChange={(value) => setFilters({ ...filters, status: value })}
                    >
                      <SelectTrigger className="w-full sm:w-28 text-sm">
                        <SelectValue placeholder="Estado" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos</SelectItem>
                        <SelectItem value="active">Activos</SelectItem>
                        <SelectItem value="inactive">Inactivos</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button variant="outline" size="icon" onClick={loadReferenceTypes} title="Refrescar" className="shrink-0">
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {filteredTypes.length > 0 ? (
                <div className="space-y-3">
                <div className="rounded-md border">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="hidden sm:table-cell">ID</TableHead>
                          <TableHead>Categoría</TableHead>
                          <TableHead>Nombre</TableHead>
                          <TableHead className="hidden md:table-cell">Descripción</TableHead>
                          <TableHead className="hidden xl:table-cell">SIIES</TableHead>
                          <TableHead className="hidden xl:table-cell">Orden</TableHead>
                          <TableHead>Estado</TableHead>
                          <TableHead className="hidden lg:table-cell">Creado</TableHead>
                          <TableHead>Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {tableSlice.visibleItems.map((type) => (
                          <TableRow key={type.TypeID ?? `${type.Category}-${type.Name}`}>
                            <TableCell className="hidden sm:table-cell font-mono text-sm">{type.TypeID ?? '—'}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-xs">{prettyCategory(type.Category) || '—'}</Badge>
                            </TableCell>
                            <TableCell className="font-medium text-sm">{type.Name || '—'}</TableCell>
                            <TableCell className="hidden md:table-cell max-w-xs truncate text-sm">
                              {type.Description || 'Sin descripción'}
                            </TableCell>
                            <TableCell className="hidden xl:table-cell text-sm font-mono">
                              {type.SiiesLabel || '—'}
                            </TableCell>
                            <TableCell className="hidden xl:table-cell text-sm font-mono">
                              {type.SortOrder ?? 0}
                            </TableCell>
                            <TableCell>
                              <Badge variant={type.IsActive ? "default" : "secondary"} className="text-xs">
                                {type.IsActive ? 'Activo' : 'Inactivo'}
                              </Badge>
                            </TableCell>
                            <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                              {formatDate(type.CreatedAt)}
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-1 flex-wrap">
                                <Button
                                  variant="outline"
                                  /* size="sm" */
                                  onClick={() => handleEditType(type)}
                                  className="h-8 w-8 p-0" aria-label="Editar">
                                  <Edit className="h-3 w-3" />
                                </Button>
                                <Button
                                  variant="outline"
                                  /* size="sm" */
                                  onClick={() => handleDeleteClick(type)}
                                  className="h-8 w-8 p-0" aria-label="Eliminar">
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
                <DataPagination
                  infinite={tableSlice.infinite}
                  itemLabel="tipos"
                  page={Math.min(tablePage, tableTotalPages)}
                  totalPages={tableTotalPages}
                  totalCount={filteredTypes.length}
                  pageSize={tablePageSize}
                  hasPreviousPage={tablePage > 1}
                  hasNextPage={tablePage < tableTotalPages}
                  onPageChange={setTablePage}
                  onPageSizeChange={(size) => {
                    setTablePageSize(size);
                    setTablePage(1);
                  }}
                  pageSizeOptions={[10, 20, 50, 100]}
                />
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Tag className="mx-auto h-12 w-12 mb-4 opacity-50" />
                  <p className="text-base sm:text-lg mb-2">No hay tipos de referencia registrados</p>
                  <p className="text-sm">Los tipos aparecerán aquí una vez que se creen</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories">
          {/* Vista agrupada por categorías */}
          <div className="space-y-4">
            <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {categorySlice.visibleItems.map(category => (
                <CategoryCard
                  key={category}
                  category={category}
                  types={typesByCategory.get(category) ?? []}
                  onEdit={(type) => handleEditType(type as ReferenceType)}
                />
              ))}
            </div>
            {categoriesWithTypes.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No hay categorías que coincidan con los filtros.</p>
            ) : (
              <DataPagination
                infinite={categorySlice.infinite}
                itemLabel="categorías"
                page={Math.min(catPage, catTotalPages)}
                totalPages={catTotalPages}
                totalCount={categoriesWithTypes.length}
                pageSize={catPageSize}
                hasPreviousPage={catPage > 1}
                hasNextPage={catPage < catTotalPages}
                onPageChange={setCatPage}
                onPageSizeChange={(size) => {
                  setCatPageSize(size);
                  setCatPage(1);
                }}
                pageSizeOptions={[6, 12, 24, 48]}
              />
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Diálogo de confirmación para eliminar */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="max-w-md sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Confirmar Eliminación</DialogTitle>
            <DialogDescription className="text-sm">
              ¿Está seguro de que desea eliminar el tipo "{typeToDelete?.Name}"
              de la categoría "{prettyCategory(typeToDelete?.Category || '')}"? Esta acción no se puede deshacer
              y podría afectar datos relacionados.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)} className="w-full sm:w-auto">
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteType} className="w-full sm:w-auto">
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}