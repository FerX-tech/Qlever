// Movimiento de Qlever: pequeños detalles que necesitan JavaScript. Todo lo visual vive en style.css;
// aquí solo se ponen y quitan clases o variables. Sin bucles de animación: todo responde a eventos.
import { on } from './hooks.js';

const root = document.documentElement;
const body = document.body;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

// Pestaña oculta: se pausan las animaciones en bucle (aurora, orbes) para no gastar batería.
document.addEventListener('visibilitychange', () => root.classList.toggle('paused', document.hidden));

// Cabecera con línea de separación solo cuando la conversación se ha desplazado.
const scroller = document.getElementById('scroller');
let ticking = false;
scroller?.addEventListener('scroll', () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    body.classList.toggle('scrolled', scroller.scrollTop > 4);
  });
}, { passive: true });

// Mientras la persona escribe, el orbe de la bienvenida «escucha» (crece y brilla un poco).
const input = document.getElementById('input');
let typingTimer = 0;
input?.addEventListener('input', () => {
  body.classList.add('typing');
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => body.classList.remove('typing'), 900);
});

// Onda al pulsar los botones principales. Solo una clase y dos variables: no se añade nada al botón.
const RIPPLE = '.send, .primary-btn, .side-new, .ghost-btn, .plan-btn';
document.addEventListener('pointerdown', (event) => {
  if (reduced.matches || event.button > 0) return;
  const button = event.target.closest?.(RIPPLE);
  if (!button || button.disabled) return;
  const rect = button.getBoundingClientRect();
  button.style.setProperty('--rx', `${event.clientX - rect.left}px`);
  button.style.setProperty('--ry', `${event.clientY - rect.top}px`);
  button.style.setProperty('--rs', String(Math.ceil(Math.hypot(rect.width, rect.height) / 5)));
  button.classList.remove('rippling');
  void button.offsetWidth; // reinicia la animación si se pulsa dos veces seguidas
  button.classList.add('rippling');
  clearTimeout(button._rippleTimer);
  button._rippleTimer = setTimeout(() => button.classList.remove('rippling'), 650);
}, { passive: true });

// Cambio de tema: fundido corto de colores en vez de un salto brusco.
let themeTimer = 0;
new MutationObserver(() => {
  if (reduced.matches) return;
  root.classList.add('theme-shift');
  clearTimeout(themeTimer);
  themeTimer = setTimeout(() => root.classList.remove('theme-shift'), 450);
}).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

// Al abrir otro chat, los mensajes entran escalonados desde abajo (los últimos, que son los que se ven, primero).
const thread = document.getElementById('thread');
let swapTimer = 0;
on('chat', () => {
  if (!thread) return;
  const messages = [...thread.querySelectorAll(':scope > .msg:not(.leaving)')].reverse();
  messages.forEach((node, index) => node.style.setProperty('--i', String(index)));
  thread.classList.add('swap');
  clearTimeout(swapTimer);
  swapTimer = setTimeout(() => thread.classList.remove('swap'), 900);
});

// Bloques de código: la cabecera enseña el lenguaje (sale de la clase language-… que deja el Markdown).
function labelCode(md) {
  for (const pre of md?.querySelectorAll('pre:not(.html-code)') ?? []) {
    if (pre.dataset.lang) continue;
    const code = pre.querySelector('code');
    const lang = [...(code?.classList ?? [])].find((name) => name.startsWith('language-'))?.slice(9);
    pre.dataset.lang = lang ? lang.slice(0, 16) : 'código';
  }
}

// Al terminar una respuesta nueva, la Q de la cabecera lo celebra con un pequeño salto.
const brandOrb = document.querySelector('.topbar .q-mark');
on('reply', ({ reply, fresh }) => {
  labelCode(reply?.md);
  if (!fresh || !brandOrb || reduced.matches) return;
  brandOrb.classList.remove('orb-done');
  void brandOrb.offsetWidth;
  brandOrb.classList.add('orb-done');
  setTimeout(() => brandOrb.classList.remove('orb-done'), 750);
});
