// Limpieza del HTML que sale del Markdown de las respuestas. Lo escribe la IA (y puede venir influido por un archivo
// adjunto), así que solo se deja lo necesario para leer: nada de imágenes ni otras peticiones a otros sitios, estilos,
// formularios ni ids o clases que choquen con los de Qlever. Lo usan los dos adaptadores (servidor y página).
const FORBID_TAGS = ['style', 'link', 'meta', 'base', 'form', 'input', 'button', 'textarea', 'select', 'option', 'img', 'picture', 'source', 'audio', 'video', 'track', 'iframe', 'object', 'embed', 'svg', 'math', 'canvas', 'dialog', 'template'];
const FORBID_ATTR = ['style', 'id', 'name', 'srcset', 'background', 'poster', 'action', 'formaction'];

// Devuelve toHtml(markdown). `parse` convierte Markdown en HTML.
export function makeToHtml(DOMPurify, parse) {
  let active = false; // los ganchos solo actúan aquí, no en otras limpiezas (por ejemplo, la de las imágenes SVG)
  DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
    if (!active || data.attrName !== 'class') return;
    // Solo se conservan las clases `language-…` de los bloques de código: las usan las vistas previas y las actividades.
    const kept = data.attrValue.split(/\s+/).filter((name) => /^language-[\w-]+$/.test(name)).join(' ');
    if (kept) data.attrValue = kept;
    else data.keepAttr = false;
  });
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (!active || node.tagName !== 'A') return;
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  });
  return (markdown) => {
    active = true;
    try {
      return DOMPurify.sanitize(parse(markdown), { FORBID_TAGS, FORBID_ATTR, ALLOW_DATA_ATTR: false });
    } finally {
      active = false;
    }
  };
}
