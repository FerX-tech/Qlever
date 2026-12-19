// Datos de estudio de cada cuenta: actividades guardadas, progreso de las tarjetas (cajas de Leitner), experiencia,
// racha, objetivo diario y logros. Todo vive en `study.<id de la cuenta>` (o `study.invitado`), como el historial.
// Si el almacenamiento falla, todo sigue funcionando en memoria y se avisa una sola vez.
import { getUser } from './account.js';
import { on } from './hooks.js';
import { notify, store } from './ui.js';

export const KINDS = {
  cards: { label: 'Tarjetas', noun: ['tarjeta', 'tarjetas'], icon: 'cards', verb: 'Repasar' },
  quiz: { label: 'Test', noun: ['pregunta', 'preguntas'], icon: 'quiz', verb: 'Hacer' },
  tf: { label: 'Verdadero o falso', noun: ['afirmación', 'afirmaciones'], icon: 'tf', verb: 'Jugar' },
  pairs: { label: 'Unir parejas', noun: ['pareja', 'parejas'], icon: 'pairs', verb: 'Jugar' },
  gaps: { label: 'Rellenar huecos', noun: ['frase', 'frases'], icon: 'gaps', verb: 'Jugar' },
  map: { label: 'Mapa mental', noun: ['rama', 'ramas'], icon: 'map', verb: 'Abrir' },
};

// Días hasta el próximo repaso según la caja de la tarjeta (1 a 5): 1, 3, 7, 16 y 35. Una tarjeta nueva está «en la
// caja 1»: si se sabe a la primera, sube a la 2.
const INTERVALS = [0, 1, 3, 7, 16, 35];
export const GOALS = [
  { xp: 15, label: 'Suave' },
  { xp: 30, label: 'Normal' },
  { xp: 50, label: 'Intenso' },
  { xp: 80, label: 'A tope' },
];
const LEVEL_NAMES = ['Semilla curiosa', 'Brote con ganas', 'Mente despierta', 'Devoralibros', 'Cerebrito', 'Rata de biblioteca', 'Máquina de repasar', 'Sabio en prácticas', 'Enciclopedia andante', 'Leyenda del estudio'];

export const BADGES = [
  { id: 'first-save', name: 'Primera colección', about: 'Guarda tu primera actividad.', icon: 'saved' },
  { id: 'first-session', name: 'Primer paso', about: 'Termina tu primera sesión.', icon: 'play' },
  { id: 'goal', name: 'Objetivo cumplido', about: 'Llega a tu objetivo del día.', icon: 'target' },
  { id: 'streak-3', name: 'En racha', about: 'Estudia 3 días seguidos.', icon: 'flame' },
  { id: 'streak-7', name: 'Semana redonda', about: 'Estudia 7 días seguidos.', icon: 'flame' },
  { id: 'streak-30', name: 'Imparable', about: 'Estudia 30 días seguidos.', icon: 'flame' },
  { id: 'cards-100', name: 'Cien tarjetas', about: 'Repasa 100 tarjetas.', icon: 'cards' },
  { id: 'perfect', name: 'Test perfecto', about: 'Acierta todas las preguntas de un test.', icon: 'star' },
  { id: 'exam', name: 'Primer examen', about: 'Termina un test en modo Examen.', icon: 'timer' },
  { id: 'pairs', name: 'Ojo de halcón', about: 'Une todas las parejas sin fallar.', icon: 'pairs' },
  { id: 'level-5', name: 'Cerebrito', about: 'Llega al nivel 5.', icon: 'bolt' },
];

/* ---------- Fechas (días locales, como «2026-12-06») ---------- */

const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export function addDays(n, from = new Date()) {
  const date = new Date(from);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + n);
  return dayKey(date);
}
const parseDay = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
// Días que faltan hasta `key` (negativo si ya pasó).
export const daysUntil = (key) => Math.round((parseDay(key) - parseDay(dayKey())) / 864e5);

/* ---------- Huellas: identifican una actividad (y cada tarjeta) por su contenido ---------- */

export function hash(text) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/* ---------- Carga y guardado ---------- */

const empty = () => ({ v: 1, items: [], stats: { xp: 0, days: {}, reviews: 0, goal: 30, badges: {} } });
let key = 'study.invitado';
let data = empty();
let warned = false;
// Progreso de tarjetas de actividades aún sin guardar (se conserva al guardarlas).
const memo = new Map();
// Mejor nota de actividades aún sin guardar (pasa a la copia guardada).
const memoBest = new Map();
const listeners = [];

const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);
const num = (value, fallback = 0) => (Number.isFinite(value) ? value : fallback);

// Lo guardado puede estar roto o venir de otra versión: se limpia sin perder lo aprovechable.
function sanitize(raw) {
  const clean = empty();
  if (!isObject(raw)) return clean;
  const seen = new Set();
  for (const item of Array.isArray(raw.items) ? raw.items : []) {
    if (!isObject(item) || typeof item.id !== 'string' || !KINDS[item.kind] || !isObject(item.data) || !Array.isArray(item.data.items) || seen.has(item.id)) continue;
    seen.add(item.id);
    clean.items.push({
      id: item.id,
      kind: item.kind,
      title: typeof item.title === 'string' && item.title.trim() ? item.title.slice(0, 120) : KINDS[item.kind].label,
      data: item.data,
      savedAt: num(item.savedAt, Date.now()),
      lastAt: num(item.lastAt, 0),
      best: Number.isFinite(item.best) ? item.best : null,
      plays: num(item.plays),
      due: typeof item.due === 'string' ? item.due : null,
      progress: isObject(item.progress) ? item.progress : {},
    });
  }
  const stats = isObject(raw.stats) ? raw.stats : {};
  clean.stats.xp = Math.max(0, num(stats.xp));
  clean.stats.reviews = Math.max(0, num(stats.reviews));
  clean.stats.goal = GOALS.some((goal) => goal.xp === stats.goal) ? stats.goal : 30;
  if (isObject(stats.days)) for (const [day, xp] of Object.entries(stats.days)) if (/^\d{4}-\d\d-\d\d$/.test(day) && Number.isFinite(xp)) clean.stats.days[day] = xp;
  if (isObject(stats.badges)) for (const badge of BADGES) if (Number.isFinite(stats.badges[badge.id])) clean.stats.badges[badge.id] = stats.badges[badge.id];
  return clean;
}

function load() {
  const user = getUser();
  key = `study.${user?.id ?? 'invitado'}`;
  let raw = null;
  try { raw = JSON.parse(store.get(key)); } catch { raw = null; }
  data = sanitize(raw);
  memo.clear();
  memoBest.clear();
  changed();
}

function persist() {
  // Solo se guardan los últimos 400 días de actividad: bastan para la racha más larga que se enseña.
  const days = Object.keys(data.stats.days).sort();
  for (const day of days.slice(0, Math.max(0, days.length - 400))) delete data.stats.days[day];
  if (store.set(key, JSON.stringify(data))) return true;
  if (!warned) {
    warned = true;
    notify('No se pudo guardar tu progreso de estudio en este dispositivo. Sigue funcionando mientras no cierres Qlever.');
  }
  return false;
}

function changed() {
  for (const listener of listeners) {
    try { listener(); } catch (err) { console.error('Fallo al actualizar el estudio:', err); }
  }
}

export const onChange = (listener) => listeners.push(listener);
on('account', load);
load();

/* ---------- Actividades guardadas ---------- */

export const items = () => data.items;
export const getItem = (id) => data.items.find((item) => item.id === id) ?? null;
export const isSaved = (id) => Boolean(getItem(id));
export const bestOf = (id) => getItem(id)?.best ?? memoBest.get(id) ?? null;

// limit: máximo del plan (null = sin límite). Devuelve 'saved', 'memory' (no se pudo guardar en el dispositivo),
// 'already' o 'limit'.
export function saveItem({ id, kind, title, data: content }, limit) {
  if (isSaved(id)) return 'already';
  if (limit !== null && limit !== undefined && data.items.length >= limit) return 'limit';
  data.items.unshift({ id, kind, title: title || KINDS[kind].label, data: content, savedAt: Date.now(), lastAt: 0, best: memoBest.get(id) ?? null, plays: 0, due: null, progress: memo.get(id) ?? {} });
  memo.delete(id);
  memoBest.delete(id);
  unlock('first-save');
  const stored = persist();
  changed();
  return stored ? 'saved' : 'memory';
}

export function removeItem(id) {
  data.items = data.items.filter((item) => item.id !== id);
  persist();
  changed();
}

export function renameItem(id, title) {
  const item = getItem(id);
  const clean = title.trim().slice(0, 120);
  if (!item || !clean) return;
  item.title = clean;
  persist();
  changed();
}

/* ---------- Tarjetas: repetición espaciada (Leitner) ---------- */

export function progressOf(id) {
  const item = getItem(id);
  if (item) return item.progress;
  if (!memo.has(id)) memo.set(id, {});
  return memo.get(id);
}

// Una tarjeta nueva (sin caja) toca hoy.
export const cardState = (id, cardKey) => progressOf(id)[cardKey] ?? { box: 0, due: dayKey() };
export const isDue = (state) => !state.due || state.due <= dayKey();

// grade: 0 «No la sabía», 1 «Casi», 2 «La sabía».
export function rateCard(id, cardKey, grade) {
  const progress = progressOf(id);
  const box = progress[cardKey]?.box ?? 0;
  let next;
  if (grade === 0) next = { box: 1, due: dayKey() };
  else if (grade === 1) next = { box: Math.max(1, box), due: addDays(INTERVALS[1]) };
  else {
    const up = Math.min(5, Math.max(1, box) + 1);
    next = { box: up, due: addDays(INTERVALS[up]) };
  }
  progress[cardKey] = next;
  data.stats.reviews++;
  if (data.stats.reviews >= 100) unlock('cards-100');
  const item = getItem(id);
  if (item) item.lastAt = Date.now();
  return next;
}

// Dominio de un mazo: cuánto está ya en las cajas altas (0 a 1).
export function mastery(item) {
  if (item.kind !== 'cards') return item.best ?? 0;
  const cards = item.data.items;
  if (!cards.length) return 0;
  return cards.reduce((sum, card) => sum + Math.max(0, (item.progress[card.key]?.box ?? 0) - 1) / 4, 0) / cards.length;
}

export const dueOf = (item) => item.data.items.filter((card) => isDue(cardState(item.id, card.key)));

// Todas las tarjetas guardadas a las que les toca hoy, de todos los mazos.
export function dueCards() {
  return data.items.filter((item) => item.kind === 'cards').flatMap((item) => dueOf(item).map((card) => ({ ...card, deck: item.id })));
}

// Próximo repaso de una actividad: para los mazos, la primera tarjeta que toca; para el resto, según su última nota.
export function nextDue(item) {
  if (item.kind === 'cards') {
    const days = item.data.items.map((card) => cardState(item.id, card.key).due).sort();
    return days[0] ?? null;
  }
  return item.due ?? dayKey();
}

// Una partida terminada de un juego o test. `full`: con todas las preguntas (las de «solo las falladas» no cuentan para la nota).
export function recordPlay(id, ratio, full = true) {
  const item = getItem(id);
  if (!item) {
    if (full) memoBest.set(id, Math.max(memoBest.get(id) ?? 0, ratio));
    return;
  }
  item.lastAt = Date.now();
  item.plays++;
  if (full && item.kind !== 'cards') {
    item.best = Math.max(item.best ?? 0, ratio);
    item.due = addDays(ratio >= 0.9 ? 7 : ratio >= 0.6 ? 3 : 1);
  }
  persist();
  changed();
}

/* ---------- Experiencia, niveles, racha, objetivo y logros ---------- */

export function levelOf(xp = data.stats.xp) {
  let level = 1;
  let floor = 0;
  let need = 60;
  while (xp >= floor + need) {
    floor += need;
    level++;
    need = 60 + 30 * (level - 1);
  }
  const name = LEVEL_NAMES[Math.min(level, LEVEL_NAMES.length) - 1];
  return { level, name, into: xp - floor, need };
}

export const stats = () => data.stats;
export const todayXp = () => data.stats.days[dayKey()] ?? 0;

export function streak() {
  const days = data.stats.days;
  let count = 0;
  let offset = days[dayKey()] ? 0 : -1;
  while (days[addDays(offset)]) {
    count++;
    offset--;
  }
  return count;
}

export function setGoal(xp) {
  data.stats.goal = xp;
  persist();
  changed();
}

let celebrate = () => {};
// El efecto de celebración vive en la interfaz; aquí solo se avisa.
export const setCelebration = (fn) => { celebrate = fn; };

function unlock(id) {
  if (data.stats.badges[id]) return false;
  data.stats.badges[id] = Date.now();
  const badge = BADGES.find((item) => item.id === id);
  queueMicrotask(() => {
    celebrate();
    notify(`Logro conseguido: ${badge.name}. ${badge.about}`);
  });
  return true;
}

// Suma experiencia y comprueba nivel, objetivo, racha y logros. `events`: { session, perfect, exam, cleanPairs }.
export function award(xp, events = {}) {
  const stats = data.stats;
  const today = dayKey();
  const before = levelOf().level;
  const goalBefore = todayXp() >= stats.goal;
  stats.xp += xp;
  stats.days[today] = (stats.days[today] ?? 0) + xp;
  const after = levelOf();
  if (events.session) unlock('first-session');
  if (events.perfect) unlock('perfect');
  if (events.exam) unlock('exam');
  if (events.cleanPairs) unlock('pairs');
  const run = streak();
  if (run >= 3) unlock('streak-3');
  if (run >= 7) unlock('streak-7');
  if (run >= 30) unlock('streak-30');
  if (after.level >= 5) unlock('level-5');
  if (!goalBefore && todayXp() >= stats.goal) {
    if (!unlock('goal')) queueMicrotask(() => { celebrate(); notify('¡Objetivo del día cumplido! Mañana, a por otro.'); });
  } else if (after.level > before) {
    queueMicrotask(() => { celebrate(); notify(`¡Subes al nivel ${after.level}: ${after.name}!`); });
  }
  persist();
  changed();
}

// Guarda el progreso de un mazo tras calificar tarjetas (sin sumar experiencia).
export function save() {
  persist();
  changed();
}
