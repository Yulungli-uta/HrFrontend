// Guardia de estándares de estilo y responsividad.
// Uso: node scripts/check-styles.mjs                 (todo src, resumen por archivo)
//      node scripts/check-styles.mjs --files a.tsx …  (solo esos archivos, con número de línea; lo usa el hook de edición)
// Falla (código 1) si aparece alguno de estos patrones, que rompen el tema UTA o la vista móvil:
//  1. Clases de paleta Tailwind sueltas (bg-green-100, text-blue-600…): usar tokens (bg-success/10, text-primary…).
//  2. Colores hexadecimales o rgb() en archivos .tsx (los datos elegidos por el usuario se declaran en ALLOW).
//  3. TabsList con grid-cols-N sin variante móvil, y TableCell con `flex` directo.
//  4. Botón de solo icono (size icon/iconSm/iconTouch) sin descripción: debe llevar aria-label, title o tooltip (o usar <RowAction>/<ActionIconButton>).
//  5. Responsividad: rejilla de campos sin versión móvil, ancho fijo mayor que un celular, alto fijo grande, fila de 3+ botones sin salto de línea.
// Excepción puntual y justificada: comentario `estilo-ok: <regla> — motivo` en la misma línea o en la anterior.
// Ver src/styles/brand.css (identidad) y src/styles/semantic.css (tokens).
import fs from 'node:fs'; import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../src');
const MOBILE_WIDTH_PX = 360;   // ancho útil de un celular de 390 px menos márgenes
const MAX_FIXED_HEIGHT_PX = 500;
const HUES = 'blue|red|indigo|slate|sky|cyan|gray|green|emerald|amber|yellow|orange|purple|violet|rose|pink|teal|zinc|neutral|stone|lime|fuchsia';
const RULES = [
  { id: 'paleta', re: new RegExp(String.raw`(?<![\w-])(?:bg|text|border|ring|from|to|via|fill|stroke|divide|outline)-(?:${HUES})-\d{2,3}(?![\w-])`, 'g'), msg: 'Clase de paleta suelta: usar tokens semánticos (success, warning, destructive, primary, info, muted, cat-N).' },
  { id: 'hex', re: /#[0-9a-fA-F]{6}\b/g, msg: 'Color hexadecimal: usar var(--token) o una clase semántica.' },
  { id: 'tabs-grid', re: /<TabsList[^>]*className="(?![^"]*max-sm:flex)[^"]*grid-cols-\d/g, msg: 'TabsList con rejilla fija: agregar max-sm:flex max-sm:justify-start.' },
  { id: 'icono-sin-etiqueta', re: /$^/g, msg: 'Botón de solo icono sin descripción: agregar aria-label o usar <RowAction>.' },
  { id: 'cell-flex', re: /<TableCell className="[^"]*\bflex\b/g, msg: 'TableCell con flex: envolver el contenido en un <div>.' },
  { id: 'rejilla-movil', re: /$^/g, msg: 'Campos en columnas sin versión móvil: usar <FormGrid columns={N}> o grid-cols-1 sm:grid-cols-N.' },
  { id: 'ancho-fijo', re: /$^/g, msg: `Ancho fijo mayor a ${MOBILE_WIDTH_PX}px se sale del celular: usar w-[min(Npx,calc(100vw-2rem))], w-full sm:w-[Npx] o sm:max-w-[Npx].` },
  { id: 'alto-fijo', re: /$^/g, msg: `Alto fijo de ${MAX_FIXED_HEIGHT_PX}px o más: usar alto relativo a la pantalla (h-[70dvh], max-h-[60dvh]).` },
  { id: 'botones-sin-salto', re: /$^/g, msg: 'Fila de 3 o más botones con texto sin salto de línea: agregar flex-wrap o usar <ActionBar>.' },
];
const RESPONSIVE = new Set(['rejilla-movil', 'ancho-fijo', 'alto-fijo', 'botones-sin-salto']);
const CLASS_ATTR = /className=(?:"([^"]*)"|\{`([^`]*)`|\{cn\(\s*"([^"]*)")/;
// Incluye campos nativos (<select>, <textarea>, <input> salvo casillas/ocultos/archivo), no solo componentes.
const FIELD = /<(select\b|textarea\b|input\b(?![^>]*type="(?:checkbox|radio|hidden|file)")|Input|Select\b|Textarea|DatePicker|DateInput|FormField|Combobox|SearchableSelect|SearchableEntityPicker|[A-Z]\w*Combobox)\b/g;
const TEXT_BUTTON = /<Button\b(?![^>]*size="icon)/g;

// Devuelve el bloque JSX del elemento que se abre en la línea i (contando div/section/CardContent).
function blockFrom(lines, i) {
  let depth = 0; const out = [];
  for (let j = i; j < Math.min(lines.length, i + 80); j++) {
    const l = lines[j]; out.push(l);
    depth += (l.match(/<(div|section|CardContent)\b(?![^>]*\/>)/g) || []).length - (l.match(/<\/(div|section|CardContent)>/g) || []).length;
    if (depth <= 0) break;
  }
  return out.join('\n');
}

// Reglas de responsividad, línea por línea. Devuelve [{ id, line }].
function responsiveFindings(lines) {
  const out = [];
  lines.forEach((l, i) => {
    for (const m of l.matchAll(/(?<![\w:-])(?:min-)?w-\[(\d+)px\]/g)) {
      if (+m[1] > MOBILE_WIDTH_PX && !/<(table|Table)\b/.test(l)) out.push({ id: 'ancho-fijo', line: i + 1 });
    }
    for (const m of l.matchAll(/(?<![\w:-])h-\[(\d+)px\]/g)) {
      if (+m[1] >= MAX_FIXED_HEIGHT_PX) out.push({ id: 'alto-fijo', line: i + 1 });
    }
    const cm = l.match(CLASS_ATTR); if (!cm) return;
    const cls = cm[1] ?? cm[2] ?? cm[3] ?? '';
    if (/(?<![\w:-])grid-cols-[2-9]\b/.test(cls) && !/(?:sm|md|lg|xl|max-sm|max-md):grid-cols-/.test(cls)) {
      if ((blockFrom(lines, i).match(FIELD) || []).length >= 2) out.push({ id: 'rejilla-movil', line: i + 1 });
    }
    if (/(?<![\w:-])flex(?![\w-])/.test(cls) && /\bgap-/.test(cls) && !/flex-wrap|flex-col|(?<![\w-])grid\b|(?<![\w:-])hidden\b|max-sm:|sm:flex/.test(cls)) {
      if ((blockFrom(lines, i).match(TEXT_BUTTON) || []).length >= 3) out.push({ id: 'botones-sin-salto', line: i + 1 });
    }
  });
  return out;
}

const isWaived = (lines, line, id) => [lines[line - 1], lines[line - 2]].some(l => l && new RegExp(String.raw`estilo-ok:\s*${id}\b`).test(l));
// Excepciones justificadas: archivo -> reglas permitidas.
const ALLOW = {
  'components/templateEditor/TemplatePreviewPanel.tsx': ['hex'], // vista previa de papel: siempre blanco
  'pages/guards/GuardShiftPlanning.tsx': ['hex'],                // colores de grupo elegidos por el usuario
  'pages/guards/GuardRotationGroups.tsx': ['hex'],               // selector de color de grupo
};
function walk(p, acc) {
  for (const f of fs.readdirSync(p)) {
    const q = path.join(p, f);
    if (fs.statSync(q).isDirectory()) { if (f !== 'node_modules' && f !== 'styles') walk(q, acc); }
    else if (q.endsWith('.tsx')) acc.push(q);
  }
  return acc;
}
const BUTTON = /<Button\b((?:[^>"'{}]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})*)>/g;

// Todas las infracciones de un archivo: [{ id, line }].
function checkFile(file) {
  const rel = path.relative(ROOT, file).split(path.sep).join('/');
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  const lineAt = idx => src.slice(0, idx).split('\n').length;
  const hits = [];
  for (const r of RULES) {
    if (RESPONSIVE.has(r.id) || r.id === 'icono-sin-etiqueta') continue;
    for (const m of src.matchAll(r.re)) hits.push({ id: r.id, line: lineAt(m.index) });
  }
  if (!rel.includes('components/ui/')) {
    for (const m of src.matchAll(BUTTON)) {
      if (/size="(icon|iconSm|iconTouch)"/.test(m[1]) && !/aria-label|title=|tooltip=/.test(m[1])) hits.push({ id: 'icono-sin-etiqueta', line: lineAt(m.index) });
    }
    hits.push(...responsiveFindings(lines));
  }
  return { rel, hits: hits.filter(h => !(ALLOW[rel] || []).includes(h.id) && !isWaived(lines, h.line, h.id)) };
}

const argv = process.argv.slice(2);
const filesMode = argv.includes('--files');
const targets = filesMode
  ? argv.filter(a => a !== '--files').map(a => path.resolve(a)).filter(f => f.endsWith('.tsx') && f.startsWith(ROOT) && fs.existsSync(f))
  : walk(ROOT, []);

const results = targets.map(checkFile);
const msgOf = Object.fromEntries(RULES.map(r => [r.id, r.msg]));

if (filesMode) {
  let total = 0;
  for (const { rel, hits } of results) {
    if (!hits.length) continue;
    total += hits.length;
    console.log(`✗ ${rel}`);
    for (const h of hits.sort((a, b) => a.line - b.line)) console.log(`   línea ${h.line} [${h.id}] ${msgOf[h.id]}`);
  }
  if (!total) console.log(`✓ estilos: ${results.length} archivo(s) sin infracciones`);
  process.exit(total ? 1 : 0);
}

const found = {};
for (const { rel, hits } of results) {
  const byRule = {};
  for (const h of hits) (byRule[h.id] ||= []).push(h.line);
  for (const [id, ls] of Object.entries(byRule)) (found[id] ||= []).push(`${rel} (${ls.length}: línea ${ls.slice(0, 5).join(', ')}${ls.length > 5 ? '…' : ''})`);
}
let bad = 0;
for (const r of RULES) {
  const list = found[r.id] || [];
  bad += list.length;
  console.log(`${list.length ? '✗' : '✓'} ${r.id}: ${list.length} archivo(s)`);
  if (list.length) { console.log(`  ${r.msg}`); list.slice(0, 15).forEach(x => console.log('   - ' + x)); }
}
process.exit(bad ? 1 : 0);
