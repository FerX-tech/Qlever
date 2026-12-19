// Dirección de arte de las imágenes de Qlever. La usan el servidor y la página, así que aquí no hay nada del navegador:
// qué estilos, formatos y paletas existen, cómo se valida una petición y qué indicaciones recibe la IA para dibujar.
import { PLANS, getPlan } from './plans.js';

export const MAX_IMAGE_PROMPT = 2000;
export const MAX_IMAGE_INSTRUCTION = 300;
export const MAX_SOURCE_SVG = 150_000;

// `art`: lo que cada estilo añade a la dirección de arte común. Son estilos que el dibujo en SVG resuelve bien.
export const STYLES = [
  { id: 'auto', label: 'Automático', art: 'Elige tú el estilo que mejor sirva a la escena: por defecto, una ilustración editorial moderna, con formas limpias, degradados suaves y luz cálida.' },
  { id: 'flat', label: 'Ilustración plana', art: 'Ilustración plana editorial: formas geométricas limpias, colores sólidos con como mucho un degradado muy sutil por forma, sombras como formas planas de un tono más oscuro, sin contornos y con mucho aire.' },
  { id: 'watercolor', label: 'Acuarela', art: 'Acuarela: manchas translúcidas superpuestas (fill-opacity 0.35–0.7) con bordes irregulares hechos con feTurbulence + feDisplacementMap, veladuras que se mezclan, granulado de papel con una textura feTurbulence muy suave y algún detalle a tinta fina.' },
  { id: '3d', label: '3D suave', art: '3D suave estilo arcilla: volúmenes redondeados con degradados radiales que modelan luz y sombra, brillos especulares pequeños, sombras de contacto difuminadas con feGaussianBlur y colores pastel algo saturados, como un render amable.' },
  { id: 'pixel', label: 'Pixel art', art: 'Pixel art: todo construido con <rect> alineados a una rejilla de píxeles grandes (de 16 a 32 unidades), sin curvas ni degradados, paleta reducida de 8 a 12 colores, con sombreado por bandas y contornos de un píxel; usa shape-rendering="crispEdges".' },
  { id: 'line', label: 'Dibujo a línea', art: 'Dibujo a línea: trazos de tinta con stroke y fill="none", grosor coherente (con algo de variación para jerarquía), stroke-linecap y stroke-linejoin redondeados, fondo claro liso y como mucho un color de acento en pocas zonas.' },
  { id: 'retro', label: 'Póster retro', art: 'Póster retro de los años 60–70: composición gráfica y simétrica, sol o círculo grande, bandas de color, siluetas simplificadas, colores apagados cálidos (mostaza, teja, crema, verde oliva) y una textura de impresión con grano.' },
  { id: 'neon', label: 'Neón', art: 'Neón: fondo muy oscuro (azul noche o morado casi negro), siluetas dibujadas con trazos luminosos de colores saturados (magenta, cian, lima) con resplandor hecho con feGaussianBlur + feMerge, reflejos y halos sutiles.' },
  { id: 'papercut', label: 'Papel recortado', art: 'Papel recortado: capas de papel apiladas de detrás hacia delante, cada capa una forma orgánica de color liso con una sombra proyectada suave (feDropShadow) que da profundidad, bordes limpios y ligera textura de papel.' },
  { id: 'isometric', label: 'Isométrico', art: 'Isométrico: escena en perspectiva isométrica (ejes a 30°), objetos y edificios como bloques con tres caras iluminadas de forma distinta (cara superior la más clara), sobre una plataforma o isla flotante, con detalles pequeños y limpios.' },
  { id: 'sticker', label: 'Pegatina', art: 'Pegatina: un único sujeto simpático y expresivo, con contorno de color oscuro y un borde blanco grueso alrededor de toda la silueta, sombra suave debajo, colores vivos y planos con brillos sencillos.' },
  { id: 'photo', label: 'Foto realista', art: 'Ilustración casi fotográfica: luz natural y dirección de la luz clara, degradados suaves y muchos tonos intermedios para modelar volúmenes, sombras difuminadas con feGaussianBlur, profundidad de campo (el fondo más suave y desenfocado) y detalle cuidado en el sujeto principal.' },
  { id: 'logo', label: 'Logotipo', art: 'Logotipo: una marca simple, memorable y escalable, centrada y con mucho espacio alrededor; geometría precisa, uno a tres colores, que funcione en pequeño. Solo incluye texto si se pide un nombre, en una tipografía sans-serif limpia bajo el símbolo.' },
];

export const FORMATS = [
  { id: '1:1', label: 'Cuadrado', w: 1024, h: 1024 },
  { id: '4:3', label: 'Horizontal', w: 1024, h: 768 },
  { id: '16:9', label: 'Panorámico', w: 1024, h: 576 },
  { id: '3:4', label: 'Vertical', w: 768, h: 1024 },
  { id: '9:16', label: 'Historia', w: 576, h: 1024 },
];

export const PALETTES = [
  { id: 'auto', label: 'Automática', colors: [], art: '' },
  { id: 'warm', label: 'Cálida', colors: ['#f6c453', '#f08a4b', '#d6453d', '#7a2e3a'], art: 'Paleta cálida: ámbar, naranja, coral, rojo teja y granate, con sombras en violeta oscuro.' },
  { id: 'cool', label: 'Fría', colors: ['#bfe3f2', '#5fb4d9', '#2f6fb3', '#2a2f6b'], art: 'Paleta fría: azules, turquesas, verdes azulados y violeta, con luces casi blancas.' },
  { id: 'pastel', label: 'Pastel', colors: ['#fbd3e0', '#cbe7d4', '#cfd8f7', '#fbe6b8'], art: 'Paleta pastel: rosa, menta, lavanda, melocotón y crema, poco contraste y luz suave.' },
  { id: 'vivid', label: 'Vibrante', colors: ['#ff3d7f', '#ffb000', '#00c2a8', '#5b3cff'], art: 'Paleta vibrante: colores muy saturados y complementarios con contraste alto.' },
  { id: 'mono', label: 'Monocromo', colors: ['#f2f2f2', '#a8a8a8', '#5c5c5c', '#1e1e1e'], art: 'Monocromo: una sola gama de grises (o de un único tono) del blanco al casi negro, con el contraste para jerarquizar.' },
];

export const MODES = ['create', 'variation', 'edit', 'animate'];

/* ---------- Imágenes en alta definición (servidor): el estilo descrito para un modelo que pinta, no que dibuja SVG ---------- */

const LOOKS = {
  auto: 'modern editorial illustration or photo, whichever suits the scene best, warm light, clean composition',
  flat: 'flat vector-style editorial illustration, clean geometric shapes, solid colours, no outlines, lots of negative space',
  watercolor: 'watercolour painting on textured paper, translucent layered washes, soft bleeding edges, fine ink details',
  '3d': 'soft 3D clay render, rounded shapes, gentle studio lighting, soft contact shadows, slightly saturated pastel colours',
  pixel: 'pixel art, large visible pixels, limited 8–12 colour palette, banded shading, crisp edges, no blur',
  line: 'clean ink line drawing on a plain light background, consistent stroke weight, at most one accent colour',
  retro: '1960s–70s retro poster, big sun or circle, bands of colour, simplified silhouettes, muted warm colours, printed grain',
  neon: 'neon art on a very dark background, glowing saturated magenta, cyan and lime outlines, soft halos and reflections',
  papercut: 'layered paper-cut art, stacked coloured paper layers with soft drop shadows, subtle paper texture',
  isometric: 'isometric 3D scene at 30° angles, floating island or platform, small clean details, three-tone shaded faces',
  sticker: 'cute die-cut sticker, single expressive subject, thick white border around the silhouette, vivid flat colours, soft shadow',
  photo: 'photorealistic photograph, natural light, realistic textures and materials, shallow depth of field, high detail',
  logo: 'simple memorable logo mark, centred with generous empty space, precise geometry, one to three colours, flat, no mockup',
};
const SHAPES = { '1:1': 'square 1:1', '4:3': 'landscape 4:3', '16:9': 'wide landscape 16:9', '3:4': 'portrait 3:4', '9:16': 'tall portrait 9:16 (phone story)' };

// Indicación para el modelo que pinta. Lo que pide la persona va tal cual (en su idioma): el modelo lo entiende.
export function paintPrompt(request) {
  const palette = getPalette(request.palette);
  const lines = [
    `Create one finished, high-quality image. Subject (keep every detail the person asked for): ${request.prompt}`,
  ];
  if (request.mode === 'edit' && request.instruction) lines.push(`Same scene and subject as before, with this change: ${request.instruction}`);
  lines.push(`Style: ${LOOKS[request.style] ?? LOOKS.auto}.`);
  if (palette.colors.length) lines.push(`Colour palette: ${palette.label.toLowerCase()} (${palette.colors.join(', ')}).`);
  lines.push(`Format: ${SHAPES[request.format] ?? SHAPES['1:1']}; fill the whole frame, no borders.`);
  if (request.mode === 'variation') lines.push(`This is alternative version number ${request.variant + 1}: change the composition, viewpoint and details while keeping the subject and style.`);
  lines.push('Do not add text, captions, watermarks or signatures unless the subject asks for specific words; if it does, spell them exactly.');
  return lines.join('\n');
}

// ¿Se puede pintar en alta definición? Las animadas y las de fondo transparente siguen siendo dibujos (SVG), y una foto
// de referencia se redibuja como ilustración.
export const paintable = (request) => !request.animated && !request.transparent && !request.reference
  && (request.mode === 'create' || request.mode === 'variation' || (request.mode === 'edit' && request.sourceKind === 'raster'));

const pick = (list, id) => list.find((item) => item.id === id) ?? list[0];
export const getStyle = (id) => pick(STYLES, id);
export const getFormat = (id) => pick(FORMATS, id);
export const getPalette = (id) => pick(PALETTES, id);

// Comprueba y completa una petición de imagen (la misma regla en el servidor y en la página).
// Devuelve { error } o la petición limpia: { prompt, style, format, palette, enhance, transparent, animated, mode, … }.
const REFERENCE_URL = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const MAX_REFERENCE = 6_000_000;
const REFERENCE = 'La persona adjunta una FOTO DE REFERENCIA. Úsala como modelo: conserva sus sujetos, su composición, sus colores dominantes y los rasgos que la hacen reconocible, y redibújala por completo con formas vectoriales en el estilo pedido (no copies la foto píxel a píxel ni la incrustes). Si la descripción pide cambios, aplícalos sobre la foto.';

// Contenido del mensaje para el modelo: texto, y la foto de referencia si la hay (formato compatible con OpenAI).
export function imageUserContent(request, user) {
  return request.reference ? [{ type: 'text', text: user }, { type: 'image_url', image_url: { url: request.reference } }] : user;
}

export function normalizeImageRequest(body) {
  const raw = body?.options && typeof body.options === 'object' ? body.options : {};
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > MAX_IMAGE_PROMPT) return { error: `Describe la imagen en menos de ${MAX_IMAGE_PROMPT.toLocaleString('es-ES')} caracteres.` };
  const mode = MODES.includes(raw.mode) ? raw.mode : 'create';
  const request = {
    prompt,
    mode,
    style: getStyle(raw.style).id,
    format: getFormat(raw.format).id,
    palette: getPalette(raw.palette).id,
    enhance: raw.enhance !== false,
    transparent: raw.transparent === true,
    animated: raw.animated === true || mode === 'animate',
    variant: Number.isInteger(raw.variant) ? Math.min(99, Math.max(0, raw.variant)) : 0,
  };
  if (mode === 'edit') {
    const instruction = typeof raw.instruction === 'string' ? raw.instruction.trim() : '';
    if (!instruction || instruction.length > MAX_IMAGE_INSTRUCTION) return { error: `Escribe el cambio en menos de ${MAX_IMAGE_INSTRUCTION} caracteres.` };
    request.instruction = instruction;
  }
  // Foto de referencia (solo al crear o pedir variaciones): una imagen pequeña en data URL.
  if ((mode === 'create' || mode === 'variation') && typeof raw.reference === 'string' && raw.reference) {
    if (!REFERENCE_URL.test(raw.reference) || raw.reference.length > MAX_REFERENCE) return { error: 'La foto de referencia no es válida o es demasiado grande.' };
    request.reference = raw.reference;
  }
  if (mode === 'edit' || mode === 'animate') {
    const source = typeof raw.source === 'string' ? raw.source : '';
    // Una imagen pintada (JPEG/PNG) solo se puede editar, no animar.
    if (mode === 'edit' && REFERENCE_URL.test(source) && source.length <= MAX_REFERENCE) {
      request.source = source;
      request.sourceKind = 'raster';
    } else {
      if (!/<svg[\s>]/i.test(source) || source.length > MAX_SOURCE_SVG) return { error: 'No se encontró la imagen original para modificarla.' };
      request.source = source;
    }
  }
  return request;
}

// Qué parte de la petición no incluye el plan: 'edit' (editar y variaciones) o 'animated'. null si todo cabe.
export function planProblem(planId, request) {
  const { image } = getPlan(planId);
  if ((request.mode === 'variation' || request.mode === 'edit') && !image.edit) return 'edit';
  if (request.animated && !image.animated) return 'animated';
  return null;
}

const FEATURES = {
  edit: { what: 'editar imágenes ni pedir variaciones', has: (plan) => plan.image.edit },
  animated: { what: 'imágenes animadas', has: (plan) => plan.image.animated },
};
export const firstPlanWithImage = (feature) => PLANS.find((plan) => FEATURES[feature].has(plan));
export function featureMessage(planId, feature) {
  const plan = getPlan(planId);
  return `Tu plan ${plan.name} no incluye ${FEATURES[feature].what}. Está disponible desde el plan ${firstPlanWithImage(feature).name}.`;
}

// Saca el <svg>…</svg> de la respuesta de la IA (puede venir con explicaciones o dentro de un bloque de código).
export function extractSvg(text) {
  const start = text?.search(/<svg[\s>]/i) ?? -1;
  const end = text?.toLowerCase().lastIndexOf('</svg>') ?? -1;
  if (start < 0 || end < start) return null;
  const svg = text.slice(start, end + 6);
  return svg.length > 120 ? svg : null;
}

const BASE = [
  'Eres el ilustrador de Qlever: creas ilustraciones vectoriales de nivel profesional escribiendo el SVG a mano.',
  'RESPUESTA: solo un documento <svg>…</svg> completo y bien formado. Nada antes ni después: sin explicaciones, sin Markdown y sin bloques de código.',
  'ESTRUCTURA: dentro del <svg>, primero <title> con un título corto en español (máximo 6 palabras) y <desc> con una sola frase que describa la escena tal como la has imaginado; luego <defs> con degradados, filtros y formas reutilizables (<use href="#id">); después el dibujo por capas en grupos <g> de atrás hacia delante (fondo, plano medio, primer plano).',
  'TAMAÑO: entre 5.000 y 16.000 caracteres. Coordenadas enteras o con un decimal. Cierra todas las etiquetas: un SVG cortado no sirve.',
  'PROHIBIDO: <script>, <foreignObject>, <image>, <iframe>, atributos on…, enlaces, fuentes o recursos externos, @import y url() que no apunten a un #id del propio SVG. href solo a #id.',
  'TEXTO: no escribas letras ni palabras en la imagen salvo que se pidan; si se piden, usa font-family="sans-serif" o "serif", cortas y legibles.',
  'DIRECCIÓN DE ARTE:',
  '1) Composición: un punto focal claro (regla de los tercios, o centrado en retratos, objetos y logotipos); el sujeto ocupa entre el 40 % y el 70 % del lienzo; deja márgenes de respiro y nada importante pegado al borde.',
  '2) Profundidad: al menos tres planos; el fondo con menos contraste y saturación (perspectiva atmosférica), el primer plano con más detalle y contraste; superposiciones que expliquen qué está delante.',
  '3) Luz: una sola fuente de luz y coherencia total: caras iluminadas hacia ella, sombras propias con degradados del mismo tono más oscuro y sombras proyectadas suaves (elipses con opacidad 0,15–0,3 o feGaussianBlur).',
  '4) Color: paleta limitada y armónica de 4 a 6 colores con sus variaciones de luz; degradados lineales y radiales sutiles en vez de grandes rellenos planos; un acento de color en el punto focal.',
  '5) Textura: cuando ayude, una textura discreta con filtros (feTurbulence + feColorMatrix con poca opacidad) o tramas finas, sin ensuciar.',
  '6) Formas y trazo: siluetas reconocibles y bien proporcionadas hechas con <path> curvos (comandos C, Q, A), no solo círculos y rectángulos; si hay contorno, grosor coherente y extremos redondeados.',
  '7) Detalle donde importa: rasgos, manos, ojos, texturas del sujeto principal; simplifica lo secundario. Personas, animales y objetos con proporciones verosímiles.',
].join('\n');

function formatLine({ w, h, id, label }) {
  return `LIENZO: formato ${label.toLowerCase()} ${id}. Etiqueta raíz exactamente así: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">. Compón pensando en ese encuadre.`;
}

const TRANSPARENT = 'FONDO TRANSPARENTE: no dibujes fondo ni ningún rectángulo que cubra el lienzo; solo el sujeto aislado y centrado con margen alrededor. Se permite una sombra suave bajo el sujeto.';
const OPAQUE = 'FONDO: un fondo que cubra todo el lienzo (primer elemento: un <rect> del tamaño del viewBox con su degradado).';
const ANIMATED = 'ANIMACIÓN: añade de 2 a 4 movimientos sutiles en bucle que tengan sentido en la escena (nubes que se desplazan, agua que ondula, luces que parpadean, hojas que se mecen, un brillo que recorre). Usa <animate>, <animateTransform> o @keyframes dentro de <style>, con duraciones de 2 a 8 s y repeatCount="indefinite" (o animation-iteration-count: infinite). Movimientos suaves y pequeños; el primer fotograma debe verse completo y bonito por sí solo.';
const STATIC = 'Imagen estática: sin animaciones.';
const ENHANCE = 'MEJORA LA DESCRIPCIÓN: antes de dibujar, imagina la escena completa por tu cuenta: ambiente, hora del día y luz, encuadre y punto de vista, y dos o tres detalles secundarios coherentes que la hagan rica. No cambies ni quites nada de lo que se pide: solo complétalo. Refleja esa escena imaginada en <desc>.';
const LITERAL = 'Dibuja exactamente lo que se pide, sin añadir elementos ajenos a la descripción.';
const RETRY = 'IMPORTANTE: el intento anterior llegó cortado o mal formado. Haz una versión algo más sencilla (menos de 10.000 caracteres) y comprueba que cierras todas las etiquetas.';

// Indicaciones para la IA: { system, user }. `retry`: el primer intento llegó roto.
export function imageMessages(request, { retry = false } = {}) {
  const style = getStyle(request.style);
  const palette = getPalette(request.palette);
  const system = [
    BASE,
    `ESTILO «${style.label}»: ${style.art}`,
    palette.art ? `COLOR: ${palette.art}` : 'COLOR: elige la paleta que mejor sirva a la escena y al estilo.',
    formatLine(getFormat(request.format)),
    request.transparent ? TRANSPARENT : OPAQUE,
    request.animated ? ANIMATED : STATIC,
    retry ? RETRY : '',
  ].filter(Boolean).join('\n');

  let user;
  if (request.mode === 'edit') {
    user = [
      'Aquí tienes una ilustración SVG que ya existe:',
      request.source,
      `Descripción original: «${request.prompt}».`,
      `Aplica este cambio: «${request.instruction}».`,
      'Conserva todo lo demás (composición, estilo, paleta, formato y viewBox) salvo lo que el cambio exija. Actualiza <title> y <desc> y devuelve el SVG completo modificado.',
    ].join('\n\n');
  } else if (request.mode === 'animate') {
    user = [
      'Aquí tienes una ilustración SVG que ya existe:',
      request.source,
      `Descripción: «${request.prompt}».`,
      'Conviértela en una versión animada sutil: conserva el dibujo tal cual (mismas formas, colores, composición y viewBox) y añade solo la animación. Devuelve el SVG completo.',
    ].join('\n\n');
  } else {
    user = [
      `Dibuja: ${request.prompt}`,
      request.reference ? REFERENCE : '',
      request.enhance ? ENHANCE : LITERAL,
      request.mode === 'variation' ? `Esto es una variación (n.º ${request.variant + 1}): misma descripción, estilo y paleta, pero con una composición claramente distinta de la habitual: otro encuadre, ángulo, pose o disposición de los elementos.` : '',
    ].filter(Boolean).join('\n\n');
  }
  return { system, user };
}
