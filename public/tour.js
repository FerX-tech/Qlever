// Recorrido guiado: ilumina por turnos las partes clave de Qlever con una explicación corta.
// Se maneja con los botones, con las flechas y con Escape. Los pasos cuyo elemento no se ve (por ejemplo, el panel
// lateral cerrado en el móvil) se saltan.
import { $, el, icon } from './ui.js';

const STEPS = [
  { target: '#input', title: 'Aquí empieza todo', text: 'Escribe tu pregunta y pulsa Intro. Puedes pegar textos largos o arrastrar archivos.' },
  { target: '#picker-btn', title: 'Modelo y esfuerzo', text: 'Tenti para lo rápido, Orys para lo difícil. Más esfuerzo, respuestas más pensadas.' },
  { target: '#attach', title: 'Archivos', text: 'Adjunta fotos, PDF o textos y pregunta sobre ellos.' },
  { target: '#image-mode', title: 'Crear imágenes', text: 'Describe una imagen y elige estilo, formato y colores. También a partir de una foto tuya.' },
  { target: '#study', title: 'Estudiar', text: 'Tarjetas, tests, juegos, resúmenes y un tutor que te guía paso a paso.' },
  { target: '#side-tools', title: 'Tus accesos', text: 'El centro de estudio, tu galería de imágenes y esta guía.' },
  { target: '#chat-search', title: 'Tu historial', text: 'Busca en tus chats, fíjalos arriba y ordénalos en carpetas.' },
  { target: '#usage', title: 'Tu plan y tu uso', text: 'Cuánto llevas de tu límite diario, semanal y de cada modelo (0–100 %) y cuándo se renueva.' },
  { target: '#incognito', title: 'Modo incógnito', text: 'Habla sin que se guarde nada en el historial.' },
];

const visible = (node) => {
  if (!node) return false;
  const rect = node.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < innerWidth && getComputedStyle(node).visibility !== 'hidden';
};

let active = null;

export function startTour() {
  if (active) return;
  const steps = STEPS.filter((step) => visible(document.querySelector(step.target)));
  if (!steps.length) return;
  const returnFocus = document.activeElement;
  const root = el('div', 'tour');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Recorrido por Qlever');
  const spot = el('div', 'tour-spot');
  const card = el('div', 'tour-card');
  card.setAttribute('aria-live', 'polite');
  const count = el('span', 'tour-count');
  const title = el('b', 'tour-title');
  const text = el('p', 'tour-text');
  const dots = el('div', 'tour-dots');
  steps.forEach(() => dots.append(el('i', '')));
  const back = el('button', 'link-btn', 'Atrás');
  const next = el('button', 'primary-btn tour-next');
  const skip = el('button', 'icon-btn tour-skip');
  skip.setAttribute('aria-label', 'Terminar el recorrido');
  skip.append(icon('close', 16));
  for (const b of [back, next, skip]) b.type = 'button';
  const nav = el('div', 'tour-nav');
  nav.append(dots, back, next);
  card.append(skip, count, title, text, nav);
  root.append(spot, card);
  document.body.append(root);
  let index = 0;

  function place() {
    const target = document.querySelector(steps[index].target);
    const rect = target.getBoundingClientRect();
    const pad = 8;
    const box = { x: rect.left - pad, y: rect.top - pad, w: rect.width + pad * 2, h: rect.height + pad * 2 };
    Object.assign(spot.style, { transform: `translate(${box.x}px, ${box.y}px)`, width: `${box.w}px`, height: `${box.h}px` });
    // La tarjeta va debajo del elemento si cabe; si no, encima. Siempre dentro de la pantalla.
    const cw = Math.min(320, innerWidth - 24);
    const ch = card.offsetHeight || 170;
    const below = box.y + box.h + 14;
    const top = below + ch < innerHeight - 12 ? below : Math.max(12, box.y - ch - 14);
    const left = Math.min(Math.max(12, box.x + box.w / 2 - cw / 2), innerWidth - cw - 12);
    Object.assign(card.style, { width: `${cw}px`, transform: `translate(${left}px, ${top}px)` });
  }

  function show(i) {
    index = i;
    const step = steps[i];
    count.textContent = `${i + 1} de ${steps.length}`;
    title.textContent = step.title;
    text.textContent = step.text;
    [...dots.children].forEach((dot, d) => dot.classList.toggle('on', d === i));
    back.hidden = i === 0;
    next.textContent = i === steps.length - 1 ? '¡Listo!' : 'Siguiente';
    card.classList.remove('swap');
    void card.offsetWidth;
    card.classList.add('swap');
    place();
    requestAnimationFrame(place); // la altura de la tarjeta cambia con el texto
    next.focus({ preventScroll: true });
  }

  function end() {
    removeEventListener('resize', place);
    document.removeEventListener('keydown', keys, true);
    root.classList.add('leaving');
    setTimeout(() => root.remove(), 220);
    active = null;
    if (returnFocus instanceof HTMLElement) returnFocus.focus({ preventScroll: true });
  }

  function keys(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      end();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (index < steps.length - 1) show(index + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (index > 0) show(index - 1);
    } else if (event.key === 'Tab') {
      // El foco se queda dentro de la tarjeta.
      const items = [...card.querySelectorAll('button:not([hidden])')];
      const at = items.indexOf(document.activeElement);
      event.preventDefault();
      items[(at + (event.shiftKey ? -1 : 1) + items.length) % items.length].focus();
    }
  }

  next.addEventListener('click', () => (index < steps.length - 1 ? show(index + 1) : end()));
  back.addEventListener('click', () => show(index - 1));
  skip.addEventListener('click', end);
  spot.addEventListener('click', () => (index < steps.length - 1 ? show(index + 1) : end()));
  addEventListener('resize', place);
  document.addEventListener('keydown', keys, true);
  active = root;
  show(0);
  $('input')?.blur();
}
