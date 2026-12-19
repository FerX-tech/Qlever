// Iconos de trazo (24×24). Los módulos de funciones pueden añadir los suyos: Object.assign(ICONS, { nombre: '<path …/>' }).
export const ICONS = {
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 017.5 4H15"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  like: '<path d="M7 10.5V20M7 10.5l3.8-6.9a2.3 2.3 0 012.7 2.3V9.5h4.6a2 2 0 012 2.4l-1.2 6.5a2 2 0 01-2 1.6H7M3.5 10.5H7V20H3.5z"/>',
  speak: '<path d="M4 9.5v5h3.5l5 4v-13l-5 4H4z"/><path class="wave w1" d="M16 9a4.5 4.5 0 010 6"/><path class="wave w2" d="M18.7 6.5a8.5 8.5 0 010 11"/>',
  file: '<path d="M14 3.5H7.5a2 2 0 00-2 2v13a2 2 0 002 2h9a2 2 0 002-2V8l-4.5-4.5z"/><path d="M14 3.5V8h4.5"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  chat: '<path d="M5 5.5h14a1.5 1.5 0 011.5 1.5v8.5A1.5 1.5 0 0119 17h-6.5L8 20.5V17H5a1.5 1.5 0 01-1.5-1.5V7A1.5 1.5 0 015 5.5z"/>',
  folder: '<path d="M3.5 7A1.5 1.5 0 015 5.5h4.2l2 2.2H19A1.5 1.5 0 0120.5 9.2V17a1.5 1.5 0 01-1.5 1.5H5A1.5 1.5 0 013.5 17V7z"/>',
  folderPlus: '<path d="M3.5 7A1.5 1.5 0 015 5.5h4.2l2 2.2H19A1.5 1.5 0 0120.5 9.2V17a1.5 1.5 0 01-1.5 1.5H5A1.5 1.5 0 013.5 17V7z"/><path d="M12 10.5v5M9.5 13h5"/>',
  folderOut: '<path d="M3.5 7A1.5 1.5 0 015 5.5h4.2l2 2.2H19A1.5 1.5 0 0120.5 9.2V17a1.5 1.5 0 01-1.5 1.5H5A1.5 1.5 0 013.5 17V7z"/><path d="M9.5 13h5"/>',
  more: '<circle cx="5.5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18.5" cy="12" r="1.2" fill="currentColor"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.8 12a1.5 1.5 0 001.5 1.4h6.4a1.5 1.5 0 001.5-1.4l.8-12M10 11v5.5M14 11v5.5"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 00-4-4L4 16v4zM13.5 6.5l4 4"/>',
  user: '<circle cx="12" cy="8.5" r="3.7"/><path d="M4.5 20a7.5 7.5 0 0115 0"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4.5 17.5l4.8-4.6 3.4 3.1 2.6-2.4 4.2 3.9"/>',
  download: '<path d="M12 4.5v10M7.5 10.5l4.5 4.5 4.5-4.5M5 19.5h14"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="9" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5"/>',
  external: '<path d="M13 5h6v6M19 5l-8.5 8.5M10 6.5H6.5A1.5 1.5 0 005 8v9.5A1.5 1.5 0 006.5 19H16a1.5 1.5 0 001.5-1.5V14"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
  gauge: '<path d="M4.5 17a8 8 0 1115 0"/><path d="M12 14l3.5-4.5"/><circle cx="12" cy="14.5" r="1.2"/>',
  replay: '<path d="M4.5 12a7.5 7.5 0 107.5-7.5c-2.3 0-4.3 1-5.8 2.6L4.5 9"/><path d="M4.5 4.5V9H9"/>',
  expand: '<path d="M9 4.5H4.5V9M15 4.5h4.5V9M9 19.5H4.5V15M15 19.5h4.5V15"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  cap: '<path d="M2.5 9.5L12 5l9.5 4.5L12 14 2.5 9.5z"/><path d="M6.5 11.8V16c1.5 1.4 3.4 2 5.5 2s4-.6 5.5-2v-4.2M21.5 9.5V15"/>',
  cards: '<rect x="3.5" y="7.5" width="13" height="12" rx="2"/><path d="M7.5 7.5V6a1.5 1.5 0 011.5-1.5h10A1.5 1.5 0 0120.5 6v9a1.5 1.5 0 01-1.5 1.5h-2.5"/>',
  quiz: '<rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M8 9l1.5 1.5L12.5 7.5M8 15.5l1.5 1.5 3-3M15.5 9.5h1M15.5 16h1"/>',
  notes: '<path d="M6 3.5h9l4 4V19a1.5 1.5 0 01-1.5 1.5H6A1.5 1.5 0 014.5 19V5A1.5 1.5 0 016 3.5z"/><path d="M8.5 10h7M8.5 13.5h7M8.5 17h4"/>',
  bulb: '<path d="M9 17.5h6M10 20.5h4M12 3.5a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0012 3.5z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  logout: '<path d="M14 4.5h3.5A1.5 1.5 0 0119 6v12a1.5 1.5 0 01-1.5 1.5H14M10 8l-4 4 4 4M6 12h9"/>',
  pin: '<path d="M9.5 4.5h5l-.8 5.2 3.3 3.3H7l3.3-3.3-.8-5.2zM12 13v6.5"/>',
  retry: '<path d="M19.5 12a7.5 7.5 0 11-2.2-5.3M19.5 4.5v4.2h-4.2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
  sparkle: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9-1.9 5.1-1.9-5.1-5.1-1.9 5.1-1.9zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  list: '<path d="M9 6.5h10.5M9 12h10.5M9 17.5h10.5"/><circle cx="5" cy="6.5" r="1"/><circle cx="5" cy="12" r="1"/><circle cx="5" cy="17.5" r="1"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  chart: '<path d="M4.5 19.5h15"/><rect x="6" y="11" width="3" height="6.5" rx="1"/><rect x="11" y="6.5" width="3" height="11" rx="1"/><rect x="16" y="13.5" width="3" height="4" rx="1"/>',
  bolt: '<path d="M13 3.5L5.5 13.5h6l-1 7 7.5-10h-6z"/>',
  brain: '<path d="M9 4.5a3 3 0 00-3 3v.3A3 3 0 004 10.5a3 3 0 001 2.2 3 3 0 00.5 4.3A3 3 0 009 19.5a2.5 2.5 0 003-1V6a2.5 2.5 0 00-3-1.5z"/><path d="M15 4.5a3 3 0 013 3v.3a3 3 0 012 2.7 3 3 0 01-1 2.2 3 3 0 01-.5 4.3 3 3 0 01-3.5 2.5 2.5 2.5 0 01-3-1"/><path d="M9.5 9.5c1 0 1.7.6 2 1.5M14.5 12.5c-1 0-1.7.6-2 1.5"/>',
  bookmark: '<path d="M7 3.5h10a1 1 0 011 1V20.5l-6-4-6 4V4.5a1 1 0 011-1z"/>',
  shuffle: '<path d="M3.5 7h3.2c2 0 3.2 1 4.3 2.7l2 3.3c1 1.8 2.3 3 4.4 3h3.1M3.5 17h3.2c1.4 0 2.4-.5 3.2-1.4M14 8.4c.8-.9 1.8-1.4 3.2-1.4h3.3M18 4.5L20.5 7 18 9.5M18 14.5l2.5 2.5-2.5 2.5"/>',
};

export const $ = (id) => document.getElementById(id);

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function icon(name, size = 17) {
  const span = el('span', 'ico');
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return span;
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// El almacenamiento local puede no estar disponible (modo privado, página incrustada) o estar lleno.
export const store = {
  get(key) {
    try { return localStorage.getItem(`qlever.${key}`); } catch { return null; }
  },
  set(key, value) {
    try {
      localStorage.setItem(`qlever.${key}`, value);
      return true;
    } catch {
      return false;
    }
  },
  remove(key) {
    try { localStorage.removeItem(`qlever.${key}`); } catch { /* nada que borrar */ }
  },
};

export function dataUrlToBlob(dataUrl) {
  const [head, base64] = dataUrl.split(',');
  const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
  return new Blob([bytes], { type: head.slice(5, head.indexOf(';')) });
}

// Dibuja una imagen (o un lienzo) reducida a `maxSide` de lado como máximo y la devuelve en JPEG.
export function drawScaled(source, maxSide, quality) {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

// Ventanas: se cierran con su botón de cerrar, con Escape o al pulsar fuera. Al abrirse reciben el foco (el tabulador no
// sale de ellas) y al cerrarse lo devuelven a donde estaba. La última que se abre queda encima de las demás.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const returnTo = new WeakMap();
const topModal = () => [...document.querySelectorAll('.modal:not([hidden])')].at(-1);

// `focus`: el control que debe recibir el foco (por defecto, la propia ventana).
export function openModal(modal, focus) {
  if (modal.hidden) returnTo.set(modal, document.activeElement);
  if (modal.nextElementSibling) document.body.append(modal);
  modal.hidden = false;
  const card = modal.querySelector('.modal-card');
  card.scrollTop = 0;
  card.tabIndex = -1;
  (focus ?? card).focus({ preventScroll: true });
}

export function closeModal(modal) {
  if (modal.hidden) return;
  modal.hidden = true;
  const back = returnTo.get(modal);
  returnTo.delete(modal);
  if (back?.isConnected && !topModal()) back.focus({ preventScroll: true });
}

export function wireModal(modal, onClose = () => {}) {
  const close = () => {
    closeModal(modal);
    onClose();
  };
  modal.querySelector('.modal-close').addEventListener('click', close);
  modal.addEventListener('pointerdown', (event) => { if (event.target === modal) close(); });
  return close;
}

// Escape cierra la ventana de arriba (con su propio botón de cerrar) y el tabulador da la vuelta dentro de ella.
document.addEventListener('keydown', (event) => {
  const modal = topModal();
  if (!modal) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    modal.querySelector('.modal-close')?.click();
    return;
  }
  if (event.key !== 'Tab') return;
  const card = modal.querySelector('.modal-card');
  const stops = [...card.querySelectorAll(FOCUSABLE)].filter((node) => node.getClientRects().length);
  const active = document.activeElement;
  const [first] = stops;
  const last = stops.at(-1);
  let next = null;
  if (!first) next = card;
  else if (!card.contains(active)) next = first;
  else if (event.shiftKey && (active === first || active === card)) next = last;
  else if (!event.shiftKey && active === last) next = first;
  if (!next) return;
  event.preventDefault();
  next.focus();
});

// Crea una ventana nueva para los módulos que no tienen la suya en index.html.
// Devuelve { modal, card, heading, body, open(focus), close() }: el contenido va en `body`.
export function createModal({ id, title, lead, className = '', onClose }) {
  const modal = el('div', 'modal');
  modal.hidden = true;
  if (id) modal.id = id;
  const card = el('div', `modal-card ${className}`.trim());
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  const closeBtn = el('button', 'icon-btn modal-close');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Cerrar');
  closeBtn.append(icon('close', 18));
  const heading = el('h2', '', title);
  heading.id = `${id ?? `modal-${uid()}`}-title`;
  card.setAttribute('aria-labelledby', heading.id);
  const body = el('div', 'modal-body');
  card.append(closeBtn, heading);
  if (lead) card.append(el('p', 'modal-lead', lead));
  card.append(body);
  modal.append(card);
  document.body.append(modal);
  const close = wireModal(modal, onClose);
  return { modal, card, heading, body, open: (focus) => openModal(modal, focus), close };
}

let toastTimer = 0;
export function notify(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
}

let closeCurrentMenu = null;

// items: { label, icon, danger?, confirm?, onClick }. Con `confirm`, el primer clic pide confirmación y el segundo ejecuta.
// El foco entra en el menú: se recorre con las flechas y Escape lo cierra y devuelve el foco al botón que lo abrió.
export function openMenu(anchor, items) {
  closeCurrentMenu?.();
  const menu = el('div', 'menu');
  menu.setAttribute('role', 'menu');
  const close = (refocus = false) => {
    menu.remove();
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    anchor.setAttribute('aria-expanded', 'false');
    closeCurrentMenu = null;
    if (refocus && anchor.isConnected) anchor.focus();
  };
  const onOutside = (event) => { if (!menu.contains(event.target)) close(); };
  const onKey = (event) => {
    const buttons = [...menu.children];
    const at = buttons.indexOf(document.activeElement);
    const go = (index) => {
      event.preventDefault();
      buttons[(index + buttons.length) % buttons.length].focus();
    };
    if (event.key === 'Escape') {
      // Solo se cierra el menú, no la ventana que pueda haber debajo.
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'Tab') close(true);
    else if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at < 0 ? -1 : at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(-1);
  };

  for (const item of items) {
    const button = el('button', `menu-item${item.danger ? ' danger' : ''}`);
    button.type = 'button';
    button.setAttribute('role', 'menuitem');
    const label = el('span', '', item.label);
    button.append(icon(item.icon, 16), label);
    let armed = false;
    button.addEventListener('click', () => {
      if (item.confirm && !armed) {
        armed = true;
        label.textContent = item.confirm;
        button.classList.add('armed');
        return;
      }
      close();
      item.onClick();
    });
    menu.append(button);
  }

  document.body.append(menu);
  const rect = anchor.getBoundingClientRect();
  const left = Math.min(rect.left, window.innerWidth - menu.offsetWidth - 10);
  const below = rect.bottom + 6 + menu.offsetHeight < window.innerHeight;
  const top = below ? rect.bottom + 6 : rect.top - menu.offsetHeight - 6;
  menu.style.left = `${Math.max(10, left)}px`;
  menu.style.top = `${Math.max(10, Math.min(top, window.innerHeight - menu.offsetHeight - 10))}px`;
  anchor.setAttribute('aria-expanded', 'true');
  menu.firstElementChild?.focus({ preventScroll: true });
  document.addEventListener('pointerdown', onOutside, true);
  document.addEventListener('keydown', onKey, true);
  closeCurrentMenu = close;
}
