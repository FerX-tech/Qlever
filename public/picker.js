// Selector de modelo y esfuerzo. En el compositor solo hay un botón; al pulsarlo se abre un panel
// con los modelos (qué hace cada uno y cuánto te queda) y la columna de energía del esfuerzo.
import * as billing from './billing.js';
import { MODEL_WEIGHT, effortCost, firstPlanWith, firstPlanWithEffort } from './plans.js';
import { $, el, icon, notify, store } from './ui.js';

const button = $('picker-btn');
const panel = $('picker');
const backdrop = $('picker-backdrop');
const modelList = $('model');
const effortRoot = $('effort');
const effortList = $('effort-list');
const effortAbout = $('effort-about');

export const settings = { model: null, effort: null };
let models = [];
let efforts = [];
let level = -1; // posición del esfuerzo elegido: 0 = el más bajo
let planKnown = false; // hasta saber el plan real no se toca lo que la persona tenía guardado
let onChange = () => {};

const costOf = (effortId) => effortCost(billing.currentPlan().id, effortId);
const modelLocked = (id) => billing.limitOf(id) === 0;
const effortLocked = (id) => costOf(id) === null;

// Modelo y esfuerzo elegidos, y los mensajes que gasta cada respuesta con ellos.
export function current() {
  return {
    model: models.find((model) => model.id === settings.model),
    effort: efforts[level],
    cost: costOf(settings.effort) ?? 1,
  };
}

/* ---------- Modelos ---------- */

function stat(label, value) {
  const row = el('span', 'model-stat');
  const pips = el('span', 'pips');
  for (let i = 0; i < 5; i++) pips.append(el('i', i < value ? 'on' : ''));
  row.append(el('span', '', label), pips);
  return row;
}

function modelCard(model) {
  const card = el('button', 'model-card');
  card.type = 'button';
  card.dataset.id = model.id;
  card.setAttribute('role', 'radio');
  const check = el('span', 'model-check');
  check.append(icon('check', 13));
  const head = el('span', 'model-head');
  head.append(el('b', 'model-name', model.label), el('span', 'model-tag', model.description), check);
  const stats = el('span', 'model-stats');
  stats.append(stat('Rapidez', model.speed), stat('Potencia', model.power), el('span', 'model-usage'));
  card.append(head, el('span', 'model-about', model.about), stats);
  card.addEventListener('click', () => chooseModel(model));
  return card;
}

function lockedModel(model) {
  notify(`${model.label} no está incluido en tu plan ${billing.currentPlan().name}. Está disponible desde el plan ${firstPlanWith(model.id).name}.`);
  close();
  billing.openPlans();
}

function chooseModel(model) {
  if (modelLocked(model.id)) return lockedModel(model);
  setModel(model.id);
}

function setModel(id) {
  settings.model = id;
  store.set('model', id);
  billing.showMeter(id);
  render();
  onChange();
}

// Con las flechas se recorre la lista como un grupo de opciones.
modelList.addEventListener('keydown', (event) => {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const cards = [...modelList.children];
  const next = cards[(cards.indexOf(document.activeElement) + step + cards.length) % cards.length];
  next.focus();
  if (!modelLocked(next.dataset.id)) setModel(next.dataset.id);
});

function usageText(meter) {
  if (!meter) return '';
  if (meter.limit === null) return 'Sin límite propio';
  return `${meter.percent} % usado esta semana`;
}

/* ---------- Esfuerzo: una columna de energía. Se arrastra, se pulsa o se mueve con las flechas ---------- */

function effortRow(effort, i) {
  const row = el('div', 'effort-row');
  row.dataset.id = effort.id;
  row.style.setProperty('--row-i', efforts.length - 1 - i); // orden de entrada en la animación: de arriba abajo
  const text = el('span', 'effort-row-text');
  text.append(el('b', '', effort.label), el('small', '', effort.hint));
  row.append(text, el('span', 'effort-row-cost'));
  return row;
}

// Una parada de la columna por cada esfuerzo.
function effortStop(effort, i) {
  const stop = el('span', 'effort-stop');
  stop.dataset.id = effort.id;
  stop.style.setProperty('--at', i / (efforts.length - 1));
  return stop;
}

let lastBlocked = 0;
// El plan no incluye ese esfuerzo. `loud`: la persona lo ha pulsado a propósito, así que se le enseñan los planes.
function blockedEffort(effort, loud) {
  effortRoot.classList.remove('blocked');
  void effortRoot.offsetWidth;
  effortRoot.classList.add('blocked');
  if (loud || Date.now() - lastBlocked > 3500) {
    lastBlocked = Date.now();
    notify(`El esfuerzo ${effort.label} está disponible desde el plan ${firstPlanWithEffort(effort.id).name}.`);
  }
  if (!loud) return;
  close();
  billing.openPlans();
}

function setEffort(next, animate = true) {
  const i = Math.max(0, Math.min(efforts.length - 1, next));
  if (i === level) return;
  const direction = i > level ? 'up' : 'down';
  level = i;
  settings.effort = efforts[i].id;
  store.set('effort', settings.effort);
  if (animate) {
    effortRoot.classList.remove('up', 'down');
    void effortRoot.offsetWidth; // reinicia la animación aunque se repita el sentido
    effortRoot.classList.add(direction);
  }
  render();
  onChange();
}

// Elige un esfuerzo al arrastrar o con el teclado; si el plan no lo incluye, se queda en el más alto que sí.
function chooseEffort(wanted) {
  let i = Math.max(0, Math.min(efforts.length - 1, wanted));
  const asked = efforts[i];
  while (i > 0 && effortLocked(efforts[i].id)) i--;
  if (efforts[i] !== asked) blockedEffort(asked, false);
  setEffort(i);
}

// La fila que hay bajo el puntero (las filas van de arriba abajo, del esfuerzo más alto al más bajo).
function levelAt(event) {
  const rect = effortList.getBoundingClientRect();
  const row = Math.floor(((event.clientY - rect.top) / rect.height) * efforts.length);
  return efforts.length - 1 - Math.max(0, Math.min(efforts.length - 1, row));
}

// Con ratón o lápiz la columna se arrastra. Con el dedo solo se toca una fila: arrastrar ahí desplaza el panel.
let pressed = null; // nivel sobre el que empezó la pulsación, para distinguir un toque de un arrastre
effortRoot.addEventListener('pointerdown', (event) => {
  pressed = levelAt(event);
  if (event.pointerType === 'touch') return;
  effortRoot.setPointerCapture(event.pointerId);
  effortRoot.classList.add('dragging');
  if (!effortLocked(efforts[pressed].id)) setEffort(pressed);
});
effortRoot.addEventListener('pointermove', (event) => {
  if (!effortRoot.hasPointerCapture(event.pointerId)) return;
  const at = levelAt(event);
  if (at === pressed) return;
  pressed = null;
  chooseEffort(at);
});
effortRoot.addEventListener('pointerup', (event) => {
  effortRoot.classList.remove('dragging');
  if (pressed !== null && pressed === levelAt(event)) {
    // Un toque sobre un esfuerzo que el plan no incluye: se explica y se enseñan los planes.
    if (effortLocked(efforts[pressed].id)) blockedEffort(efforts[pressed], true);
    else setEffort(pressed);
  }
  pressed = null;
});
effortRoot.addEventListener('pointercancel', () => {
  effortRoot.classList.remove('dragging');
  pressed = null;
});
effortRoot.addEventListener('keydown', (event) => {
  const last = efforts.length - 1;
  const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, Home: -last, End: last }[event.key];
  if (!step) return;
  event.preventDefault();
  chooseEffort(level + step);
});

/* ---------- Pintar ---------- */

const messages = (n) => (n === 1 ? 'el gasto normal' : `×${n} de gasto`);

function render() {
  const { model, effort, cost } = current();
  if (!model || !effort) return;
  const last = efforts.length - 1;

  // Botón del compositor
  $('picker-model').textContent = model.label;
  $('picker-effort').textContent = effort.label;
  [...$('picker-bars').children].forEach((bar, i) => bar.classList.toggle('on', i <= level));
  const badge = $('effort-cost');
  badge.textContent = `×${cost}`;
  badge.hidden = cost <= 1;
  button.dataset.level = level;
  button.setAttribute('aria-label', `Modelo ${model.label}, esfuerzo ${effort.label}. Cambiar`);

  // Modelos
  for (const card of modelList.children) {
    const id = card.dataset.id;
    const locked = modelLocked(id);
    const chosen = id === settings.model;
    card.setAttribute('aria-checked', String(chosen));
    card.tabIndex = chosen ? 0 : -1;
    card.classList.toggle('locked', locked);
    const usage = card.querySelector('.model-usage');
    if (locked) usage.replaceChildren(icon('lock', 12), el('span', '', `Desde ${firstPlanWith(id).name}`));
    else usage.textContent = usageText(billing.meterOf(id));
  }

  // Esfuerzo
  effortRoot.style.setProperty('--p', level / last);
  effortRoot.dataset.level = level;
  panel.dataset.level = level;
  effortRoot.setAttribute('aria-valuenow', level);
  effortRoot.setAttribute('aria-valuetext', `${effort.label}: ${effort.hint}, ${messages(cost)} por respuesta`);
  [...effortList.children].forEach((row) => {
    const i = efforts.findIndex((item) => item.id === row.dataset.id);
    const rowCost = costOf(row.dataset.id);
    row.classList.toggle('on', i === level);
    row.classList.toggle('below', i < level);
    row.classList.toggle('locked', rowCost === null);
    const tag = row.querySelector('.effort-row-cost');
    if (rowCost === null) tag.replaceChildren(icon('lock', 12), el('span', '', `Desde ${firstPlanWithEffort(row.dataset.id).name}`));
    else tag.textContent = rowCost > 1 ? `×${rowCost}` : '';
  });
  [...effortRoot.querySelectorAll('.effort-stop')].forEach((stop, i) => {
    stop.classList.toggle('on', i <= level);
    stop.classList.toggle('locked', effortLocked(stop.dataset.id));
  });
  if (effortAbout.dataset.id !== effort.id) {
    effortAbout.dataset.id = effort.id;
    effortAbout.textContent = effort.about;
    effortAbout.classList.remove('swap');
    void effortAbout.offsetWidth;
    effortAbout.classList.add('swap');
  }

  // Resumen: qué gasta cada respuesta y cuánto queda
  const day = billing.meterOf('day');
  const weight = MODEL_WEIGHT[model.id] ?? 1;
  const spend = weight * cost;
  const today = day && day.limit ? ` · llevas el ${day.percent} % de hoy` : '';
  $('picker-summary').textContent = `${model.label} gasta ×${spend} de tus límites${spend > 1 ? ` (modelo ×${weight}${cost > 1 ? `, esfuerzo ×${cost}` : ''})` : ''}${today}`;
}

/* ---------- Abrir y cerrar ---------- */

const pointerDevice = window.matchMedia('(hover: hover)');
let closeTimer = 0;

function onOutside(event) {
  if (!panel.contains(event.target) && !button.contains(event.target)) close();
}
function onKey(event) {
  if (event.key !== 'Escape') return;
  event.stopPropagation();
  close();
  button.focus();
}

export function open() {
  clearTimeout(closeTimer);
  panel.classList.remove('closing');
  backdrop.classList.remove('closing');
  render();
  panel.hidden = false;
  backdrop.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', onOutside, true);
  document.addEventListener('keydown', onKey, true);
  // Con ratón y teclado, el foco entra en el panel; en el móvil no, para no mover la pantalla.
  if (pointerDevice.matches) modelList.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
  billing.refresh();
}

export function close() {
  if (panel.hidden || panel.classList.contains('closing')) return;
  document.removeEventListener('pointerdown', onOutside, true);
  document.removeEventListener('keydown', onKey, true);
  button.setAttribute('aria-expanded', 'false');
  panel.classList.add('closing');
  backdrop.classList.add('closing');
  // La salida dura lo mismo que la animación de cierre del CSS.
  closeTimer = setTimeout(() => {
    panel.hidden = true;
    backdrop.hidden = true;
    panel.classList.remove('closing');
    backdrop.classList.remove('closing');
  }, 180);
}

button.addEventListener('click', () => (panel.hidden || panel.classList.contains('closing') ? open() : close()));
$('picker-done').addEventListener('click', () => {
  close();
  if (pointerDevice.matches) $('input').focus();
});

/* ---------- Plan ---------- */

// Marca lo que el plan no incluye y, si lo elegido ya no está disponible, pasa a lo más parecido que sí.
export function applyPlan(known = planKnown) {
  planKnown = known;
  if (!models.length) return;
  if (planKnown && modelLocked(settings.model)) {
    const fallback = models.find((model) => !modelLocked(model.id));
    settings.model = fallback.id;
    store.set('model', fallback.id);
    billing.showMeter(fallback.id);
  }
  if (planKnown && effortLocked(settings.effort)) {
    let i = level;
    while (i > 0 && effortLocked(efforts[i].id)) i--;
    level = i;
    settings.effort = efforts[i].id;
    store.set('effort', settings.effort);
  }
  render();
  onChange();
}

export function initPicker(config, changed) {
  models = config.models;
  efforts = config.efforts;
  onChange = changed;
  modelList.replaceChildren(...models.map(modelCard));
  // De arriba abajo, del esfuerzo más alto al más bajo: la energía sube.
  effortList.replaceChildren(...efforts.map(effortRow).reverse());
  effortRoot.querySelector('.effort-track').prepend(...efforts.map(effortStop));
  effortRoot.setAttribute('aria-valuemax', efforts.length - 1);

  const savedModel = store.get('model');
  settings.model = models.some((model) => model.id === savedModel) ? savedModel : 'kale';
  const savedEffort = efforts.findIndex((effort) => effort.id === store.get('effort'));
  level = savedEffort >= 0 ? savedEffort : efforts.findIndex((effort) => effort.id === 'medio');
  settings.effort = efforts[level].id;
  billing.showMeter(settings.model);
  applyPlan();
}

// Para otros módulos (por ejemplo, la guía): elige modelo y esfuerzo como si se tocaran en el selector. Si el plan no
// los incluye, avisa y enseña los planes. Devuelve true si quedaron elegidos.
export function choose(modelId, effortId) {
  const model = models.find((m) => m.id === modelId);
  if (model && modelLocked(model.id)) {
    lockedModel(model);
    return false;
  }
  const i = efforts.findIndex((e) => e.id === effortId);
  if (i >= 0 && effortLocked(effortId)) {
    blockedEffort(efforts[i], true);
    return false;
  }
  if (model) setModel(model.id);
  if (i >= 0) setEffort(i);
  return true;
}
