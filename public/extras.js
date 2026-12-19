// Extras de información: datos de cada respuesta, preferencias de apariencia, atajos de teclado y el acceso a
// «Novedades y guía» (el contenido de esa ventana está en guide.js).
import { app, addSideTool, on } from './hooks.js';
import { openGuide, VERSION } from './guide.js';
import { $, el, icon, store } from './ui.js';

export { VERSION, addNews } from './guide.js';

/* ---------- Apariencia: tema, color, tamaño del texto y animaciones ---------- */

// Cada preferencia se guarda en el dispositivo y se aplica como atributo de <html> (las reglas están en extras.css).
export const APPEARANCE = {
  tema: { attr: 'theme', fallback: 'auto' },
  acento: { attr: 'accent', fallback: 'qlever' },
  texto: { attr: 'text', fallback: 'normal' },
  movimiento: { attr: 'motion', fallback: 'full' },
};

export const getPref = (key) => store.get(key) ?? APPEARANCE[key].fallback;

function applyPref(key, value) {
  const { attr, fallback } = APPEARANCE[key];
  const root = document.documentElement;
  // El tema «auto» y los valores por defecto no llevan atributo: así manda el estilo de siempre.
  if (value === fallback || (key === 'tema' && value === 'auto')) delete root.dataset[attr];
  else root.dataset[attr] = value;
  if (key === 'tema') {
    const dark = value === 'dark' || (value !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b0d14' : '#f5f4f9');
  }
}

// Devuelve false si no se pudo guardar (se aplica igualmente mientras la página siga abierta).
export function setPref(key, value) {
  applyPref(key, value);
  return store.set(key, value);
}

for (const key of Object.keys(APPEARANCE)) applyPref(key, getPref(key));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyPref('tema', getPref('tema')));

/* ---------- Datos de cada respuesta ---------- */

const seconds = (ms) => `${(Math.max(ms, 100) / 1000).toLocaleString('es-ES', { maximumFractionDigits: ms < 10000 ? 1 : 0 })} s`;
const words = (text) => (text.match(/[\p{L}\p{N}]+/gu) ?? []).length;

function describe(message) {
  const lines = [];
  if (message.tag) lines.push(['Modelo y esfuerzo', message.tag.split(' · ').map((part) => part.charAt(0) + part.slice(1).toLowerCase()).join(' · ')]);
  if (message.meta?.ms) lines.push(['Tiempo', seconds(message.meta.ms)]);
  if (message.meta?.cost) lines.push(['Gasto', message.meta.cost === 1 ? 'Normal (×1)' : `×${message.meta.cost}`]);
  const count = words(message.content ?? '');
  if (count) lines.push(['Longitud', `${count.toLocaleString('es-ES')} palabras · ${Math.max(1, Math.round(count / 220))} min de lectura`]);
  return lines;
}

on('reply', ({ reply, message }) => {
  if (!message.meta?.ms) return;
  const tag = reply.content.querySelector(':scope > .meta');
  if (tag && !tag.querySelector('.meta-time')) tag.append(el('span', 'meta-time', ` · ${seconds(message.meta.ms)}`));
});

on('actions', ({ actions, message }) => {
  const lines = describe(message);
  if (lines.length < 2) return;
  const button = el('button', 'icon-btn info-btn');
  button.type = 'button';
  button.setAttribute('aria-label', 'Información de la respuesta');
  button.setAttribute('aria-expanded', 'false');
  button.title = 'Información';
  button.append(icon('info', 16));
  let panel = null;
  button.addEventListener('click', () => {
    if (panel) {
      panel.remove();
      panel = null;
      button.setAttribute('aria-expanded', 'false');
      return;
    }
    panel = el('dl', 'reply-info');
    for (const [term, value] of lines) panel.append(el('dt', '', term), el('dd', '', value));
    actions.after(panel);
    button.setAttribute('aria-expanded', 'true');
  });
  actions.append(button);
});

/* ---------- Atajos de teclado ---------- */

const typing = (target) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
const blocked = () => document.querySelector('.modal:not([hidden]), .menu:not([hidden]), #picker:not([hidden]), .tour');

document.addEventListener('keydown', (event) => {
  if (event.defaultPrevented || event.isComposing) return;
  const mod = event.metaKey || event.ctrlKey;
  const key = event.key.toLowerCase();
  if (mod && !event.shiftKey && !event.altKey && key === 'k') {
    if (blocked()) return;
    event.preventDefault();
    if (window.matchMedia('(max-width: 860px)').matches && !document.body.classList.contains('side-open')) $('side-toggle')?.click();
    $('chat-search')?.focus();
    $('chat-search')?.select();
  } else if (mod && event.shiftKey && !event.altKey && key === 'o') {
    if (blocked()) return;
    event.preventDefault();
    $('new-chat')?.click();
  } else if (mod && !event.shiftKey && !event.altKey && event.key === '/') {
    if (blocked()) return;
    event.preventDefault();
    openGuide('keys');
  } else if (event.key === '/' && !mod && !event.altKey && !typing(event.target) && !blocked()) {
    event.preventDefault();
    $('input')?.focus();
  }
});

/* ---------- Acceso lateral ---------- */

let sideButton = null;

export function initExtras() {
  sideButton = addSideTool({ label: 'Novedades y guía', icon: 'sparkle', onClick: () => openGuide() });
  if (store.get('novedades') !== VERSION) sideButton.classList.add('has-news');
  on('guideseen', () => sideButton?.classList.remove('has-news'));
  app.openGuide = openGuide;
}
