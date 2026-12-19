// Centro de estudio: racha, nivel, objetivo diario y lo que toca hoy; las actividades guardadas, con su dominio y su
// próximo repaso; los logros; y las sesiones de repaso y los juegos, dentro de la propia ventana.
import * as billing from './billing.js';
import { addSideTool, app, on } from './hooks.js';
import { $, createModal, el, icon, openMenu } from './ui.js';
import { getTool } from './study.js';
import * as data from './studystore.js';
import { button, grade10, nounOf, plural, shuffle } from './studykit.js';
import { play } from './studyplay.js';

const CREATE = ['cards', 'quiz', 'tf', 'pairs', 'gaps', 'map'];
const TODAY_MAX = 60; // tarjetas como mucho en el repaso de hoy, para que sea una sesión razonable

let hub = null;
let view = 'home';
let sideButton = null;
let badge = null;

function ensure() {
  if (hub) return hub;
  // Al cerrar se vacía el contenido: así se paran los relojes de un examen o de las parejas que quedaran a medias.
  hub = createModal({ id: 'study-hub', title: 'Centro de estudio', className: 'hub-card', onClose: () => { view = 'home'; hub.main.replaceChildren(); } });
  const kicker = el('span', 'hub-kicker');
  kicker.append(icon('books', 14), el('span', '', 'Tu estudio'));
  hub.card.insertBefore(kicker, hub.heading);
  hub.stats = el('div', 'hub-stats');
  hub.main = el('div', 'hub-main');
  hub.body.append(hub.stats, hub.main);
  return hub;
}

/* ---------- Fechas y textos ---------- */

function dueLabel(item) {
  const day = data.nextDue(item);
  if (item.kind !== 'cards' && !item.plays) return 'Sin estrenar';
  if (!day) return '';
  const days = data.daysUntil(day);
  if (days <= 0) return item.kind === 'cards' ? `${data.dueOf(item).length} para hoy` : 'Toca hoy';
  if (days === 1) return 'Toca mañana';
  if (days < 7) return `Toca en ${days} días`;
  const date = new Date(`${day}T12:00:00`);
  return `Toca el ${date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
}

const percent = (ratio) => `${Math.round(ratio * 100)} %`;

/* ---------- Cabecera: racha, nivel, objetivo y pendientes ---------- */

function stat(className, iconName, value, label, sub) {
  const tile = el('div', `hub-stat ${className}`);
  const mark = el('span', 'hub-stat-icon');
  mark.append(icon(iconName, 18));
  const text = el('div', 'hub-stat-text');
  text.append(el('b', 'hub-stat-value', value), el('span', 'hub-stat-label', label));
  if (sub) text.append(sub);
  tile.append(mark, text);
  return tile;
}

function renderStats() {
  const stats = data.stats();
  const run = data.streak();
  const level = data.levelOf();
  const today = data.todayXp();
  const due = data.dueCards().length;

  const streak = stat('streak', 'flame', String(run), run === 1 ? 'día seguido' : 'días seguidos', el('span', 'hub-stat-sub', today ? 'Hoy ya cuenta' : run ? 'Estudia hoy para no perderla' : 'Empieza hoy tu racha'));
  streak.classList.toggle('lit', today > 0);

  const bar = el('span', 'hub-level-bar');
  const fill = el('i');
  fill.style.width = percent(level.into / level.need).replace(' ', '');
  bar.append(fill);
  const lvl = stat('level', 'bolt', `Nivel ${level.level}`, level.name, bar);
  lvl.querySelector('.hub-stat-text').append(el('span', 'hub-stat-sub', `${level.into.toLocaleString('es-ES')} / ${level.need.toLocaleString('es-ES')} XP · ${stats.xp.toLocaleString('es-ES')} en total`));
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', `${level.into} de ${level.need} puntos para el nivel ${level.level + 1}`);

  // El objetivo diario es un anillo; al pulsarlo se elige otro objetivo.
  const goal = el('button', 'hub-stat goal');
  goal.type = 'button';
  const ratio = Math.min(1, today / stats.goal);
  const ring = el('span', 'hub-ring');
  ring.style.setProperty('--ratio', ratio);
  ring.classList.toggle('full', ratio >= 1);
  ring.append(ratio >= 1 ? icon('check', 18) : el('b', '', percent(ratio).replace(' %', '%')));
  const goalText = el('div', 'hub-stat-text');
  goalText.append(el('b', 'hub-stat-value', `${today} / ${stats.goal} XP`), el('span', 'hub-stat-label', 'Objetivo de hoy'), el('span', 'hub-stat-sub', 'Cambiar objetivo'));
  goal.append(ring, goalText);
  goal.setAttribute('aria-label', `Objetivo de hoy: ${today} de ${stats.goal} puntos. Cambiar objetivo`);
  goal.setAttribute('aria-haspopup', 'menu');
  goal.addEventListener('click', () => openMenu(goal, data.GOALS.map((option) => ({
    label: `${option.label} · ${option.xp} XP al día`,
    icon: option.xp === stats.goal ? 'check' : 'target',
    onClick: () => data.setGoal(option.xp),
  }))));

  const pending = stat('due', 'cards', due.toLocaleString('es-ES'), due === 1 ? 'tarjeta para hoy' : 'tarjetas para hoy');
  hub.stats.replaceChildren(streak, lvl, goal, pending);
}

/* ---------- Inicio ---------- */

function emptyState() {
  const box = el('div', 'hub-empty');
  const orb = el('span', 'orb orb-md');
  orb.setAttribute('aria-hidden', 'true');
  const actions = el('div', 'hub-row');
  const more = button('Otras actividades', '', () => createMenu(more), 'plus');
  more.setAttribute('aria-haspopup', 'menu');
  actions.append(button('Crear mis primeras tarjetas', 'primary', () => create('cards'), 'cards'), more);
  box.append(orb, el('h3', '', 'Tu estudio empieza aquí'), el('p', '', 'Pide a Qlever tarjetas, un test o un juego sobre cualquier tema y guárdalo con un toque.'), el('p', '', 'Aquí lo repasarás justo cuando toca, sumando racha y experiencia.'), actions);
  return box;
}

function todayCard() {
  const due = data.dueCards();
  const box = el('div', `hub-today${due.length ? '' : ' calm'}`);
  const text = el('div', 'hub-today-text');
  if (due.length) {
    const decks = new Set(due.map((card) => card.deck)).size;
    const minutes = Math.max(1, Math.round((Math.min(due.length, TODAY_MAX) * 12) / 60));
    const orb = el('span', 'orb orb-md');
    orb.setAttribute('aria-hidden', 'true');
    text.append(el('span', 'hub-today-kicker', 'Para hoy'), el('b', '', `${plural(due.length, ['tarjeta te espera', 'tarjetas te esperan'])}`), el('span', '', `De ${plural(decks, ['mazo', 'mazos'])} · unos ${minutes} min`));
    box.append(orb, text, button('Repasar ahora', 'primary big', reviewToday, 'play'));
  } else {
    const mark = el('span', 'hub-today-mark');
    mark.append(icon('check', 24));
    text.append(el('span', 'hub-today-kicker', 'Para hoy'), el('b', '', 'Todo al día'), el('span', '', 'No te toca repasar ninguna tarjeta. Prueba un juego o crea algo nuevo.'));
    box.append(mark, text);
  }
  return box;
}

function continueRow() {
  const recent = [...data.items()].filter((item) => item.lastAt).sort((a, b) => b.lastAt - a.lastAt).slice(0, 3);
  if (!recent.length) return null;
  const section = el('section', 'hub-section');
  section.append(el('h3', 'hub-h', 'Continuar'));
  const row = el('div', 'hub-continue');
  for (const item of recent) {
    const tile = el('button', 'hub-tile');
    tile.type = 'button';
    tile.dataset.kind = item.kind;
    const mark = el('span', 'hub-kind');
    mark.append(icon(data.KINDS[item.kind].icon, 16));
    const text = el('span', 'hub-tile-text');
    text.append(el('b', '', item.title), el('span', '', dueLabel(item)));
    tile.append(mark, text, icon('play', 14));
    tile.setAttribute('aria-label', `${data.KINDS[item.kind].verb}: ${item.title}`);
    tile.addEventListener('click', () => openItem(item.id));
    row.append(tile);
  }
  section.append(row);
  return section;
}

function itemRow(item) {
  const row = el('li', 'hub-item');
  row.dataset.kind = item.kind;
  row.dataset.id = item.id;
  const mark = el('span', 'hub-kind');
  mark.append(icon(data.KINDS[item.kind].icon, 18));
  const main = el('div', 'hub-item-main');
  const title = el('b', 'hub-item-title', item.title);
  const kind = data.KINDS[item.kind];
  const meta = el('span', 'hub-item-meta', `${kind.label} · ${nounOf(item.kind, item.data.items.length)} · ${dueLabel(item)}`);
  main.append(title, meta);
  if (item.kind === 'cards') {
    const value = data.mastery(item);
    const meter = el('span', 'hub-meter');
    const fill = el('i');
    fill.style.width = `${Math.round(value * 100)}%`;
    meter.append(fill);
    const line = el('span', 'hub-item-score');
    line.append(meter, el('span', '', `Dominio ${percent(value)}`));
    main.append(line);
  } else if (item.kind !== 'map' && item.best !== null) {
    main.append(el('span', 'hub-item-score best', `Mejor nota ${grade10(item.best)}`));
  } else if (item.kind === 'map' && item.plays) {
    main.append(el('span', 'hub-item-score best', 'Repasado'));
  }
  const go = button(kind.verb, 'primary small', () => openItem(item.id), 'play');
  go.setAttribute('aria-label', `${kind.verb}: ${item.title}`);
  const more = el('button', 'study-icon');
  more.type = 'button';
  more.setAttribute('aria-label', `Más opciones de ${item.title}`);
  more.setAttribute('aria-haspopup', 'menu');
  more.append(icon('more', 18));
  more.addEventListener('click', () => openMenu(more, [
    { label: 'Renombrar', icon: 'edit', onClick: () => rename(row, title, item) },
    { label: 'Eliminar', icon: 'trash', danger: true, confirm: 'Pulsa otra vez para eliminar', onClick: () => remove(item) },
  ]));
  row.append(mark, main, go, more);
  return row;
}

function rename(row, title, item) {
  const input = el('input', 'hub-rename');
  input.type = 'text';
  input.value = item.title;
  input.maxLength = 120;
  input.setAttribute('aria-label', 'Nuevo nombre');
  let finished = false;
  const finish = (keep) => {
    if (finished) return;
    finished = true;
    if (keep && input.value.trim() && input.value.trim() !== item.title) data.renameItem(item.id, input.value);
    else input.replaceWith(title);
    hub.main.querySelector(`[data-id="${CSS.escape(item.id)}"] .study-icon`)?.focus();
  };
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') finish(true);
    if (event.key === 'Escape') {
      // Escape cancela el cambio de nombre, sin cerrar la ventana.
      event.stopPropagation();
      event.preventDefault();
      finish(false);
    }
  });
  input.addEventListener('blur', () => finish(true));
  title.replaceWith(input);
  input.focus();
  input.select();
}

function remove(item) {
  data.removeItem(item.id);
  (hub.main.querySelector('.hub-list-head h3') ?? hub.card).focus({ preventScroll: true });
}

function activitiesSection() {
  const list = data.items();
  const plan = billing.currentPlan();
  const section = el('section', 'hub-section');
  const head = el('div', 'hub-list-head');
  const heading = el('h3', 'hub-h', 'Mis actividades');
  heading.tabIndex = -1;
  const limit = plan.savedDecks;
  const count = el('span', 'hub-count', limit === null ? `${list.length} guardadas` : `${list.length} de ${limit} guardadas`);
  const create = button('Crear con Qlever', '', () => createMenu(create), 'plus');
  create.setAttribute('aria-haspopup', 'menu');
  head.append(heading, count, create);
  section.append(head);
  if (limit !== null && list.length >= limit) {
    const note = el('p', 'study-limit');
    note.append(icon('info', 14), el('span', '', `Has llegado al máximo de tu plan ${plan.name}. `));
    const link = el('button', 'study-link', 'Ver planes');
    link.type = 'button';
    link.addEventListener('click', billing.openPlans);
    note.append(link);
    section.append(note);
  }
  // Primero lo que toca antes; después, lo más reciente.
  const order = [...list].sort((a, b) => (data.nextDue(a) ?? '9').localeCompare(data.nextDue(b) ?? '9') || b.savedAt - a.savedAt);
  const ul = el('ul', 'hub-list');
  ul.append(...order.map(itemRow));
  section.append(ul);
  return section;
}

function badgesSection() {
  const won = data.stats().badges;
  const section = el('section', 'hub-section');
  const total = data.BADGES.filter((badgeItem) => won[badgeItem.id]).length;
  const head = el('div', 'hub-list-head');
  head.append(el('h3', 'hub-h', 'Logros'), el('span', 'hub-count', `${total} de ${data.BADGES.length}`));
  const grid = el('ul', 'hub-badges');
  for (const item of data.BADGES) {
    const on = Boolean(won[item.id]);
    const li = el('li', `hub-badge${on ? ' on' : ''}`);
    const mark = el('span', 'hub-badge-mark');
    mark.append(icon(on ? item.icon : 'lock', 18));
    const text = el('span', 'hub-badge-text');
    text.append(el('b', '', item.name), el('span', '', on ? `Conseguido el ${new Date(won[item.id]).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}` : item.about));
    li.append(mark, text);
    li.setAttribute('aria-label', `${item.name}: ${on ? 'conseguido' : `pendiente. ${item.about}`}`);
    grid.append(li);
  }
  section.append(head, grid);
  return section;
}

function renderHome() {
  view = 'home';
  hub.card.classList.remove('playing');
  if (!data.items().length) {
    hub.main.replaceChildren(emptyState(), badgesSection());
    return;
  }
  hub.main.replaceChildren(...[todayCard(), continueRow(), activitiesSection(), badgesSection()].filter(Boolean));
}

/* ---------- Jugar dentro del centro ---------- */

function showPlay(activity) {
  view = 'play';
  hub.card.classList.add('playing');
  const back = button('Volver al centro', 'hub-back', () => {
    renderHome();
    hub.card.focus({ preventScroll: true });
  }, 'back');
  const node = play(activity, { where: 'hub', autofocus: true, dueFirst: true });
  hub.main.replaceChildren(back, node);
  hub.card.scrollTop = 0;
  // El primer control de la actividad recibe el foco para poder empezar con el teclado.
  (node.querySelector('.study-body input, .study-body button:not([disabled])') ?? node.querySelector('.study-tools button'))?.focus({ preventScroll: true });
}

function openItem(id) {
  const item = data.getItem(id);
  if (!item) return;
  let items = item.data.items;
  let kicker;
  // Un mazo empieza por lo que toca hoy; si no toca nada, se repasa entero.
  if (item.kind === 'cards') {
    const due = data.dueOf(item);
    if (due.length) {
      items = due;
      kicker = `Repaso · ${plural(due.length, ['tarjeta toca', 'tarjetas tocan'])} hoy`;
    } else kicker = 'Repaso libre · todo al día';
  }
  showPlay({ id: item.id, kind: item.kind, title: item.title, items, center: item.data.center, kicker });
}

function reviewToday() {
  const due = shuffle(data.dueCards()).slice(0, TODAY_MAX);
  if (!due.length) return;
  showPlay({ id: 'today', kind: 'cards', title: 'Repaso de hoy', kicker: 'Todo lo pendiente', items: due });
}

/* ---------- Crear con Qlever ---------- */

function create(id) {
  hub?.close();
  app.setStudyTool(id);
}

function createMenu(anchor) {
  openMenu(anchor, CREATE.map((id) => {
    const tool = getTool(id);
    return { label: tool.label, icon: tool.icon, onClick: () => create(id) };
  }));
}

/* ---------- Abrir el centro, insignia del panel lateral ---------- */

export function openHub(focusId) {
  ensure();
  // En el móvil el panel lateral tapa la pantalla: se cierra al abrir el centro.
  if (document.body.classList.contains('side-open') && window.matchMedia('(max-width: 860px)').matches) $('side-backdrop').click();
  renderStats();
  renderHome();
  hub.open();
  if (focusId) {
    const row = hub.main.querySelector(`[data-id="${CSS.escape(focusId)}"]`);
    if (row) {
      row.classList.add('flash-in');
      row.scrollIntoView({ block: 'center' });
      row.querySelector('.study-btn')?.focus({ preventScroll: true });
    }
  }
}

function updateBadge() {
  if (!sideButton) return;
  const due = data.dueCards().length;
  badge.textContent = due > 99 ? '99+' : String(due);
  badge.hidden = due === 0;
  sideButton.setAttribute('aria-label', due ? `Centro de estudio: ${plural(due, ['tarjeta', 'tarjetas'])} para hoy` : 'Centro de estudio');
}

data.onChange(() => {
  updateBadge();
  if (!hub || hub.modal.hidden) return;
  renderStats();
  if (view === 'home') renderHome();
});

on('plan', () => { if (hub && !hub.modal.hidden && view === 'home') renderHome(); });
on('studymenu', ({ items }) => items.unshift({ label: 'Centro de estudio', icon: 'books', onClick: () => openHub() }));
// Al volver a Qlever otro día, la insignia se pone al día.
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateBadge(); });

sideButton = addSideTool({ label: 'Centro de estudio', icon: 'books', onClick: () => openHub() });
sideButton.classList.add('hub-side');
badge = el('span', 'hub-side-badge');
badge.setAttribute('aria-hidden', 'true');
sideButton.append(badge);
updateBadge();
