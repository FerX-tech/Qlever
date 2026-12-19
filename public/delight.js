// Detalles nuevos de Qlever: «Otras ideas» en la bienvenida, respuestas guardadas («Guardados») y pequeñas animaciones
// que necesitan JavaScript (inclinación de tarjetas, barra de lectura, despegue del botón de enviar).
import { addSideTool, app, on } from './hooks.js';
import { getChat } from './library.js';
import { $, createModal, el, icon, notify, store, uid } from './ui.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'calm';

/* ---------- Otras ideas: la bienvenida cambia sus propuestas ---------- */

const IDEAS = [
  { icon: 'bulb', title: 'Explícame algo', sub: 'Cómo funciona la IA, en sencillo', prompt: 'Explícame cómo funciona la inteligencia artificial, de forma sencilla.' },
  { icon: 'sparkle', title: 'Dame ideas', sub: 'Planes para el fin de semana', prompt: 'Dame 5 ideas originales para un proyecto de fin de semana.' },
  { icon: 'edit', title: 'Escribe por mí', sub: 'Un correo formal para una reunión', prompt: 'Ayúdame a escribir un correo formal para pedir una reunión.' },
  { icon: 'chart', title: 'Compara con datos', sub: 'Las ciudades más pobladas de Europa', prompt: 'Compárame en un gráfico la población de las 6 ciudades más pobladas de Europa.' },
  { icon: 'calendar', title: 'Organiza mi semana', sub: 'Un horario de estudio realista', prompt: 'Hazme un horario de estudio realista para esta semana: 3 horas al día, con descansos.' },
  { icon: 'list', title: 'Paso a paso', sub: 'La receta de la tortilla de patatas', prompt: 'Dame la receta de la tortilla de patatas paso a paso.' },
  { icon: 'bolt', title: 'Programa conmigo', sub: 'Un juego de adivinar el número', prompt: 'Escribe en JavaScript un juego de adivinar un número del 1 al 100, con pistas de mayor o menor.' },
  { icon: 'cap', title: 'Ponme a prueba', sub: 'Un test sobre el sistema solar', prompt: 'Hazme un test de práctica de 5 preguntas sobre el sistema solar.' },
  { icon: 'image', title: 'Crea una imagen', sub: 'Un faro bajo la aurora boreal', image: 'Un faro en un acantilado bajo una aurora boreal, con el mar en calma' },
  { icon: 'search', title: 'Resúmeme un tema', sub: 'La Revolución Francesa en 2 minutos', prompt: 'Resúmeme la Revolución Francesa para leerlo en 2 minutos, con una línea de tiempo.' },
  { icon: 'notes', title: 'Mejora mi texto', sub: 'Que suene más profesional', prompt: 'Voy a pegarte un texto: mejóralo para que suene más profesional y claro, sin cambiar lo que dice.' },
  { icon: 'pin', title: 'Planifica un viaje', sub: '3 días en Lisboa con poco dinero', prompt: 'Planifícame 3 días en Lisboa con poco presupuesto: qué ver, dónde comer y cómo moverme.' },
  { icon: 'quiz', title: 'Decide por mí', sub: '¿Portátil o tableta para estudiar?', prompt: '¿Qué me conviene más para estudiar, un portátil o una tableta? Compáralos en una tabla y dame una recomendación.' },
  { icon: 'cards', title: 'Aprende idiomas', sub: '10 frases útiles en inglés para viajar', prompt: 'Dame 10 frases útiles en inglés para viajar, con su traducción y cómo se pronuncian.' },
  { icon: 'image', title: 'Diseña un logo', sub: 'Para una cafetería de barrio', image: 'Logotipo para una cafetería de barrio llamada «Grano», cálido y sencillo', style: 'logo' },
  { icon: 'sparkle', title: 'Cuéntame algo curioso', sub: 'Un dato que no sabías', prompt: 'Cuéntame 3 datos curiosos y poco conocidos sobre el océano, explicando por qué pasan.' },
];

let shown = IDEAS.slice(0, 3).map((idea) => idea.prompt);

function fillChip(chip, idea) {
  // La tarjeta lleva el dibujo como <svg> suelto (sus estilos dependen de eso).
  const svg = icon(idea.icon, 20).querySelector('svg');
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  chip.querySelector(':scope > svg')?.replaceWith(svg);
  const text = chip.querySelector(':scope > span');
  text.replaceChildren(el('b', '', idea.title), el('small', '', idea.sub));
  chip.dataset.prompt = idea.prompt ?? '';
  chip.dataset.image = idea.image ?? '';
  chip.dataset.style = idea.style ?? '';
}

function shuffleIdeas(button) {
  const chips = [...document.querySelectorAll('#welcome .chip:not([data-action])')];
  const fresh = IDEAS.filter((idea) => !shown.includes(idea.prompt ?? idea.image));
  const pick = [];
  while (pick.length < chips.length && fresh.length) pick.push(...fresh.splice(Math.floor(Math.random() * fresh.length), 1));
  shown = pick.map((idea) => idea.prompt ?? idea.image);
  button.classList.remove('spin');
  void button.offsetWidth;
  button.classList.add('spin');
  chips.forEach((chip, i) => {
    if (reduced()) return fillChip(chip, pick[i]);
    chip.classList.remove('flip-in');
    chip.classList.add('flip-out');
    chip.style.setProperty('--fd', `${i * 70}ms`);
    setTimeout(() => {
      fillChip(chip, pick[i]);
      chip.classList.remove('flip-out');
      void chip.offsetWidth;
      chip.classList.add('flip-in');
    }, 230 + i * 70);
  });
}

function setupIdeas() {
  const chips = document.querySelector('#welcome .chips');
  if (!chips) return;
  // Una propuesta de imagen abre el modo imagen con la descripción escrita: se envía con un clic.
  chips.addEventListener('click', (event) => {
    const chip = event.target.closest('.chip');
    if (!chip?.dataset.image) return;
    event.stopImmediatePropagation();
    app.sendImage?.(chip.dataset.image, chip.dataset.style ? { style: chip.dataset.style } : {});
  }, true);
  const more = el('button', 'ideas-more');
  more.type = 'button';
  more.append(icon('shuffle', 16), el('span', '', 'Otras ideas'));
  more.addEventListener('click', () => shuffleIdeas(more));
  chips.after(more);
}

/* ---------- Inclinación 3D de las tarjetas al pasar el ratón ---------- */

function tilt(selector, max = 6) {
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || reduced()) return;
    const card = event.target.closest?.(selector);
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    card.style.setProperty('--tx', `${(-y * max).toFixed(2)}deg`);
    card.style.setProperty('--ty', `${(x * max).toFixed(2)}deg`);
    card.style.setProperty('--sx', `${((x + 0.5) * 100).toFixed(1)}%`);
    card.style.setProperty('--sy', `${((y + 0.5) * 100).toFixed(1)}%`);
    card.classList.add('tilting');
  }, { passive: true });
  document.addEventListener('pointerout', (event) => {
    const card = event.target.closest?.(selector);
    if (card && !card.contains(event.relatedTarget)) {
      card.classList.remove('tilting');
      card.style.removeProperty('--tx');
      card.style.removeProperty('--ty');
    }
  }, { passive: true });
}

/* ---------- Barra de lectura: cuánto de la conversación llevas ---------- */

function setupProgress() {
  const scroller = $('scroller');
  const header = document.querySelector('header.topbar');
  if (!scroller || !header) return;
  const bar = el('span', 'read-progress');
  bar.setAttribute('aria-hidden', 'true');
  header.append(bar);
  let frame = 0;
  const update = () => {
    frame = 0;
    const room = scroller.scrollHeight - scroller.clientHeight;
    bar.style.setProperty('--read', room > 200 ? (scroller.scrollTop / room).toFixed(4) : '0');
    bar.classList.toggle('on', room > 200);
  };
  scroller.addEventListener('scroll', () => { frame ||= requestAnimationFrame(update); }, { passive: true });
  new ResizeObserver(() => { frame ||= requestAnimationFrame(update); }).observe($('thread'));
}

/* ---------- El botón de enviar «despega» ---------- */

function setupLaunch() {
  const send = $('send');
  $('composer')?.addEventListener('submit', () => {
    if (reduced() || document.body.classList.contains('busy')) return;
    send.classList.remove('launch');
    void send.offsetWidth;
    send.classList.add('launch');
  });
  send?.addEventListener('animationend', () => send.classList.remove('launch'));
}

/* ---------- Guardados: respuestas que quieres tener a mano ---------- */

let owner = 'invitado';
const key = () => `saved.${owner}`;
const readSaved = () => {
  try { return JSON.parse(store.get(key())) ?? []; } catch { return []; }
};
const writeSaved = (list) => store.set(key(), JSON.stringify(list.slice(0, 200)));

function titleOf(text) {
  const line = text.replace(/```[\s\S]*?```/g, ' ').split('\n').map((l) => l.replace(/^[#>*\-\s\d.|]+/, '').trim()).find((l) => l.length > 3) ?? 'Respuesta';
  return line.length > 90 ? `${line.slice(0, 88)}…` : line;
}

let view = null;
function savedView() {
  if (view) return view;
  const modal = createModal({ id: 'saved-modal', title: 'Guardados', lead: 'Las respuestas que guardas con el marcador. Se quedan en este dispositivo.', className: 'saved-card' });
  const list = el('ul', 'saved-list');
  const empty = el('div', 'saved-empty');
  const art = el('span', 'saved-empty-art');
  art.append(icon('bookmark', 30));
  empty.append(art, el('h3', '', 'Aún no has guardado nada'), el('p', '', 'Pulsa el marcador bajo una respuesta para tenerla siempre a mano aquí.'));
  modal.body.append(list, empty);
  view = { modal, list, empty };
  return view;
}

function renderSaved() {
  const { list, empty } = savedView();
  const items = readSaved();
  list.replaceChildren();
  empty.hidden = items.length > 0;
  items.forEach((item, i) => {
    const li = el('li', 'saved-item');
    li.style.setProperty('--i', String(Math.min(i, 12)));
    const head = el('div', 'saved-head');
    head.append(el('b', '', item.title), el('time', '', new Date(item.at).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })));
    // Si la respuesta es tan corta como el título, no se repite debajo.
    const rest = item.text.trim() === item.title ? '' : item.text;
    const body = el('p', 'saved-text', rest.length > 280 ? `${rest.slice(0, 278)}…` : rest);
    body.hidden = !rest;
    const actions = el('div', 'saved-actions');
    const button = (label, iconName, onClick) => {
      const b = el('button', 'saved-btn');
      b.type = 'button';
      b.append(icon(iconName, 15), el('span', '', label));
      b.addEventListener('click', onClick);
      actions.append(b);
      return b;
    };
    if (item.chatId && getChat(item.chatId)) {
      button('Abrir chat', 'chat', () => {
        view.modal.close();
        app.openChat?.(item.chatId);
      });
    }
    button('Copiar', 'copy', async () => {
      try {
        await navigator.clipboard.writeText(item.text);
        notify('Respuesta copiada.');
      } catch {
        notify('No se pudo copiar. Ábrela y cópiala desde el chat.');
      }
    });
    button('Quitar', 'trash', () => {
      li.classList.add('leaving');
      setTimeout(() => {
        writeSaved(readSaved().filter((entry) => entry.id !== item.id));
        renderSaved();
        syncButtons();
      }, reduced() ? 0 : 260);
    });
    li.append(head, body, actions);
    list.append(li);
  });
}

function openSaved() {
  renderSaved();
  savedView().modal.open();
}

const buttons = new Map(); // botón → mensaje, para actualizar el estado si se quita desde la lista
function paint(button, saved) {
  button.classList.toggle('on', saved);
  button.setAttribute('aria-pressed', String(saved));
  button.title = saved ? 'Quitar de Guardados' : 'Guardar respuesta';
  button.setAttribute('aria-label', button.title);
}
function syncButtons() {
  const ids = new Set(readSaved().map((item) => item.id));
  for (const [button, message] of buttons) {
    if (!button.isConnected) buttons.delete(button);
    else paint(button, Boolean(message.savedId && ids.has(message.savedId)));
  }
}

on('actions', ({ actions, message }) => {
  if (message.role !== 'assistant' || !message.content?.trim() || message.image) return;
  const button = el('button', 'icon-btn save-btn');
  button.type = 'button';
  button.append(icon('bookmark', 16));
  const isSaved = () => Boolean(message.savedId && readSaved().some((item) => item.id === message.savedId));
  paint(button, isSaved());
  buttons.set(button, message);
  button.addEventListener('click', () => {
    const list = readSaved();
    if (isSaved()) {
      writeSaved(list.filter((item) => item.id !== message.savedId));
      paint(button, false);
      notify('Quitada de Guardados.');
      return;
    }
    const chat = app.chat?.();
    const incognito = document.body.classList.contains('incognito');
    message.savedId = uid();
    const entry = { id: message.savedId, title: titleOf(message.content), text: message.content.slice(0, 20000), chatId: incognito ? null : chat?.id ?? null, at: Date.now() };
    if (!writeSaved([entry, ...list])) {
      notify('No hay espacio para guardar más. Quita alguna respuesta de Guardados.');
      return;
    }
    if (!incognito) app.persist?.();
    paint(button, true);
    if (!reduced()) {
      button.classList.remove('pop');
      void button.offsetWidth;
      button.classList.add('pop');
    }
    notify('Guardada. La tienes en «Guardados», en el panel lateral.');
  });
  actions.append(button);
});

on('account', ({ user }) => {
  owner = user?.id ?? 'invitado';
  syncButtons();
});

/* ---------- Arranque ---------- */

setupIdeas();
tilt('.chip', 7);
tilt('.gen-image .gi-open', 5);
setupProgress();
setupLaunch();
addSideTool({ label: 'Guardados', icon: 'bookmark', onClick: openSaved });
