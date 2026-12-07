import { useState, useEffect, useRef } from 'react';
import { RowAction } from "@/components/ui/row-action";
import { MapPin, Plus, ChevronRight, ChevronDown, Pencil, Search } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useGuardLocationsTree, useGuardLocationMutations } from '@/hooks/guards/useGuards';
import type { GuardServiceLocationTreeDto, CreateGuardServiceLocationDto, UpdateGuardServiceLocationDto } from '@/types/guards';
import { useQuery } from '@tanstack/react-query';
import { GUARD_KEYS } from '@/hooks/guards/useGuards';
import { GuardServiceLocationsAPI } from '@/lib/api/services/guards';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { UnsavedChangesDialog } from '@/components/ui/UnsavedChangesDialog';

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

type DialogMode = 'create' | 'edit';

interface LocationFormState {
  locationName: string;
  locationCode: string;
  description: string;
  locationTypeId: number;
  requiresCoverage: boolean;
  isAssignable: boolean;
  isActive: boolean;
  parentLocationId?: number;
}

const DEFAULT_FORM: LocationFormState = {
  locationName: '',
  locationCode: '',
  description: '',
  locationTypeId: 1,
  requiresCoverage: false,
  isAssignable: false,
  isActive: true,
};

// Con texto de búsqueda muestra solo los nodos que coinciden (nombre o código) y el camino de
// ancestros hasta ellos; los hijos que no coinciden no se muestran. Sin texto, el filtro de estado
// conserva el subárbol completo del nodo (comportamiento original). `matched` recoge los ids que
// coinciden con la búsqueda para resaltarlos.
function filterLocationTree(
  nodes: GuardServiceLocationTreeDto[],
  term: string,
  statusFilter: 'all' | 'active' | 'inactive',
  matched: Set<number> = new Set()
): GuardServiceLocationTreeDto[] {
  const matchesStatus = (isActive: boolean) => statusFilter === 'all' || (statusFilter === 'active') === isActive;
  const t = term.trim().toLowerCase();
  const nameMatches = (n: GuardServiceLocationTreeDto) =>
    !t || n.locationName.toLowerCase().includes(t) || (n.locationCode ?? '').toLowerCase().includes(t);

  return nodes.reduce<GuardServiceLocationTreeDto[]>((acc, n) => {
    const selfMatches = matchesStatus(n.isActive) && nameMatches(n);
    if (selfMatches && !t) {
      acc.push(n);
      return acc;
    }
    const filteredChildren = filterLocationTree(n.children, term, statusFilter, matched);
    if (selfMatches) matched.add(n.locationId);
    if (selfMatches || filteredChildren.length > 0) acc.push({ ...n, children: filteredChildren });
    return acc;
  }, []);
}

function LocationTreeNode({
  node,
  depth = 0,
  onEdit,
  matchedIds,
}: {
  node: GuardServiceLocationTreeDto;
  depth?: number;
  onEdit: (node: GuardServiceLocationTreeDto) => void;
  matchedIds?: Set<number>;
}) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children.length > 0;

  return (
    <div>
      <div
        className="flex flex-wrap items-center gap-2 py-2 px-3 rounded-md hover:bg-muted/50 group"
        style={{ marginLeft: depth * 16 }}
      >
        <button
          className="w-4 h-4 flex items-center justify-center"
          onClick={() => hasChildren && setExpanded(v => !v)}
        >
          {hasChildren
            ? (expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />)
            : <span className="w-3" />
          }
        </button>
        <MapPin className="h-4 w-4 text-muted-foreground flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <span className={matchedIds?.has(node.locationId) ? 'text-sm font-semibold break-words rounded bg-primary/10 px-1' : 'text-sm font-medium break-words'}>{node.locationName}</span>
          {node.description && (
            <p className="text-xs text-muted-foreground break-words">{node.description}</p>
          )}
        </div>
        {node.locationCode && (
          <span className="text-xs text-muted-foreground font-mono">{node.locationCode}</span>
        )}
        <div className="flex items-center gap-1 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          {node.isAssignable && <Badge variant="outline" className="text-xs">Asignable</Badge>}
          {node.requiresCoverage && <Badge variant="secondary" className="text-xs">Cobertura</Badge>}
          {!node.isActive && <Badge variant="destructive" className="text-xs">Inactivo</Badge>}
          <Button
            variant="ghost" size="icon" className="h-6 w-6 ml-1"
            onClick={e => { e.stopPropagation(); onEdit(node); }} aria-label="Editar">
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      {hasChildren && expanded && (
        <div>
          {node.children.map(child => (
            <LocationTreeNode key={child.locationId} node={child} depth={depth + 1} onEdit={onEdit} matchedIds={matchedIds} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function GuardServiceLocationsPage() {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const { data: resp, isLoading, isFetching, refetch } = useGuardLocationsTree(statusFilter !== 'active');
  const { create, update } = useGuardLocationMutations();

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<DialogMode>('create');
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<LocationFormState>(DEFAULT_FORM);
  const [search, setSearch] = useState('');

  const { setIsFormDirty, handleOpenChange, close, confirmOpen, confirmExit, closeConfirm } =
    useUnsavedChangesGuard(setOpen);

  const tree = resp?.status === 'success' ? resp.data : [];
  const matchedIds = new Set<number>();
  const filteredTree = filterLocationTree(tree, search, statusFilter, matchedIds);

  const { data: detailResp, isFetching: detailLoading } = useQuery({
    queryKey: [...GUARD_KEYS.locationsTree, 'detail', editId],
    queryFn: () => GuardServiceLocationsAPI.getById(editId!),
    // Solo con el diálogo abierto: al reabrir el mismo registro la consulta se vuelve a habilitar
    // y, como staleTime es 0, se pide otra vez el detalle al servidor.
    enabled: open && !!editId && mode === 'edit',
    staleTime: 0,
  });

  // El formulario se llena una sola vez por apertura, con el detalle ya actualizado del servidor,
  // para no pisar lo que el usuario escribe ni mostrar datos en caché desactualizados.
  // `open` está en las dependencias para que se vuelva a llenar al reabrir el MISMO registro
  // (editId no cambia y, sin esto, la descripción quedaba vacía).
  const syncedEditIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (open && mode === 'edit' && editId !== null && !detailLoading && detailResp?.status === 'success'
      && syncedEditIdRef.current !== editId) {
      syncedEditIdRef.current = editId;
      const loc = detailResp.data;
      setForm({
        locationName: loc.locationName,
        locationCode: loc.locationCode ?? '',
        description: loc.description ?? '',
        locationTypeId: loc.locationTypeId ?? 1,
        requiresCoverage: loc.requiresCoverage,
        isAssignable: loc.isAssignable,
        isActive: loc.isActive,
      });
    }
  }, [open, detailResp, detailLoading, mode, editId]);

  const openCreate = () => {
    setForm(DEFAULT_FORM);
    setMode('create');
    setEditId(null);
    setIsFormDirty(false);
    setOpen(true);
  };

  const openEdit = (node: GuardServiceLocationTreeDto) => {
    setForm({
      locationName: node.locationName,
      locationCode: node.locationCode ?? '',
      description: '',
      locationTypeId: 1,
      requiresCoverage: node.requiresCoverage,
      isAssignable: node.isAssignable,
      isActive: node.isActive,
    });
    syncedEditIdRef.current = null;
    setMode('edit');
    setEditId(node.locationId);
    setIsFormDirty(false);
    setOpen(true);
  };

  const handleSubmit = () => {
    if (!form.locationName.trim()) return;
    if (mode === 'create') {
      const dto: CreateGuardServiceLocationDto = {
        locationName: normalizeText(form.locationName),
        locationCode: normalizeText(form.locationCode) || undefined,
        description: normalizeText(form.description) || undefined,
        locationTypeId: form.locationTypeId,
        requiresCoverage: form.requiresCoverage,
        isAssignable: form.isAssignable,
        parentLocationId: form.parentLocationId,
      };
      create.mutate(dto, { onSuccess: (r) => { if (r.status === 'success') close(); } });
    } else if (editId) {
      const dto: UpdateGuardServiceLocationDto = {
        locationName: normalizeText(form.locationName),
        locationCode: normalizeText(form.locationCode) || undefined,
        description: normalizeText(form.description) || undefined,
        locationTypeId: form.locationTypeId,
        requiresCoverage: form.requiresCoverage,
        isAssignable: form.isAssignable,
        isActive: form.isActive,
      };
      update.mutate({ id: editId, dto }, { onSuccess: (r) => { if (r.status === 'success') close(); } });
    }
  };

  const isSaving = create.isPending || update.isPending;

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-3">
          <MapPin className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Ubicaciones de Servicio</h1>
        </div>
        <div className="flex gap-2 flex-wrap">
          <RowAction action="refresh" spinning={isFetching} onClick={() => refetch()} disabled={isFetching} />
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4 mr-2" />
            Nueva ubicación
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Árbol de ubicaciones</CardTitle>
          <div className="flex flex-col sm:flex-row gap-2 mt-2">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Buscar por nombre o código…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <Select value={statusFilter} onValueChange={v => setStatusFilter(v as typeof statusFilter)}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="active">Activos</SelectItem>
                <SelectItem value="inactive">Inactivos</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground py-4">Cargando ubicaciones…</p>
          ) : tree.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">No hay ubicaciones registradas.</p>
          ) : filteredTree.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">Sin resultados para el filtro actual.</p>
          ) : (
            <div className="space-y-1">
              {filteredTree.map(node => (
                <LocationTreeNode key={node.locationId} node={node} onEdit={openEdit} matchedIds={matchedIds} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog crear/editar */}
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{mode === 'create' ? 'Nueva ubicación' : 'Editar ubicación'}</DialogTitle>
            <DialogDescription>
              {mode === 'create'
                ? 'Registra una nueva ubicación de servicio de guardias.'
                : 'Modifica la ubicación de servicio seleccionada.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label>Nombre *</Label>
              <Input
                value={form.locationName}
                onChange={e => { setForm(f => ({ ...f, locationName: e.target.value })); setIsFormDirty(true); }}
                placeholder="Ej: Puerta principal"
              />
            </div>
            <div>
              <Label>Código</Label>
              <Input
                value={form.locationCode}
                onChange={e => { setForm(f => ({ ...f, locationCode: e.target.value })); setIsFormDirty(true); }}
                placeholder="Ej: GATE-001"
              />
            </div>
            <div>
              <Label>Descripción</Label>
              <Input
                value={form.description}
                disabled={mode === 'edit' && detailLoading}
                onChange={e => { setForm(f => ({ ...f, description: e.target.value })); setIsFormDirty(true); }}
                placeholder="Descripción opcional"
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Requiere cobertura</Label>
              <Switch
                checked={form.requiresCoverage}
                onCheckedChange={v => { setForm(f => ({ ...f, requiresCoverage: v })); setIsFormDirty(true); }}
              />
            </div>
            <div className="flex items-center justify-between">
              <Label>Asignable a guardias</Label>
              <Switch
                checked={form.isAssignable}
                onCheckedChange={v => { setForm(f => ({ ...f, isAssignable: v })); setIsFormDirty(true); }}
              />
            </div>
            {mode === 'edit' && (
              <div className="flex items-center justify-between">
                <Label>Activo</Label>
                <Switch
                  checked={form.isActive}
                  onCheckedChange={v => { setForm(f => ({ ...f, isActive: v })); setIsFormDirty(true); }}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={isSaving}>Cancelar</Button>
            <Button
              onClick={handleSubmit}
              disabled={isSaving || !form.locationName.trim() || (mode === 'edit' && detailLoading)}
            >
              {mode === 'edit' && detailLoading ? 'Cargando…' : isSaving ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <UnsavedChangesDialog open={confirmOpen} onClose={closeConfirm} onConfirmExit={confirmExit} />
    </div>
  );
}
