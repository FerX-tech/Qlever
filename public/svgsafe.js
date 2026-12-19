// Limpieza de los SVG que dibuja la IA antes de enseñarlos o descargarlos. Se lee con el analizador de HTML (tolera
// pequeños fallos del dibujo y no ejecuta nada), se queda solo con elementos de dibujo conocidos y se quita todo lo que
// pueda ejecutar código o pedir algo fuera de la página: scripts, manejadores on…, enlaces externos, @import, url() remotas.
const DRAWING = new Set(`svg g defs title desc symbol use path rect circle ellipse line polyline polygon text tspan textpath
lineargradient radialgradient stop pattern clippath mask marker filter style
feblend fecolormatrix fecomponenttransfer fecomposite feconvolvematrix fediffuselighting fedisplacementmap fedistantlight
fedropshadow feflood fefunca fefuncb fefuncg fefuncr fegaussianblur femerge femergenode femorphology feoffset fepointlight
fespecularlighting fespotlight fetile feturbulence`.split(/\s+/));
const MOTION = new Set(['animate', 'animatetransform', 'animatemotion', 'set', 'mpath']);
// Envoltorios sin peligro propio: se quitan pero se conserva lo que llevan dentro.
const UNWRAP = new Set(['a', 'switch']);
const MAX_NODES = 8000;

const LOCAL_REF = /^\s*#[\w.:-]+\s*$/;
const SCRIPTY = /javascript:|vbscript:|data:|expression\s*\(|-moz-binding|behavior\s*:/i;

// Deja en el CSS solo referencias internas: fuera @import y url() que no sean #id. Sin animación, fuera también @keyframes.
function cleanCss(css, animated) {
  let out = css.replace(/@import[^;]*;?/gi, '').replace(/url\(\s*(['"]?)(?!#)[^)]*\)/gi, 'none');
  out = out.replace(/expression\s*\(|-moz-binding|behavior\s*:/gi, '');
  if (!animated) out = out.replace(/@(-webkit-)?keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/gi, '').replace(/(^|[;{\s])animation(-[a-z-]+)?\s*:[^;}]*/gi, '$1');
  return out;
}

function cleanAttributes(node, animated) {
  for (const attr of [...node.attributes]) {
    const name = attr.name.toLowerCase();
    const value = attr.value;
    let keep = !name.startsWith('on') && name !== 'xml:base' && !(name.startsWith('xmlns:') && name !== 'xmlns:xlink');
    if (keep && (name === 'href' || name === 'xlink:href')) keep = LOCAL_REF.test(value);
    else if (keep && name === 'style') {
      node.setAttribute('style', cleanCss(value, animated));
      continue;
    } else if (keep && SCRIPTY.test(value)) keep = false;
    else if (keep && /url\(/i.test(value)) keep = /^\s*url\(\s*['"]?#[\w.:-]+['"]?\s*\)\s*$/i.test(value);
    if (!keep) node.removeAttribute(attr.name);
  }
}

// Una animación que cambia enlaces o manejadores (o que apunta fuera) es una vía clásica para colar código: fuera.
function dangerousMotion(node) {
  const target = (node.getAttribute('attributeName') ?? node.getAttribute('attributename') ?? '').toLowerCase();
  if (/^(href|xlink:href|on)/.test(target) || target === 'style') return true;
  return ['values', 'to', 'from', 'by'].some((name) => SCRIPTY.test(node.getAttribute(name) ?? '') || /url\(/i.test(node.getAttribute(name) ?? ''));
}

function walk(node, animated, budget) {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === 3) continue; // texto
    if (child.nodeType !== 1) {
      child.remove(); // comentarios, instrucciones de proceso…
      continue;
    }
    const name = child.localName.toLowerCase();
    if (--budget.left < 0) {
      child.remove();
      continue;
    }
    if (UNWRAP.has(name)) {
      walk(child, animated, budget);
      child.replaceWith(...child.childNodes);
      continue;
    }
    const allowed = DRAWING.has(name) || (animated && MOTION.has(name) && !dangerousMotion(child));
    if (!allowed) {
      child.remove();
      continue;
    }
    cleanAttributes(child, animated);
    if (name === 'style') {
      child.textContent = cleanCss(child.textContent, animated);
      continue;
    }
    walk(child, animated, budget);
  }
}

// Devuelve el SVG limpio como texto (XML bien formado) o '' si no hay dibujo. `animated`: conserva la animación.
export function sanitizeSvg(text, { animated = false } = {}) {
  if (typeof text !== 'string' || !/<svg[\s>]/i.test(text)) return '';
  const doc = new DOMParser().parseFromString(`<!doctype html><html><body>${text}</body></html>`, 'text/html');
  const svg = doc.querySelector('svg');
  if (!svg) return '';
  cleanAttributes(svg, animated);
  walk(svg, animated, { left: MAX_NODES });
  if (!svg.querySelector('path, rect, circle, ellipse, polygon, polyline, line, text, use')) return '';
  return new XMLSerializer().serializeToString(svg);
}
