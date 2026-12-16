// src/components/Sidebar.tsx
import React, { useState, useEffect, useMemo } from "react";
import { Link, useLocation } from "wouter";
import {
  Users, LayoutDashboard, Clock, CalendarCheck, DollarSign, Building2,
  FileText, Settings, Calendar, ClipboardList, UserCog, Timer, LogOut,
  Folder, Bell, ShieldCheck, HardHat, ClipboardCheck, FileCheck,
  FileWarning, FileSignature, FileSearch, FileClock, FileSpreadsheet,
  FilePlus, User, Briefcase, BadgeCheck, Handshake, GraduationCap,
  BookOpen, PenSquare, Clipboard, AlarmClock, CalendarDays, CalendarX,
  CalendarPlus, CalendarSearch, CalendarClock, Cog, Info, HelpCircle,
  MessageSquare, Settings2, Layers, PanelLeftClose, PanelLeftOpen,
  ChevronDown, ChevronRight, Loader2, User2, ChartLine, Search,
  MapPin, Shield, UserCheck, Home, Activity, BarChart2, List,
  Lock, Tag, Archive, UserPlus, Mail,
  Globe, Star, AlertTriangle, CheckCircle, Package, Truck, Wrench,
  Database, Server, Code, Key, RefreshCw, Download, Upload, History,
  Vote, SlidersHorizontal, BarChart3, Presentation,
} from "lucide-react";
import { useAuth } from "@/features/auth";
import { useMenuAccordion } from "@/hooks/useMenuAccordion";
import logoEscudo from "@/assets/brand/uta-escudo-blanco.svg";
import { logger } from "@/lib/logger";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";

const DEBUG = import.meta.env.VITE_DEBUG_AUTH === "true";
const logSidebar = (...args: any[]) => { if (DEBUG) logger.debug("Sidebar", "[SIDEBAR]", ...args); };

/* ─── Tipos ─────────────────────────────────────────────────────────────── */
interface NavNode {
  id: number;
  label: string;
  icon: React.ComponentType<any>;
  path?: string;
  children?: NavNode[];
}
interface NavGroup { id: number; title: string; icon: React.ComponentType<any>; initiallyOpen?: boolean; items: NavNode[]; }
interface NormalizedMenuItem { id: number; parentId: number | null; name: string; url: string | null; icon: string; order: number; }
interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  onLogout?: () => void;
  /** 'drawer' = dentro del panel superpuesto de pantallas pequeñas (ancho completo, sin colapsar). */
  variant?: 'desktop' | 'drawer';
  /** Se invoca al elegir una opción de navegación (el drawer lo usa para cerrarse). */
  onNavigate?: () => void;
  id?: string;
}
interface SidebarFooterProps { collapsed: boolean; userName?: string; userType?: string; onLogout: () => void; }

/* ─── Mapa de íconos ─────────────────────────────────────────────────────── */
const iconMap: Record<string, React.ComponentType<any>> = {
  Dashboard: LayoutDashboard, Users, Clock, CalendarCheck, DollarSign,
  Building2, FileText, Settings, Calendar, ClipboardList, UserCog, Timer,
  LogOut, Bell, ShieldCheck, HardHat, ClipboardCheck, FileCheck, FileWarning,
  FileSignature, FileSearch, FileClock, FileSpreadsheet, FilePlus, User,
  Briefcase, BadgeCheck, Handshake, GraduationCap, BookOpen, PenSquare,
  Clipboard, AlarmClock, CalendarDays, CalendarX, CalendarPlus, CalendarSearch,
  CalendarClock, Cog, Info, HelpCircle, MessageSquare, Settings2, Layers,
  ChartLine, Folder,
  Search, MapPin, Shield, UserCheck, Home, Activity, BarChart2, List,
  Lock, Tag, Archive, UserPlus, Mail, Globe, Star, AlertTriangle,
  CheckCircle, Package, Truck, Wrench, Database, Server, Code, Key,
  RefreshCw, Download, Upload, History,
  Vote, SlidersHorizontal, BarChart3, Presentation,
};

/* ─── Helper: construir subnodos recursivamente ──────────────────────────── */
function buildSubNodes(parentId: number, all: NormalizedMenuItem[]): NavNode[] {
  return all
    .filter(m => m.parentId === parentId)
    .sort((a, b) => a.order - b.order)
    .map(m => {
      const children = buildSubNodes(m.id, all);
      const node: NavNode = { id: m.id, label: m.name, icon: iconMap[m.icon] || Folder };
      if (m.url) node.path = m.url;
      if (children.length) node.children = children;
      return node;
    })
    .filter(n => n.path !== undefined || (n.children && n.children.length > 0));
}

/* ─── Helper: recolectar todos los `path` del árbol (recursivo) ──────────── */
function collectPaths(nodes: NavNode[]): string[] {
  const paths: string[] = [];
  for (const n of nodes) {
    if (n.path) paths.push(n.path);
    if (n.children) paths.push(...collectPaths(n.children));
  }
  return paths;
}

/* ─── Helper: ids de ramas (no-hoja) cuyo subárbol contiene la ruta activa ── */
function collectActiveBranchIds(nodes: NavNode[], currentPath: string, normalize: (p: string) => string): number[] {
  const ids: number[] = [];
  for (const n of nodes) {
    const hasChildren = !!n.children && n.children.length > 0;
    if (!hasChildren) continue;

    const childIds = collectActiveBranchIds(n.children!, currentPath, normalize);
    const ownMatches = n.path
      ? (() => {
          const p = normalize(n.path!);
          return p === currentPath || (p !== "/" && currentPath.startsWith(p + "/"));
        })()
      : false;
    const descendantMatches = collectPaths(n.children!).some(cp => {
      const p = normalize(cp);
      return p === currentPath || (p !== "/" && currentPath.startsWith(p + "/"));
    });

    if (ownMatches || descendantMatches) ids.push(n.id, ...childIds);
  }
  return ids;
}

/* ─── Helper: filtrar nodos recursivamente ───────────────────────────────── */
function filterNodes(nodes: NavNode[], term: string): NavNode[] {
  return nodes
    .map(node => {
      const selfMatches = node.label.toLowerCase().includes(term);
      if (!node.children || node.children.length === 0) {
        return selfMatches ? node : null;
      }
      const filteredChildren = filterNodes(node.children, term);
      if (!selfMatches && filteredChildren.length === 0) return null;
      return { ...node, children: selfMatches ? node.children : filteredChildren };
    })
    .filter((n): n is NavNode => n !== null);
}

/* ─── Subcomponente: Footer del sidebar ─────────────────────────────────── */
const SidebarFooter: React.FC<SidebarFooterProps> = ({ collapsed, userName, userType, onLogout }) => (
  <div className="sidebar-footer mt-auto shrink-0">
    <div className="flex items-center gap-2 min-w-0 flex-1">
      <div className="shrink-0 w-7 h-7 rounded-full bg-sidebar-accent flex items-center justify-center">
        <User2 className="h-3.5 w-3.5 text-sidebar-accent-foreground" />
      </div>
      {!collapsed && (
        <div className="flex flex-col min-w-0">
          <span className="text-xs font-semibold text-sidebar-foreground truncate leading-tight">
            {userName || "Usuario"}
          </span>
          <span className="text-xs text-sidebar-foreground/60 truncate leading-tight">
            {userType === "AzureAD" ? "Cuenta institucional" : "Usuario local"}
          </span>
        </div>
      )}
    </div>
    <button
      onClick={onLogout}
      title="Cerrar sesión"
      aria-label="Cerrar sesión"
      className="shrink-0 p-1.5 rounded-lg text-sidebar-foreground/60
                 hover:bg-destructive/15 hover:text-destructive
                 transition-all duration-200 focus-visible:outline-none
                 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <LogOut className="h-4 w-4" />
    </button>
  </div>
);

/* ─── Subcomponente: Cabecera del sidebar ───────────────────────────────── */
interface SidebarHeaderProps { collapsed: boolean; onToggle: () => void; hideToggle?: boolean; }
const SidebarHeader: React.FC<SidebarHeaderProps> = ({ collapsed, onToggle, hideToggle }) => collapsed && !hideToggle ? (
  <div className="uta-band shrink-0 border-b border-sidebar-border h-14 flex items-center justify-center">
    <button
      onClick={onToggle}
      title="Expandir menú"
      aria-label="Expandir menú"
      className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <img src={logoEscudo} alt="" className="h-9 w-9 object-contain" />
    </button>
  </div>
) : (
  <div className="uta-band shrink-0 border-b border-sidebar-border px-3 h-14 flex items-center">
    <div className="flex w-full items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0 overflow-hidden">
        {/* Escudo oficial en blanco sobre la banda institucional + nombre legible. */}
        <img src={logoEscudo} alt="Universidad Técnica de Ambato" className="h-10 w-10 shrink-0 object-contain" />
        {!collapsed && (
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-bold text-sidebar-primary leading-tight truncate">Universidad Técnica</span>
            <span className="text-xs font-bold text-sidebar-primary leading-tight truncate">de Ambato</span>
            <span className="text-xs text-sidebar-foreground/70 leading-tight truncate mt-0.5">Sistema de RRHH</span>
          </div>
        )}
      </div>
      {!hideToggle && <button
        onClick={onToggle}
        title={collapsed ? "Expandir menú" : "Colapsar menú"}
        aria-label={collapsed ? "Expandir menú" : "Colapsar menú"}
        className="shrink-0 flex items-center justify-center w-7 h-7 rounded-lg
                   text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground
                   transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
      </button>}
    </div>
  </div>
);

/** Contenido plegado: `inert` lo saca del orden de tabulación y de los lectores de pantalla mientras está cerrado. */
const inertWhenClosed = (isOpen: boolean): Record<string, unknown> => (isOpen ? {} : { inert: "" });

/* ─── Subcomponente: Nodo recursivo ──────────────────────────────────────── */
interface NavNodeItemProps {
  node: NavNode;
  depth: number;
  collapsed: boolean;
  openNodes: Record<string, boolean>;
  onToggle: (key: string) => void;
  isActivePath: (path: string) => boolean;
  onNavigate?: () => void;
  /** Con búsqueda activa se muestran abiertos los submenús para ver todos los resultados. */
  forceOpen?: boolean;
}

const NavNodeItem: React.FC<NavNodeItemProps> = ({
  node, depth, collapsed, openNodes, onToggle, isActivePath, onNavigate, forceOpen,
}) => {
  const isLeaf = !node.children || node.children.length === 0;
  const Icon = node.icon;

  if (isLeaf && node.path) {
    const active = isActivePath(node.path);
    return (
      <Tooltip delayDuration={400}>
        <TooltipTrigger asChild>
          <Link
            href={node.path}
            onClick={onNavigate}
            className={`sidebar-item group relative ${active ? "sidebar-item-active font-semibold" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {!collapsed && <span className="min-w-0 break-words text-xs leading-snug">{node.label}</span>}
          </Link>
        </TooltipTrigger>
        <TooltipContent side="right">{node.label}</TooltipContent>
      </Tooltip>
    );
  }

  const key = node.id.toString();
  const isOpen = !!forceOpen || (openNodes[key] ?? false);

  return (
    <div>
      <Tooltip delayDuration={400}>
        <TooltipTrigger asChild>
          <button
            onClick={() => onToggle(key)}
            aria-expanded={isOpen}
            className="sidebar-item w-full justify-between"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && <span className="min-w-0 break-words text-left text-xs leading-snug">{node.label}</span>}
            </span>
            {!collapsed && (
              <span
                className="shrink-0 transition-transform duration-200"
                style={{ transform: isOpen ? "rotate(0deg)" : "rotate(-90deg)" }}
              >
                <ChevronDown className="h-3 w-3" />
              </span>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">{node.label}</TooltipContent>
      </Tooltip>
      {node.children && (
        <div className="sidebar-collapse" data-open={isOpen}>
          <div className="sidebar-collapse-inner" {...inertWhenClosed(isOpen)}>
            <div className="sidebar-children ml-2 mt-0.5 mb-0.5 space-y-0.5 border-l-2 border-sidebar-border pl-2">
              {node.children.map(child => (
                <NavNodeItem
                  key={child.id}
                  node={child}
                  depth={depth + 1}
                  collapsed={collapsed}
                  openNodes={openNodes}
                  onToggle={onToggle}
                  isActivePath={isActivePath}
                  onNavigate={onNavigate}
                  forceOpen={forceOpen}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ─── Componente principal ───────────────────────────────────────────────── */
const Sidebar: React.FC<SidebarProps> = ({ collapsed, onToggle, onLogout, variant = 'desktop', onNavigate, id }) => {
  const [location] = useLocation();
  const [navGroups, setNavGroups]   = useState<NavGroup[]>([]);
  const [openNodes, setOpenNodes]   = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState("");
  const [accordion] = useMenuAccordion();
  const searching = searchTerm.trim().length > 0;
  const { user, isAuthenticated, isLoading } = useAuth();

  const normalizeMenuItem = (item: any): NormalizedMenuItem => ({
    id:       item.menuItemId ?? item.id,
    parentId: item.parentId === undefined || item.parentId === null ? null : item.parentId,
    name:     item.menuItemName ?? item.name ?? "",
    url:      item.url ?? null,
    icon:     item.icon ?? "Folder",
    order:    item.order ?? 0,
  });

  /* ── Construcción del árbol de navegación ── */
  useEffect(() => {
    if (!user || typeof (user as any).menuItems === "undefined") {
      setNavGroups([]);
      return;
    }

    const rawItems: any[] = (user.menuItems || []) as any[];
    if (!rawItems.length) { setNavGroups([]); return; }

    const normalized = rawItems.map(normalizeMenuItem);
    const roots = normalized
      .filter(m => m.parentId === null || m.parentId === 0)
      .sort((a, b) => a.order - b.order);

    // Al cargar el menú, todos los grupos inician colapsados salvo el que contiene
    // la página actual (para no perder el contexto de "dónde estoy" si se entra
    // directo o se recarga en una pantalla anidada). El resto se abre solo al clic.
    const normalizePathForMatch = (p: string) => {
      const t = (p || "/").replace(/\/+$/, "");
      return t === "" ? "/" : t;
    };
    const currentPath = normalizePathForMatch(location);

    const groups: NavGroup[] = roots
      .map(root => {
        const IconComponent = iconMap[root.icon] || Folder;
        const items = buildSubNodes(root.id, normalized);
        const groupPaths = collectPaths(items).map(normalizePathForMatch);
        const containsActive = groupPaths.some(p =>
          p === currentPath || (p !== "/" && currentPath.startsWith(p + "/"))
        );
        return { id: root.id, title: root.name, icon: IconComponent, initiallyOpen: containsActive, items };
      })
      .filter(g => g.items.length > 0);

    DEBUG && logSidebar("NavGroups finales", groups);
    setNavGroups(groups);

    const initial: Record<string, boolean> = {};
    groups.forEach(g => {
      initial[g.id.toString()] = g.initiallyOpen || false;
      if (g.initiallyOpen) {
        collectActiveBranchIds(g.items, currentPath, normalizePathForMatch)
          .forEach(id => { initial[id.toString()] = true; });
      }
    });
    setOpenNodes(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `location` se toma
    // deliberadamente solo al cargar el menú (mount), no en cada navegación, para
    // no resetear los grupos que el usuario ya abrió/cerró manualmente.
  }, [user]);

  const toggleNode = (key: string) =>
    setOpenNodes(prev => ({ ...prev, [key]: !prev[key] }));

  /** Módulos (primer nivel): con acordeón, abrir uno cierra los demás. Con búsqueda activa no se aplica. */
  const toggleGroup = (key: string) =>
    setOpenNodes(prev => {
      if (!accordion || searching) return { ...prev, [key]: !prev[key] };
      const next = { ...prev };
      navGroups.forEach(g => { next[g.id.toString()] = false; });
      next[key] = !prev[key];
      return next;
    });

  /* ── Detección de ruta activa ── */
  const normalizePath = (p: string) => {
    const t = (p || "/").replace(/\/+$/, "");
    return t === "" ? "/" : t;
  };
  const allMenuPaths = useMemo(() => {
    const all: string[] = [];
    navGroups.forEach(g => all.push(...collectPaths(g.items)));
    return new Set(all.map(normalizePath));
  }, [navGroups]);

  const isActivePath = (path: string) => {
    const current = normalizePath(location);
    const target  = normalizePath(path);
    if (target === "/") return current === "/";
    if (current === target) return true;
    const depth = target.split("/").filter(Boolean).length;
    if (depth >= 2 && current.startsWith(target + "/")) {
      // El fallback de "hijo implícito" (ej. /signatures/processes/123, una vista de
      // detalle que no es su propio ítem de menú) mantiene resaltado al padre. Pero si
      // la ruta actual SÍ es la ruta exacta de OTRO ítem del menú (ej.
      // /signatures/processes/all = "Todos los procesos", hermano de
      // /signatures/processes = "Procesos enviados"), ese otro ítem ya matchea por
      // igualdad exacta arriba — no se debe resaltar también este por compartir prefijo.
      return !allMenuPaths.has(current);
    }
    return false;
  };

  /* ── Acordeón: al cambiar de ruta queda abierto solo el módulo que la contiene ── */
  useEffect(() => {
    if (!accordion || searching || navGroups.length === 0) return;
    const current = normalizePath(location);
    const owner = navGroups.find(g => collectPaths(g.items).some(p => isActivePath(p)));
    if (!owner) return;
    setOpenNodes(prev => {
      const next = { ...prev };
      navGroups.forEach(g => { next[g.id.toString()] = g.id === owner.id; });
      collectActiveBranchIds(owner.items, current, normalizePath).forEach(id => { next[id.toString()] = true; });
      const unchanged = navGroups.every(g => !!prev[g.id.toString()] === !!next[g.id.toString()]);
      return unchanged ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se reacciona solo a la ruta y al menú, no a cada apertura manual
  }, [location, navGroups, accordion]);

  /* ── Filtro de búsqueda ── */
  const filteredNavGroups = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return navGroups;
    return navGroups
      .map(group => {
        const groupMatches  = group.title.toLowerCase().includes(term);
        const filteredItems = filterNodes(group.items, term);
        if (!groupMatches && filteredItems.length === 0) return null;
        return { ...group, items: groupMatches ? group.items : filteredItems };
      })
      .filter((g): g is NavGroup => g !== null);
  }, [navGroups, searchTerm]);

  const handleLogout = () => { if (onLogout) onLogout(); };
  const currentUserName = user?.displayName || user?.email || "Usuario";

  const isDrawer = variant === 'drawer';
  const asideClass = isDrawer
    ? "w-full h-full flex flex-col sidebar-base"
    : `${collapsed ? "w-16" : "w-60"} h-screen flex flex-col
    sidebar-base shadow-lg transition-all duration-300 ease-in-out shrink-0`;

  /* ── Estado: cargando ── */
  if (isLoading || (isAuthenticated && user && typeof (user as any).menuItems === "undefined")) {
    return (
      <aside id={id} className={asideClass}>
        <SidebarHeader collapsed={collapsed} onToggle={onToggle} hideToggle={isDrawer} />
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-sidebar-primary" />
          {!collapsed && (
            <span className="ml-2 text-xs text-sidebar-foreground/60 animate-pulse">
              Cargando menú…
            </span>
          )}
        </div>
      </aside>
    );
  }

  /* ── Estado: sin menús asignados ── */
  if (isAuthenticated && navGroups.length === 0) {
    return (
      <aside id={id} className={asideClass}>
        <SidebarHeader collapsed={collapsed} onToggle={onToggle} hideToggle={isDrawer} />
        <div className="flex-1 flex flex-col items-center justify-center px-4 text-center gap-2">
          <div className="w-10 h-10 rounded-full bg-sidebar-accent flex items-center justify-center">
            <Folder className="h-5 w-5 text-sidebar-accent-foreground" />
          </div>
          {!collapsed && (
            <>
              <p className="text-xs font-semibold text-sidebar-foreground">Sin opciones de menú</p>
              <p className="text-xs text-sidebar-foreground/50 leading-relaxed">
                Contacta al administrador para asignar tus permisos.
              </p>
            </>
          )}
        </div>
        <SidebarFooter
          collapsed={collapsed}
          userName={user?.displayName || user?.email}
          userType={user?.userType}
          onLogout={handleLogout}
        />
      </aside>
    );
  }

  /* ── Render principal ── */
  return (
    <aside id={id} className={asideClass}>

      {/* ── Cabecera ── */}
      <SidebarHeader collapsed={collapsed} onToggle={onToggle} hideToggle={isDrawer} />

      {/* ── Búsqueda (solo expandido) ── */}
      {!collapsed && (
        <div className="shrink-0 border-b border-sidebar-border px-3 pb-2 pt-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar en el menú..."
              className="
                w-full rounded-xl border border-border
                bg-background
                py-2 pl-10 pr-3
                text-sm text-foreground
                placeholder:text-muted-foreground
                shadow-sm
                outline-none
                transition-all duration-200
                hover:bg-muted/40
                focus:border-primary/50
                focus:ring-2 focus:ring-primary/20
               
               
               
               
               
              "
            />
          </div>
        </div>
      )}

      {/* ── Navegación con scroll ── */}
      <nav className="scrollbar-subtle scrollbar-autohide flex-1 min-h-0 overflow-y-auto py-2 px-2 space-y-0.5" aria-label="Menú principal">
        {filteredNavGroups.map(group => {
          const groupKey = group.id.toString();
          const isOpen   = searching || (openNodes[groupKey] ?? group.initiallyOpen ?? false);
          const GroupIcon = group.icon || Folder;
          const groupHasActive = !isOpen && collectPaths(group.items).some(p => isActivePath(p));

          return (
            <div key={groupKey}>
              {/* ── Encabezado de grupo (nivel 1) ── */}
              <button
                onClick={() => toggleGroup(groupKey)}
                aria-expanded={isOpen}
                className={`sidebar-group-header w-full mb-0.5 ${isOpen ? "sidebar-group-header-open" : ""} ${groupHasActive ? "sidebar-group-has-active" : ""}`}
              >
                <span className="flex items-center gap-2 min-w-0 text-left">
                  <GroupIcon className="h-4 w-4 shrink-0" />
                  {!collapsed && (
                    <span className="min-w-0 break-words text-left text-xs font-semibold uppercase leading-snug tracking-wide">
                      {group.title}
                    </span>
                  )}
                </span>
                {!collapsed && (
                  <span
                    className="shrink-0 transition-transform duration-200"
                    style={{ transform: isOpen ? "rotate(0deg)" : "rotate(-90deg)" }}
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>

              {/* ── Nodos hijos (n niveles), con transición de altura ── */}
              <div className="sidebar-collapse" data-open={isOpen}>
                <div className="sidebar-collapse-inner" {...inertWhenClosed(isOpen)}>
                  <div className="sidebar-children ml-2 mb-1 space-y-0.5 border-l-2 border-sidebar-border pl-2">
                    {group.items.map(node => (
                      <NavNodeItem
                        key={node.id}
                        node={node}
                        depth={1}
                        collapsed={collapsed}
                        openNodes={openNodes}
                        onToggle={toggleNode}
                        isActivePath={isActivePath}
                        onNavigate={onNavigate}
                        forceOpen={searching}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* ── Sin resultados de búsqueda ── */}
        {!collapsed && searchTerm.trim() && filteredNavGroups.length === 0 && (
          <div className="flex flex-col items-center py-6 gap-2 text-center px-2">
            <Search className="h-5 w-5 text-sidebar-foreground/30" />
            <p className="text-xs text-sidebar-foreground/50 leading-relaxed">
              Sin resultados para <strong>"{searchTerm.trim()}"</strong>
            </p>
          </div>
        )}
      </nav>

      {/* ── Footer ── */}
      <SidebarFooter
        collapsed={collapsed}
        userName={currentUserName}
        userType={user?.userType}
        onLogout={handleLogout}
      />
    </aside>
  );
};

export default Sidebar;
