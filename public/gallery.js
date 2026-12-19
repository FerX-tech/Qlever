// «Tus imágenes»: todo lo creado por la cuenta en este dispositivo, aunque se borre el chat de origen.
// Se guarda el SVG limpio (ocupa poco) con un tope de cantidad y de tamaño; al llenarse se descartan las más antiguas.
// En modo incógnito no se guarda nada.
import { getHd } from './imagestore.js';
import { addSideTool, app, on } from './hooks.js';
import { openDownloads, sizeOf, svgUrl } from './imagekit.js';
import { openViewer } from './imageviewer.js';
import { createModal, el, icon, notify, store, uid } from './ui.js';

const MAX_ITEMS = 60;
const MAX_CHARS = 1_500_000;

let userKey = 'invitado';
let view = null;
let onUse = () => {};
let warnedFull = false;

const key = (owner = userKey) => `gallery.${owner}`;
export const galleryOwner = () => userKey;
const incognito = () => document.body.classList.contains('incognito');

// Lo guardado puede faltar, estar roto o venir de otra versión: solo se aceptan entradas con algo que enseñar.
function read(owner = userKey) {
  try {
    const list = JSON.parse(store.get(key(owner)));
    return Array.isArray(list) ? list.filter((item) => item && typeof item.id === 'string' && typeof item.prompt === 'string' && (typeof item.svg === 'string' || typeof item.thumb === 'string')) : [];
  } catch {
    return [];
  }
}

// Guarda quitando las más antiguas hasta que quepa (por tope propio o porque el almacenamiento está lleno).
function write(list, owner = userKey) {
  let kept = list.slice(0, MAX_ITEMS);
  while (kept.length > 1 && JSON.stringify(kept).length > MAX_CHARS) kept = kept.slice(0, -1);
  let trimmed = false;
  while (!store.set(key(owner), JSON.stringify(kept))) {
    if (kept.length <= 1) {
      if (!warnedFull) notify('No se pudo guardar la imagen en tu galería: el almacenamiento de este dispositivo está lleno.');
      warnedFull = true;
      return false;
    }
    kept = kept.slice(0, Math.ceil(kept.length / 2));
    trimmed = true;
  }
  if (trimmed) notify('El almacenamiento de este dispositivo está lleno: se han quitado las imágenes más antiguas de tu galería.');
  return true;
}

// Las imágenes en alta definición ya leídas de este dispositivo (id → data URL), para el visor y las descargas.
const hdCache = new Map();
const asItem = (entry) => ({ id: entry.id, prompt: entry.prompt, svg: entry.svg, src: hdCache.get(entry.meta?.hdId) ?? entry.thumb, meta: entry.meta ?? {} });

// Apunta una imagen recién creada. Devuelve su id en la galería (o null si no se guardó).
// `owner`: la cuenta que la pidió (por si se cambió de cuenta mientras se dibujaba).
export function addToGallery({ prompt, svg, thumb, meta }, owner = userKey) {
  if (incognito()) return null;
  const entry = { id: uid(), prompt, ...(svg ? { svg } : { thumb }), meta: { ...meta, at: Date.now() } };
  if (!write([entry, ...read(owner)], owner)) return null;
  if (view && !view.modal.modal.hidden) render();
  return entry.id;
}

function remove(id) {
  write(read().filter((entry) => entry.id !== id));
}

function emptyState() {
  const box = el('div', 'ig-empty');
  const art = el('div', 'ig-empty-art');
  art.setAttribute('aria-hidden', 'true');
  art.append(el('span'), el('span'), el('span'));
  box.append(art, el('h3', '', 'Aún no hay imágenes'), el('p', '', 'Lo que crees con Qlever aparecerá aquí, listo para verlo, descargarlo o reutilizar su descripción.'), view.create);
  return box;
}

function tile(entry, index, all) {
  const item = asItem(entry);
  const { w, h } = sizeOf(item.meta);
  const figure = el('figure', 'ig-tile');
  figure.style.setProperty('--ratio', `${w} / ${h}`);
  figure.style.animationDelay = `${Math.min(index, 12) * 35}ms`;
  const open = el('button', `ig-open${item.meta.transparent ? ' clear' : ''}`);
  open.type = 'button';
  const title = item.meta.title || item.prompt;
  open.setAttribute('aria-label', `Ver en grande: ${title}`);
  const img = el('img');
  img.loading = 'lazy';
  img.alt = '';
  img.src = item.svg ? svgUrl(item.svg) : item.src;
  if (!item.svg && item.meta.hdId && !hdCache.has(item.meta.hdId)) {
    getHd(item.meta.hdId).then((full) => { if (typeof full === 'string') hdCache.set(item.meta.hdId, full); });
  }
  open.append(img);
  if (item.meta.format && item.meta.format !== '1:1') open.append(el('span', 'ig-format', item.meta.format));
  open.addEventListener('click', () => openViewer(all.map(asItem), index, { use: (chosen) => { view.modal.close(); onUse(chosen); } }));

  const caption = el('figcaption', '', title);
  const acts = el('div', 'ig-acts');
  const act = (label, iconName, handler) => {
    const button = el('button', 'ig-act');
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.append(icon(iconName, 15));
    button.addEventListener('click', () => handler(button));
    acts.append(button);
    return button;
  };
  act('Descargar', 'download', (button) => openDownloads(button, item));
  act('Usar esta descripción', 'edit', () => { view.modal.close(); onUse(item); });
  let armed = 0;
  act('Eliminar de la galería', 'trash', (button) => {
    if (!armed) {
      button.classList.add('armed');
      button.setAttribute('aria-label', 'Pulsa otra vez para eliminar');
      button.title = 'Pulsa otra vez para eliminar';
      armed = setTimeout(() => {
        armed = 0;
        button.classList.remove('armed');
        button.setAttribute('aria-label', 'Eliminar de la galería');
        button.title = 'Eliminar de la galería';
      }, 3000);
      return;
    }
    clearTimeout(armed);
    remove(entry.id);
    figure.classList.add('leaving');
    // Se vuelve a pintar al acabar la salida (o enseguida, sin animaciones); una sola vez.
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      render(true);
    };
    figure.addEventListener('animationend', (event) => { if (event.target === figure) done(); });
    setTimeout(done, getComputedStyle(figure).animationName === 'none' ? 0 : 400);
  });
  figure.append(open, caption, acts);
  return figure;
}

function render(keepFocus = false) {
  const list = read();
  const { body } = view.modal;
  const count = list.length;
  view.count.textContent = count ? `${count.toLocaleString('es-ES')} ${count === 1 ? 'imagen' : 'imágenes'} · se guardan en este dispositivo` : '';
  view.note.hidden = !incognito();
  const grid = el('div', 'ig-grid');
  list.forEach((entry, index) => grid.append(tile(entry, index, list)));
  body.querySelector('.ig-grid, .ig-empty')?.remove();
  if (count) view.top.append(view.create);
  view.top.hidden = !count;
  body.append(count ? grid : emptyState());
  if (keepFocus) (body.querySelector('.ig-open') ?? view.create).focus({ preventScroll: true });
}

function build() {
  const modal = createModal({ id: 'image-gallery', title: 'Tus imágenes', className: 'ig-card' });
  const top = el('div', 'ig-top');
  const count = el('p', 'ig-count');
  const create = el('button', 'ig-create');
  create.type = 'button';
  create.append(icon('image', 16), el('span', '', 'Crear una imagen'));
  create.addEventListener('click', () => {
    modal.close();
    app.setImageMode(true);
  });
  top.append(count, create);
  const note = el('p', 'ig-note', 'Estás en modo incógnito: lo que crees ahora no se guarda en la galería.');
  modal.body.append(top, note);
  return { modal, top, count, create, note };
}

export function openGallery() {
  view ??= build();
  render();
  view.modal.open();
}

// `use(item)`: «Usar esta descripción» (lo decide images.js).
export function initGallery({ use }) {
  onUse = use;
  addSideTool({ label: 'Tus imágenes', icon: 'gallery', onClick: openGallery });
  on('account', ({ user }) => {
    userKey = user?.id ?? 'invitado';
    warnedFull = false;
    if (view && !view.modal.modal.hidden) render();
  });
}
