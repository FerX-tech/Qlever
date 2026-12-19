// Piezas comunes del estudio: iconos, botones, lectura tolerante de lo que devuelve la IA, comparación de respuestas
// escritas y la celebración al conseguir algo.
import { ICONS, el, icon } from './ui.js';
import { KINDS, hash, setCelebration } from './studystore.js';

Object.assign(ICONS, {
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3 1.9-5.1 3.5-6.8.3 1.9 1.2 3 2.3 3.6C11 8.2 12.4 5.4 15 3.5c-.3 2.8.9 4.6 2.2 6.3 1 1.4 1.8 2.9 1.8 5 0 3.6-3.1 6.2-7 6.2z"/>',
  trophy: '<path d="M8 4.5h8v5a4 4 0 01-8 0v-5zM8 6.5H5.2a3 3 0 003.1 4.2M16 6.5h2.8a3 3 0 01-3.1 4.2M12 13.5V17M8.5 20h7M10 17h4"/>',
  bolt: '<path d="M13 3.5L5.5 13.5h6l-1 7 7.5-10h-6l1-7z"/>',
  shuffle: '<path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.6 0 2.7-1.6 3.6-3.4M13 10.4c.9-1.8 2-3.4 3.5-3.4H20M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5"/>',
  keyboard: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10h.01M10.5 10h.01M14 10h.01M17.5 10h.01M8 14h8"/>',
  timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 10v3.5l2.5 1.5M9.5 3.5h5"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
  play: '<path d="M8 5.5v13l10.5-6.5L8 5.5z"/>',
  back: '<path d="M14.5 6l-6 6 6 6"/>',
  bookmark: '<path d="M6.5 4.5h11v15.5L12 16.2 6.5 20V4.5z"/>',
  saved: '<path d="M6.5 4.5h11v15.5L12 16.2 6.5 20V4.5z"/><path d="M9.3 10l2 2 3.6-3.6"/>',
  tf: '<path d="M3.5 8.5L6 11l4.5-4.5M14 13.5l6 6M20 13.5l-6 6"/>',
  pairs: '<rect x="3" y="4.5" width="8" height="5.5" rx="1.6"/><rect x="13" y="14" width="8" height="5.5" rx="1.6"/><path d="M11 7.2h2.5a2 2 0 012 2V14"/>',
  gaps: '<path d="M3.5 8h4M16.5 8h4M3.5 15.5h17"/><rect x="9.5" y="5.5" width="5" height="5" rx="1.2"/>',
  map: '<circle cx="12" cy="12" r="2.6"/><circle cx="5" cy="5.5" r="1.8"/><circle cx="19" cy="5.5" r="1.8"/><circle cx="5" cy="18.5" r="1.8"/><circle cx="19" cy="18.5" r="1.8"/><path d="M10.1 10.2L6.3 6.8M13.9 10.2l3.8-3.4M10.1 13.8l-3.8 3.4M13.9 13.8l3.8 3.4"/>',
  books: '<path d="M4.5 4.5h4v15h-4zM10.5 4.5h4v15h-4zM16 5.6l3.4-.9 2.6 14.1-3.4.9z"/>',
  star: '<path d="M12 3.8l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8L12 3.8z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
});

/* ---------- Interfaz ---------- */

export function button(label, className, onClick, iconName) {
  const node = el('button', `study-btn ${className ?? ''}`.trim());
  node.type = 'button';
  if (iconName) node.append(icon(iconName, 16));
  if (label) node.append(el('span', '', label));
  node.addEventListener('click', onClick);
  return node;
}

export function iconButton(iconName, label, onClick) {
  const node = el('button', 'study-icon');
  node.type = 'button';
  node.title = label;
  node.setAttribute('aria-label', label);
  node.append(icon(iconName, 16));
  node.addEventListener('click', onClick);
  return node;
}

// Selector de dos o más modos («Clásico | Escribir»).
export function segmented(label, options, value, onChange) {
  const group = el('div', 'study-seg');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  const buttons = options.map((option, i) => {
    const node = el('button', '', option.label);
    node.type = 'button';
    node.setAttribute('role', 'radio');
    node.addEventListener('click', () => select(option.id, true));
    node.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = options[(i + step + options.length) % options.length];
      select(next.id, true);
      buttons[options.indexOf(next)].focus();
    });
    return node;
  });
  function select(id, user) {
    options.forEach((option, i) => {
      const on = option.id === id;
      buttons[i].setAttribute('aria-checked', String(on));
      buttons[i].tabIndex = on ? 0 : -1;
      if (on) group.style.setProperty('--i', i);
    });
    group.style.setProperty('--n', options.length);
    if (user && id !== value) {
      value = id;
      onChange(id);
    }
  }
  group.append(...buttons);
  select(value, false);
  return group;
}

export const plural = (n, [one, many]) => `${n.toLocaleString('es-ES')} ${n === 1 ? one : many}`;
export const nounOf = (kind, n) => plural(n, KINDS[kind].noun);
export const grade10 = (ratio) => (Math.round(ratio * 100) / 10).toLocaleString('es-ES', { maximumFractionDigits: 1 });

export function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Celebración breve con confeti en un lienzo (sin sonido). Con movimiento reducido no hay confeti.
export function celebrate() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = el('canvas', 'study-confetti');
  canvas.setAttribute('aria-hidden', 'true');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const css = getComputedStyle(document.documentElement);
  const colors = ['--accent', '--accent-2', '--accent-3'].map((name) => css.getPropertyValue(name).trim() || '#6a4cf0');
  const bits = Array.from({ length: 110 }, (_, i) => ({
    x: width / 2 + (Math.random() - 0.5) * 120,
    y: height * 0.38,
    vx: (Math.random() - 0.5) * 15,
    vy: -6 - Math.random() * 11,
    size: 5 + Math.random() * 6,
    spin: Math.random() * Math.PI,
    turn: (Math.random() - 0.5) * 0.4,
    color: colors[i % colors.length],
    round: i % 3 === 0,
  }));
  const start = performance.now();
  const frame = (now) => {
    const t = now - start;
    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 900) / 600);
    for (const bit of bits) {
      bit.vy += 0.42;
      bit.vx *= 0.985;
      bit.x += bit.vx;
      bit.y += bit.vy;
      bit.spin += bit.turn;
      ctx.save();
      ctx.translate(bit.x, bit.y);
      ctx.rotate(bit.spin);
      ctx.fillStyle = bit.color;
      if (bit.round) {
        ctx.beginPath();
        ctx.arc(0, 0, bit.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-bit.size / 2, -bit.size / 4, bit.size, bit.size / 2);
      ctx.restore();
    }
    if (t < 1500) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
setCelebration(celebrate);

/* ---------- Respuestas escritas: comparación tolerante ---------- */

const STOP = new Set(['para', 'como', 'pero', 'porque', 'cuando', 'donde', 'sobre', 'entre', 'desde', 'hasta', 'tambien', 'esta', 'este', 'estos', 'estas', 'esto', 'unos', 'unas', 'cada', 'otro', 'otra', 'otros', 'otras', 'sus', 'que', 'del', 'los', 'las', 'una', 'con', 'por', 'sin', 'son', 'mas', 'muy', 'ser', 'hay', 'tiene', 'tienen', 'puede', 'pueden', 'cual', 'cuales']);

export const normalize = (value) => String(value ?? '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .replace(/^(el|la|los|las|un|una|unos|unas) /, '')
  .trim();

function distance(a, b) {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

const words = (text) => normalize(text).split(' ').filter((word) => word.length >= 4 && !STOP.has(word));

// 'right', 'close' o 'wrong'. Las respuestas cortas se comparan letra a letra (con margen para erratas); las largas,
// por las palabras importantes que recoge lo escrito.
export function judge(typed, answer, alternatives = []) {
  const said = normalize(typed);
  if (!said) return 'wrong';
  let best = 'wrong';
  for (const option of [answer, ...alternatives]) {
    const target = normalize(option);
    if (!target) continue;
    const gap = distance(said, target) / Math.max(said.length, target.length);
    if (gap <= 0.2 || (target.length > 3 && said.includes(target))) return 'right';
    if (gap <= 0.4) best = 'close';
    const key = words(option);
    if (key.length >= 3) {
      const mine = words(typed);
      const hits = key.filter((word) => mine.some((other) => other.slice(0, 5) === word.slice(0, 5))).length / key.length;
      if (hits >= 0.75) return 'right';
      if (hits >= 0.4) best = 'close';
    }
  }
  return best;
}

/* ---------- Lectura tolerante de los bloques de la IA ---------- */

const str = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');
const pick = (object, names) => {
  for (const name of names) if (object?.[name] !== undefined) return object[name];
  return undefined;
};
const list = (object, names) => {
  const value = pick(object, names);
  return Array.isArray(value) ? value : [];
};

// JSON con pequeñas desviaciones: texto alrededor, comas sobrantes o comillas tipográficas.
function looseJson(raw) {
  const attempts = [raw];
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const inner = raw.slice(start, end + 1);
    attempts.push(inner, inner.replace(/,\s*([\]}])/g, '$1'), inner.replace(/[“”]/g, '"').replace(/,\s*([\]}])/g, '$1'));
  }
  for (const text of attempts) {
    try {
      const value = JSON.parse(text);
      if (value && typeof value === 'object') return value;
    } catch { /* siguiente intento */ }
  }
  return null;
}

function truth(value) {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === 0) return value === 1;
  const word = normalize(value);
  if (['verdadero', 'verdadera', 'true', 'si', 'v', 'cierto', 'cierta'].includes(word)) return true;
  if (['falso', 'falsa', 'false', 'no', 'f'].includes(word)) return false;
  return null;
}

// La opción correcta puede venir como posición, como letra o como el texto de la opción.
function correctIndex(value, options) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : -1;
  const text = str(value);
  if (/^\d+$/.test(text)) return Number(text);
  if (/^[a-h]$/i.test(text)) return text.toUpperCase().charCodeAt(0) - 65;
  const target = normalize(text);
  return target ? options.findIndex((option) => normalize(option) === target) : -1;
}

const PARSERS = {
  cards: (data) => list(data, ['tarjetas', 'cards']).map((card) => {
    const front = str(pick(card, ['pregunta', 'frente', 'anverso', 'front']));
    const back = str(pick(card, ['respuesta', 'reverso', 'back']));
    return { key: hash(`${front}\u0001${back}`), front, back };
  }).filter((card) => card.front && card.back),
  quiz: (data) => list(data, ['preguntas', 'questions']).map((q) => {
    const raw = list(q, ['opciones', 'options']).map(str);
    const at = correctIndex(pick(q, ['correcta', 'correct']), raw);
    // Las opciones vacías se quitan sin perder cuál era la correcta.
    const kept = raw.map((option, i) => ({ option, i })).filter((entry) => entry.option);
    return { ask: str(pick(q, ['pregunta', 'question'])), options: kept.map((entry) => entry.option), correct: kept.findIndex((entry) => entry.i === at), why: str(pick(q, ['explicacion', 'explicación'])) };
  }).filter((q) => q.ask && q.options.length >= 2 && q.correct >= 0),
  tf: (data) => list(data, ['afirmaciones', 'frases']).map((entry) => ({
    text: str(pick(entry, ['texto', 'afirmacion', 'afirmación'])),
    truth: truth(pick(entry, ['verdadera', 'verdadero', 'correcta', 'valor'])),
    why: str(pick(entry, ['explicacion', 'explicación'])),
  })).filter((entry) => entry.text && entry.truth !== null),
  pairs: (data) => {
    const seen = new Set();
    return list(data, ['parejas', 'pairs']).map((pair) => ({ term: str(pick(pair, ['termino', 'término', 'concepto'])), def: str(pick(pair, ['definicion', 'definición', 'pareja'])) }))
      .filter((pair) => pair.term && pair.def && !seen.has(normalize(pair.term)) && seen.add(normalize(pair.term)));
  },
  gaps: (data) => list(data, ['frases', 'huecos']).map((entry) => {
    let sentence = str(pick(entry, ['frase', 'texto']));
    const answers = str(pick(entry, ['respuesta', 'solucion', 'solución'])).split('/').map((part) => part.trim()).filter(Boolean);
    const blank = /_{2,}|\[\s*(?:\.{3}|…)\s*\]/;
    // Si falta el hueco pero la respuesta aparece en la frase, se hace el hueco ahí.
    if (!blank.test(sentence) && answers[0] && sentence.toLowerCase().includes(answers[0].toLowerCase())) {
      const at = sentence.toLowerCase().indexOf(answers[0].toLowerCase());
      sentence = `${sentence.slice(0, at)}___${sentence.slice(at + answers[0].length)}`;
    }
    const match = sentence.match(blank);
    if (!match || !answers.length) return null;
    return { before: sentence.slice(0, match.index), after: sentence.slice(match.index + match[0].length), answer: answers[0], alts: answers.slice(1), hint: str(pick(entry, ['pista', 'ayuda'])) };
  }).filter(Boolean),
  map: (data) => list(data, ['ramas', 'branches']).map((branch) => ({
    name: str(pick(branch, ['nombre', 'rama', 'titulo', 'título'])),
    ideas: list(branch, ['ideas', 'hijos', 'puntos']).map((idea) => str(typeof idea === 'object' ? pick(idea, ['texto', 'nombre', 'idea']) : idea)).filter(Boolean).slice(0, 6),
  })).filter((branch) => branch.name),
};

// Adivina qué actividad es un JSON que llegó sin la etiqueta correcta (o sin bloque). null si no es ninguna.
const SHAPES = [['cards', 'tarjetas'], ['quiz', 'preguntas'], ['tf', 'afirmaciones'], ['pairs', 'parejas'], ['map', 'ramas'], ['gaps', 'frases']];
export function guessKind(raw) {
  const data = looseJson(raw);
  if (!data) return null;
  const shape = SHAPES.find(([kind, key]) => Array.isArray(data[key]) && PARSERS[kind](data).length);
  return shape?.[0] ?? null;
}

// Devuelve { id, kind, title, items, center?, total } o null si no hay nada aprovechable.
// `id` es la huella de todo el contenido (antes de recortarlo al máximo del plan): así el bloque del chat y la copia
// guardada son la misma actividad, y reabrir el chat no la duplica.
export function parseActivity(kind, raw) {
  const data = looseJson(raw);
  if (!data) return null;
  const items = PARSERS[kind](data);
  if (!items.length) return null;
  const title = str(pick(data, ['titulo', 'título', 'title'])).slice(0, 120);
  const center = kind === 'map' ? str(pick(data, ['centro', 'idea', 'tema'])) || title || 'Idea central' : undefined;
  const id = `${kind}-${hash(JSON.stringify([kind, center ?? '', items.map((entry) => ({ ...entry, key: undefined }))]))}`;
  return { id, kind, title: title || center || KINDS[kind].label, items, center, total: items.length };
}
