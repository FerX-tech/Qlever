// Visor a pantalla completa: zoom (rueda, pellizco, doble toque, + y −), arrastrar para mover, anterior y siguiente
// (flechas), descargar y «Usar esta descripción». Escape o su botón lo cierran.
import { openDownloads, optionsLabel, sizeOf, svgUrl } from './imagekit.js';
import { createModal, el, icon } from './ui.js';

const MIN = 1;
const MAX = 5;

let view = null;
let items = [];
let index = 0;
let onUse = () => {};
let zoom = { scale: 1, x: 0, y: 0 };
const pointers = new Map();
let pinch = null;

function button(className, label, iconName, onClick) {
  const node = el('button', className);
  node.type = 'button';
  node.setAttribute('aria-label', label);
  node.title = label;
  node.append(icon(iconName, 18));
  node.addEventListener('click', onClick);
  return node;
}

function build() {
  const modal = createModal({ id: 'image-viewer', title: 'Imagen', className: 'iv-card', onClose: () => { view.img.removeAttribute('src'); } });
  const stage = el('div', 'iv-stage');
  const img = el('img', 'iv-img');
  img.draggable = false;
  stage.append(img);
  const prev = button('iv-nav prev', 'Imagen anterior', 'back', () => go(-1));
  const next = button('iv-nav next', 'Imagen siguiente', 'chevron', () => go(1));
  const count = el('span', 'iv-count');
  count.setAttribute('aria-live', 'polite');
  modal.heading.after(count);

  const prompt = el('p', 'iv-prompt');
  const opts = el('small', 'iv-opts');
  const info = el('div', 'iv-info');
  info.append(prompt, opts);
  const level = el('span', 'iv-level', '100 %');
  const tools = el('div', 'iv-tools');
  const download = el('button', 'iv-btn');
  download.type = 'button';
  download.append(icon('download', 16), el('span', '', 'Descargar'));
  download.addEventListener('click', () => openDownloads(download, items[index]));
  const use = el('button', 'iv-btn primary');
  use.type = 'button';
  use.append(icon('edit', 16), el('span', '', 'Usar esta descripción'));
  use.addEventListener('click', () => {
    const item = items[index];
    modal.close();
    onUse(item);
  });
  const zoomGroup = el('div', 'iv-zoom');
  zoomGroup.append(button('iv-icon', 'Alejar', 'zoomOut', () => setScale(zoom.scale / 1.5)), level, button('iv-icon', 'Acercar', 'zoomIn', () => setScale(zoom.scale * 1.5)));
  tools.append(zoomGroup, download, use);
  const foot = el('div', 'iv-foot');
  foot.append(info, tools);
  modal.body.classList.add('iv-body');
  modal.body.append(stage, prev, next, foot);

  // Rueda: acerca o aleja. Doble clic: alterna entre ver entera y ampliada.
  stage.addEventListener('wheel', (event) => {
    event.preventDefault();
    setScale(zoom.scale * (event.deltaY < 0 ? 1.18 : 1 / 1.18));
  }, { passive: false });
  stage.addEventListener('dblclick', () => setScale(zoom.scale > 1 ? 1 : 2.5));
  stage.addEventListener('pointerdown', (event) => {
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale: zoom.scale };
    }
  });
  stage.addEventListener('pointermove', (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      setScale(pinch.scale * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.distance));
    } else if (zoom.scale > 1) {
      zoom.x += event.clientX - last.x;
      zoom.y += event.clientY - last.y;
      apply();
    }
  });
  // Sin zoom, deslizar a un lado pasa de imagen (como en el móvil).
  let swipe = null;
  stage.addEventListener('pointerdown', (event) => { swipe = zoom.scale === 1 && pointers.size === 1 ? { x: event.clientX, y: event.clientY } : null; });
  const release = (event) => {
    if (swipe && pointers.size === 1 && zoom.scale === 1) {
      const dx = event.clientX - swipe.x;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(event.clientY - swipe.y) * 1.5) go(dx < 0 ? 1 : -1);
    }
    swipe = null;
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);

  modal.card.addEventListener('keydown', (event) => {
    if (event.target.closest('.menu')) return;
    const actions = {
      ArrowLeft: () => go(-1),
      ArrowRight: () => go(1),
      '+': () => setScale(zoom.scale * 1.5),
      '=': () => setScale(zoom.scale * 1.5),
      '-': () => setScale(zoom.scale / 1.5),
      0: () => setScale(1),
    };
    const action = actions[event.key];
    if (!action || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    action();
  });
  return { modal, stage, img, prev, next, count, prompt, opts, level };
}

// Mantiene la imagen dentro del escenario al moverla.
function apply() {
  const { stage, img, level } = view;
  const maxX = Math.max(0, (img.offsetWidth * zoom.scale - stage.clientWidth) / 2 + 40);
  const maxY = Math.max(0, (img.offsetHeight * zoom.scale - stage.clientHeight) / 2 + 40);
  zoom.x = Math.max(-maxX, Math.min(maxX, zoom.x));
  zoom.y = Math.max(-maxY, Math.min(maxY, zoom.y));
  img.style.transform = `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`;
  img.classList.toggle('zoomed', zoom.scale > 1);
  level.textContent = `${Math.round(zoom.scale * 100)} %`;
}

function setScale(scale) {
  zoom.scale = Math.min(MAX, Math.max(MIN, scale));
  if (zoom.scale === 1) zoom.x = zoom.y = 0;
  apply();
}

function render(direction = 0) {
  const item = items[index];
  const { img, prev, next, count, prompt, opts } = view;
  const { w, h } = sizeOf(item.meta);
  zoom = { scale: 1, x: 0, y: 0 };
  img.style.aspectRatio = `${w} / ${h}`;
  img.classList.toggle('clear', Boolean(item.meta?.transparent));
  img.src = item.svg ? svgUrl(item.svg) : item.src;
  img.alt = item.meta?.title || item.prompt;
  img.classList.remove('from-left', 'from-right');
  if (direction) {
    void img.offsetWidth;
    img.classList.add(direction > 0 ? 'from-right' : 'from-left');
  }
  apply();
  view.modal.heading.textContent = item.meta?.title || 'Imagen';
  count.textContent = items.length > 1 ? `${index + 1} de ${items.length}` : '';
  prompt.textContent = item.meta?.scene && item.meta.scene !== item.prompt ? `${item.prompt} — ${item.meta.scene}` : item.prompt;
  opts.textContent = item.meta ? optionsLabel(item.meta) : '';
  prev.hidden = next.hidden = items.length < 2;
  prev.disabled = index === 0;
  next.disabled = index === items.length - 1;
}

function go(step) {
  const target = index + step;
  if (target < 0 || target >= items.length) return;
  index = target;
  render(step);
}

// `list`: imágenes { prompt, svg, src, meta }; `start`: la que se enseña primero; `use(item)`: «Usar esta descripción».
export function openViewer(list, start = 0, { use } = {}) {
  if (!list.length) return;
  view ??= build();
  items = list;
  index = Math.min(Math.max(0, start), list.length - 1);
  onUse = use ?? (() => {});
  view.modal.open(view.modal.card.querySelector('.modal-close'));
  render();
}
