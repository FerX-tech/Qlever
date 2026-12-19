// Estudio de imagen: la fila de pastillas que aparece sobre el cuadro de mensaje en «Crear imagen» (estilo, formato,
// paleta, extras, Sorpréndeme y cuántas quedan hoy). Cada pastilla abre un panel encima del compositor.
import * as billing from './billing.js';
import { app, on } from './hooks.js';
import { FORMATS, PALETTES, STYLES, firstPlanWithImage, getFormat, getPalette, getStyle } from './imageprompt.js';
import { lockedFeature, svgUrl } from './imagekit.js';
import { $, el, icon, store } from './ui.js';

const DEFAULTS = { style: 'auto', format: '1:1', palette: 'auto', enhance: true, transparent: false, animated: false };
const KEY = 'imagestudio';

// Miniaturas dibujadas a mano (48×48) para cada estilo. Van como imagen para que sus id internos no choquen entre sí.
const THUMBS = {
  auto: '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7b5cff"/><stop offset=".55" stop-color="#f0603f"/><stop offset="1" stop-color="#f2a93b"/></linearGradient></defs><rect width="48" height="48" fill="#f1edff"/><circle cx="22" cy="26" r="13" fill="url(#g)"/><circle cx="18" cy="21" r="4" fill="#fff" opacity=".35"/><path d="M36 7l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill="#f2a93b"/>',
  flat: '<rect width="48" height="48" fill="#ffe8c8"/><circle cx="33" cy="16" r="7" fill="#f59e3b"/><path d="M0 34c8-8 16-10 24-4s16 4 24-2v20H0z" fill="#4c9a73"/><path d="M0 40c10-5 20-6 30-1s13 3 18 1v8H0z" fill="#2e6f57"/>',
  watercolor: '<rect width="48" height="48" fill="#fbf7ef"/><circle cx="19" cy="21" r="11" fill="#7fb3e0" opacity=".55"/><circle cx="29" cy="24" r="10" fill="#f19bb0" opacity=".5"/><circle cx="23" cy="31" r="9" fill="#f6cf6a" opacity=".55"/><path d="M12 38c6-3 14-3 24 0" stroke="#3b4a6b" stroke-width="1" fill="none" stroke-linecap="round" opacity=".7"/>',
  '3d': '<defs><radialGradient id="s" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ffd9e8"/><stop offset=".5" stop-color="#ff8fb7"/><stop offset="1" stop-color="#c2477d"/></radialGradient></defs><rect width="48" height="48" fill="#ece6ff"/><ellipse cx="24" cy="38" rx="12" ry="3" fill="#5b3fa8" opacity=".18"/><circle cx="24" cy="23" r="13" fill="url(#s)"/><ellipse cx="19" cy="17" rx="4" ry="2.6" fill="#fff" opacity=".7"/>',
  pixel: '<rect width="48" height="48" fill="#25263d"/><g fill="#ef476f"><rect x="10" y="14" width="10" height="5"/><rect x="28" y="14" width="10" height="5"/><rect x="5" y="19" width="38" height="10"/><rect x="10" y="29" width="28" height="5"/><rect x="15" y="34" width="18" height="5"/><rect x="20" y="39" width="8" height="4"/></g><rect x="10" y="19" width="5" height="5" fill="#ffd1dc"/>',
  line: '<rect width="48" height="48" fill="#ffffff"/><g fill="none" stroke="#1d1b2e" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 38l11-15 7 9 6-7 14 13"/><path d="M5 38h38"/><path d="M14 27l2-4 2 3"/></g><circle cx="34" cy="14" r="5" fill="none" stroke="#f0603f" stroke-width="1.6"/>',
  retro: '<rect width="48" height="48" fill="#f3e2c0"/><path d="M8 33a16 16 0 0132 0z" fill="#e2763a"/><g stroke="#f3e2c0" stroke-width="2"><path d="M8 25h32M8 29h32"/></g><path d="M0 33h48v15H0z" fill="#3e5b4e"/><path d="M0 37h48" stroke="#c9a54b" stroke-width="2"/>',
  neon: '<defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6"/></filter></defs><rect width="48" height="48" fill="#130d2e"/><g fill="none" stroke-width="2.2" stroke-linecap="round"><path d="M12 32l12-18 12 18z" stroke="#ff4fd8" filter="url(#b)"/><path d="M12 32l12-18 12 18z" stroke="#ffc6f3" stroke-width="1"/><circle cx="24" cy="26" r="4" stroke="#35e0ff" filter="url(#b)"/><circle cx="24" cy="26" r="4" stroke="#c9f8ff" stroke-width="1"/></g>',
  papercut: '<defs><filter id="d" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="1.4" stdDeviation="1.2" flood-color="#5a1f2c" flood-opacity=".35"/></filter></defs><rect width="48" height="48" fill="#ffe3c2"/><path d="M0 22c8-6 16 4 24-2s16-6 24 0v28H0z" fill="#ffb27d" filter="url(#d)"/><path d="M0 30c10-6 18 3 26-1s14-5 22 0v19H0z" fill="#f2706b" filter="url(#d)"/><path d="M0 38c9-4 17 2 25-1s15-3 23 1v10H0z" fill="#ad4362" filter="url(#d)"/>',
  isometric: '<rect width="48" height="48" fill="#edf0ff"/><path d="M24 9l14 8-14 8-14-8z" fill="#b9a9ff"/><path d="M10 17l14 8v15l-14-8z" fill="#7a60f2"/><path d="M38 17l-14 8v15l14-8z" fill="#5641cc"/>',
  sticker: '<rect width="48" height="48" fill="#e4f6ee"/><ellipse cx="24" cy="40" rx="12" ry="2.6" fill="#1d4b3a" opacity=".16"/><path d="M24 7l4.6 9.4 10.4 1.5-7.5 7.3 1.8 10.3L24 30.6l-9.3 4.9 1.8-10.3L9 17.9l10.4-1.5z" fill="#ffc83d" stroke="#fff" stroke-width="4.5" stroke-linejoin="round"/><path d="M24 7l4.6 9.4 10.4 1.5-7.5 7.3 1.8 10.3L24 30.6l-9.3 4.9 1.8-10.3L9 17.9l10.4-1.5z" fill="#ffc83d" stroke="#3a2a12" stroke-width="1.2" stroke-linejoin="round"/><circle cx="21" cy="21" r="1.2" fill="#3a2a12"/><circle cx="27" cy="21" r="1.2" fill="#3a2a12"/>',
  photo: '<defs><linearGradient id="k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8ec5ff"/><stop offset=".55" stop-color="#ffd6a8"/><stop offset="1" stop-color="#f29a6b"/></linearGradient><radialGradient id="u" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6d8"/><stop offset="1" stop-color="#ffe2a0" stop-opacity="0"/></radialGradient></defs><rect width="48" height="48" fill="url(#k)"/><circle cx="31" cy="22" r="10" fill="url(#u)"/><circle cx="31" cy="22" r="4.5" fill="#fff3cf"/><path d="M0 33c7-4 13-6 20-4s14 6 28 0v19H0z" fill="#3d5a4a"/><path d="M0 39c10-3 18-2 26 1s14 3 22 0v8H0z" fill="#22382d"/><rect x="1" y="1" width="46" height="46" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>',
  logo: '<rect width="48" height="48" fill="#17151f"/><circle cx="24" cy="24" r="11" fill="none" stroke="#f2a93b" stroke-width="3"/><path d="M24 15l8 15H16z" fill="#ffffff"/>',
};
export const styleThumb = (id) => svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${THUMBS[id] ?? THUMBS.auto}</svg>`);

// Ideas de Sorpréndeme: variadas a propósito (escenas, objetos, retratos, logotipos…).
const IDEAS = [
  'Un faro en un acantilado bajo una tormenta, con la luz cortando la lluvia',
  'Una ballena que nada entre nubes al atardecer',
  'Un zorro con bufanda leyendo un libro junto a la chimenea',
  'Una ciudad flotante sobre el mar, con puentes de cristal',
  'Un astronauta regando un pequeño jardín en la Luna',
  'Una taza de café humeante sobre una mesa junto a la ventana en un día de lluvia',
  'Un bosque de setas gigantes iluminadas por luciérnagas',
  'Un tranvía amarillo subiendo una calle empinada de Lisboa',
  'Un gato dormido sobre una pila de libros antiguos',
  'Una isla tropical diminuta con una sola palmera y una hamaca',
  'Un dragón pequeño y simpático que asa malvaviscos',
  'Un mercado nocturno con farolillos de papel',
  'Una montaña nevada reflejada en un lago al amanecer',
  'Una bicicleta con una cesta llena de flores apoyada en una pared azul',
  'Un robot jardinero cuidando bonsáis',
  'Un pulpo tocando cuatro instrumentos a la vez',
  'Una casa en un árbol con escaleras de cuerda y ventanas iluminadas',
  'Un velero de papel navegando por un charco después de la lluvia',
  'Un búho con gafas en una biblioteca a la luz de una vela',
  'Un globo aerostático sobre campos de lavanda',
  'Una tortuga que lleva una pequeña ciudad en su caparazón',
  'Un logotipo para una panadería llamada «Miga»',
  'Un retrato de una abuela sonriente con un gato en brazos',
  'Un cohete despegando entre fuegos artificiales',
  'Una cabaña nórdica bajo una aurora boreal',
  'Un plato de paella vista desde arriba sobre un mantel de cuadros',
  'Una medusa luminosa en el fondo del océano',
  'Un tren de vapor cruzando un viaducto en otoño',
];

let state = load();
let bar = null;
let pop = null;
let openKind = null;
let remaining = null;

function load() {
  try {
    const saved = JSON.parse(store.get(KEY)) ?? {};
    return {
      style: getStyle(saved.style).id,
      format: getFormat(saved.format).id,
      palette: getPalette(saved.palette).id,
      enhance: saved.enhance !== false,
      transparent: saved.transparent === true,
      animated: saved.animated === true,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

const canAnimate = () => billing.currentPlan().image.animated;

// Opciones para la próxima imagen. «Animada» solo cuenta si el plan la incluye.
export function current() {
  return { ...state, animated: state.animated && canAnimate() };
}

// Deja el estudio como estaba cuando se creó otra imagen («Usar esta descripción»).
export function setFrom(meta = {}) {
  state = { ...state, style: getStyle(meta.style).id, format: getFormat(meta.format).id, palette: getPalette(meta.palette).id, transparent: Boolean(meta.transparent) };
  persist();
  render();
}

function persist() {
  store.set(KEY, JSON.stringify(state));
}

function choose(patch) {
  state = { ...state, ...patch };
  persist();
  render();
}

/* ---------- Pastillas ---------- */

function pill(kind, label) {
  const button = el('button', `ist-pill ist-${kind}`);
  button.type = 'button';
  button.dataset.kind = kind;
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', 'ist-pop');
  button.addEventListener('click', () => togglePanel(kind));
  return button;
}

function swatches(palette) {
  const dots = el('span', `ist-swatches${palette.colors.length ? '' : ' auto'}`);
  dots.setAttribute('aria-hidden', 'true');
  for (const color of palette.colors) {
    const dot = el('i');
    dot.style.background = color;
    dots.append(dot);
  }
  return dots;
}

function ratioBox(format) {
  const box = el('span', 'ist-ratio');
  box.setAttribute('aria-hidden', 'true');
  box.style.aspectRatio = `${format.w} / ${format.h}`;
  return box;
}

function render() {
  if (!bar) return;
  const style = getStyle(state.style);
  const format = getFormat(state.format);
  const palette = getPalette(state.palette);
  const [stylePill, formatPill, palettePill, extrasPill] = bar.querySelectorAll('.ist-pill');

  const thumb = el('img', 'ist-thumb');
  thumb.src = styleThumb(style.id);
  thumb.alt = '';
  stylePill.replaceChildren(thumb, el('span', 'ist-label', style.label));
  stylePill.setAttribute('aria-label', `Estilo: ${style.label}`);

  formatPill.replaceChildren(ratioBox(format), el('span', 'ist-label', format.id));
  formatPill.setAttribute('aria-label', `Formato: ${format.label} ${format.id}`);

  palettePill.replaceChildren(swatches(palette), el('span', 'ist-label', palette.label));
  palettePill.setAttribute('aria-label', `Paleta: ${palette.label}`);

  const on = [state.enhance && 'Mejorar', state.transparent && 'Sin fondo', state.animated && canAnimate() && 'Animada'].filter(Boolean);
  extrasPill.replaceChildren(icon('sliders', 15), el('span', 'ist-label', 'Extras'));
  if (on.length) extrasPill.append(el('span', 'ist-count', String(on.length)));
  extrasPill.setAttribute('aria-label', `Extras: ${on.length ? on.join(', ') : 'ninguno'}`);

  renderRemaining();
  if (openKind) fillPanel(openKind, false);
}

function renderRemaining() {
  const box = bar?.querySelector('.ist-left');
  if (!box) return;
  const meter = billing.meterOf('images');
  if (!meter || meter.limit === null) {
    box.hidden = true;
    return;
  }
  const left = Math.max(0, meter.limit - meter.used);
  box.hidden = false;
  box.classList.toggle('empty', left === 0);
  box.classList.toggle('bump', remaining !== null && left !== remaining);
  remaining = left;
  if (left) box.replaceChildren(el('span', 'ist-left-word', left === 1 ? 'Queda ' : 'Quedan '), el('b', '', left.toLocaleString('es-ES')), el('span', '', ' hoy'));
  else box.replaceChildren(el('b', '', 'Sin imágenes hoy'));
  box.title = left ? `Te quedan ${left} de ${meter.limit} imágenes hoy` : 'Ya no te quedan imágenes hoy';
  box.setAttribute('aria-label', box.title);
}

/* ---------- Paneles ---------- */

function togglePanel(kind) {
  if (openKind === kind) return closePanel(true);
  openKind = kind;
  pop.hidden = false;
  fillPanel(kind, true);
  pop.classList.remove('in');
  void pop.offsetWidth;
  pop.classList.add('in');
  for (const button of bar.querySelectorAll('.ist-pill')) button.setAttribute('aria-expanded', String(button.dataset.kind === kind));
  document.addEventListener('pointerdown', onOutside, true);
  document.addEventListener('keydown', onEscape, true);
}

function closePanel(refocus = false) {
  if (!openKind) return;
  const kind = openKind;
  openKind = null;
  pop.hidden = true;
  for (const button of bar.querySelectorAll('.ist-pill')) button.setAttribute('aria-expanded', 'false');
  document.removeEventListener('pointerdown', onOutside, true);
  document.removeEventListener('keydown', onEscape, true);
  if (refocus) bar.querySelector(`.ist-pill[data-kind="${kind}"]`)?.focus();
}

// Escape cierra solo el panel (y no la ventana o el modo de debajo), esté el foco en el panel o en su pastilla.
function onEscape(event) {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  event.stopPropagation();
  closePanel(pop.contains(document.activeElement) || Boolean(document.activeElement?.closest?.('.ist-bar')));
}

function onOutside(event) {
  if (!pop.contains(event.target) && !event.target.closest?.('.ist-pill')) closePanel();
}

// Rejilla de opciones excluyentes: se recorre con las flechas (foco itinerante) y se elige con Intro o Espacio.
function radioGrid(label, items, selected, onPick, render) {
  const grid = el('div', 'ist-grid');
  grid.setAttribute('role', 'radiogroup');
  grid.setAttribute('aria-label', label);
  for (const item of items) {
    const button = el('button', 'ist-option');
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(item.id === selected));
    button.tabIndex = item.id === selected ? 0 : -1;
    render(button, item);
    button.addEventListener('click', () => {
      onPick(item.id);
      closePanel(true);
    });
    grid.append(button);
  }
  grid.addEventListener('keydown', (event) => {
    const buttons = [...grid.children];
    const at = buttons.indexOf(document.activeElement);
    const columns = Math.max(1, Math.round(grid.clientWidth / (buttons[0].offsetWidth || 1)));
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[event.key];
    if (!step || at < 0) return;
    event.preventDefault();
    const next = buttons[Math.min(buttons.length - 1, Math.max(0, at + step))];
    for (const button of buttons) button.tabIndex = button === next ? 0 : -1;
    next.focus();
  });
  return grid;
}

function toggleRow({ id, title, about, checked, locked, onChange }) {
  const row = el('label', `ist-toggle${locked ? ' locked' : ''}`);
  const box = el('input');
  box.type = 'checkbox';
  box.role = 'switch';
  box.checked = checked;
  box.id = `ist-${id}`;
  const text = el('span', 'ist-toggle-text');
  const name = el('b', '', title);
  if (locked) name.append(el('span', 'ist-lock-tag', firstPlanWithImage('animated').name));
  text.append(name, el('small', '', about));
  const knob = el('span', 'ist-switch');
  knob.setAttribute('aria-hidden', 'true');
  if (locked) knob.replaceChildren(icon('lock', 12));
  box.addEventListener('change', () => {
    if (locked) {
      box.checked = false;
      closePanel();
      lockedFeature('animated');
      return;
    }
    onChange(box.checked);
  });
  row.append(box, text, knob);
  return row;
}

function fillPanel(kind, focus) {
  const head = el('div', 'ist-pop-head');
  const titles = { style: 'Estilo', format: 'Formato', palette: 'Paleta', extras: 'Extras' };
  head.append(el('h3', '', titles[kind]));
  const close = el('button', 'icon-btn ist-pop-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Cerrar');
  close.append(icon('close', 16));
  close.addEventListener('click', () => closePanel(true));
  head.append(close);
  let body;
  if (kind === 'style') {
    body = radioGrid('Estilo', STYLES, state.style, (id) => choose({ style: id }), (button, item) => {
      const img = el('img');
      img.src = styleThumb(item.id);
      img.alt = '';
      button.append(img, el('span', '', item.label));
    });
    body.classList.add('styles');
  } else if (kind === 'format') {
    body = radioGrid('Formato', FORMATS, state.format, (id) => choose({ format: id }), (button, item) => {
      const frame = el('span', 'ist-frame');
      frame.append(ratioBox(item));
      button.append(frame, el('span', '', item.label), el('small', '', item.id));
    });
    body.classList.add('formats');
  } else if (kind === 'palette') {
    body = radioGrid('Paleta', PALETTES, state.palette, (id) => choose({ palette: id }), (button, item) => {
      button.append(swatches(item), el('span', '', item.label));
    });
    body.classList.add('palettes');
  } else {
    body = el('div', 'ist-toggles');
    body.append(
      toggleRow({ id: 'enhance', title: 'Mejorar mi descripción', about: 'Qlever imagina el ambiente, el encuadre y los detalles.', checked: state.enhance, onChange: (value) => choose({ enhance: value }) }),
      toggleRow({ id: 'transparent', title: 'Fondo transparente', about: 'PNG sin fondo, ideal para pegatinas y logotipos.', checked: state.transparent, onChange: (value) => choose({ transparent: value }) }),
      toggleRow({ id: 'animated', title: 'Animada', about: 'Movimiento sutil en bucle. Se descarga como SVG animado.', checked: state.animated && canAnimate(), locked: !canAnimate(), onChange: (value) => choose({ animated: value }) }),
    );
  }
  pop.replaceChildren(head, body);
  pop.setAttribute('aria-label', titles[kind]);
  if (focus) (pop.querySelector('[aria-checked="true"]') ?? pop.querySelector('input'))?.focus({ preventScroll: true });
}

/* ---------- Sorpréndeme ---------- */

let lastIdea = -1;
function surprise(button) {
  let index;
  do index = Math.floor(Math.random() * IDEAS.length); while (index === lastIdea && IDEAS.length > 1);
  lastIdea = index;
  closePanel();
  app.fill(IDEAS[index]);
  button.classList.remove('roll');
  void button.offsetWidth;
  button.classList.add('roll');
}

export function initStudio() {
  const root = $('image-studio');
  if (!root) return;
  bar = el('div', 'ist-bar');
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Opciones de la imagen');
  const roll = el('button', 'ist-pill ist-surprise');
  roll.type = 'button';
  roll.setAttribute('aria-label', 'Sorpréndeme: una idea al azar');
  roll.title = 'Una idea al azar';
  roll.append(icon('sparkle', 15), el('span', 'ist-label', 'Sorpréndeme'));
  roll.addEventListener('click', () => surprise(roll));
  const left = el('span', 'ist-left');
  left.setAttribute('aria-live', 'polite');
  left.hidden = true;
  bar.append(pill('style'), pill('format'), pill('palette'), pill('extras'), roll, left);
  pop = el('div', 'ist-pop');
  pop.id = 'ist-pop';
  pop.setAttribute('role', 'dialog');
  pop.hidden = true;
  root.replaceChildren(bar, pop);
  render();

  on('imagemode', ({ on: active }) => {
    root.hidden = !active;
    if (!active) closePanel();
    else {
      root.classList.remove('enter');
      void root.offsetWidth;
      root.classList.add('enter');
    }
  });
  on('plan', render);
}
