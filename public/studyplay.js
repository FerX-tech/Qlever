// Actividades de estudio interactivas: tarjetas, test, verdadero o falso, unir parejas, rellenar huecos y mapa mental.
// Son las mismas en el chat y en el centro de estudio. Cada una recibe la actividad ya leída ({ id, kind, title, items })
// y un contexto: { where: 'chat' | 'hub', tools: [botones extra], note: aviso bajo la cabecera, dueFirst, autofocus }.
import { el, icon } from './ui.js';
import { KINDS, award, bestOf, cardState, getItem, isDue, rateCard, recordPlay, save } from './studystore.js';
import { button, grade10, iconButton, judge, nounOf, plural, segmented, shuffle } from './studykit.js';

const XP_BONUS = 5;
const EXAM_SECONDS = 30;
const LETTERS = 'ABCDEFGH';

/* ---------- Armazón común ---------- */

function shell(activity, ctx) {
  const box = el('section', `study study-${activity.kind}`);
  box.dataset.kind = activity.kind;
  const head = el('header', 'study-head');
  const badge = el('span', 'study-badge');
  badge.append(icon(KINDS[activity.kind].icon, 18));
  const names = el('div', 'study-names');
  names.append(el('span', 'study-kicker', activity.kicker ?? KINDS[activity.kind].label), el('b', 'study-title', activity.title));
  const count = el('span', 'study-count');
  count.setAttribute('aria-live', 'off');
  head.append(badge, names, count);
  const tools = el('div', 'study-tools');
  tools.append(...(ctx.tools ?? []));
  const bar = el('div', 'study-bar');
  const fill = el('i');
  bar.append(fill);
  const body = el('div', 'study-body');
  const live = el('p', 'study-sr');
  live.setAttribute('aria-live', 'polite');
  box.append(head, tools);
  if (ctx.note) box.append(ctx.note);
  box.append(bar, body, live);
  return {
    box,
    body,
    tools,
    count: (value) => { count.textContent = value; },
    progress: (done, total) => { fill.style.width = `${total ? Math.min(1, done / total) * 100 : 0}%`; },
    say: (message) => {
      live.textContent = '';
      requestAnimationFrame(() => { live.textContent = message; });
    },
    // Sustituye el contenido con una pequeña entrada animada y lleva el foco a `focus` si toca.
    show: (nodes, focus) => {
      body.replaceChildren(...nodes);
      if (focus && (ctx.autofocus || box.contains(document.activeElement) || document.activeElement === document.body)) focus.focus({ preventScroll: true });
    },
  };
}

// Atajos de teclado de una actividad: solo actúan con el foco dentro de ella y nunca mientras se escribe.
function keys(box, handler) {
  box.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.closest('input, textarea, [role="radiogroup"]')) return;
    if (handler(event.key.toLowerCase(), event) === true) event.preventDefault();
  });
}

const kbd = (text) => {
  const node = el('kbd', 'study-kbd', text);
  node.setAttribute('aria-hidden', 'true');
  return node;
};

function xpPill(xp) {
  const pill = el('span', 'study-xp');
  pill.append(icon('bolt', 14), el('span', '', `+${xp} XP`));
  return pill;
}

// Pantalla final común: marca (anillo con nota o símbolo), titular, líneas, cifras y botones.
function endScreen({ ratio, label, mark = 'check', title, lines = [], chips = [], xp, extra, buttons }) {
  const end = el('div', 'study-end');
  if (ratio !== undefined) {
    const ring = el('span', 'study-ring');
    ring.style.setProperty('--ratio', ratio);
    ring.append(el('b', '', label));
    end.append(ring);
  } else {
    const badge = el('span', 'study-end-mark');
    badge.append(icon(mark, 28));
    end.append(badge);
  }
  end.append(el('b', 'study-end-title', title));
  for (const line of lines) if (line) end.append(el('span', 'study-end-line', line));
  if (chips.length) {
    const row = el('div', 'study-chips');
    for (const [text, tone] of chips) row.append(el('span', `study-chip ${tone ?? ''}`.trim(), text));
    end.append(row);
  }
  if (xp) end.append(xpPill(xp));
  if (extra) end.append(extra);
  const row = el('div', 'study-end-actions');
  row.append(...buttons);
  end.append(row);
  return end;
}

function shuffleToggle(onToggle) {
  const node = iconButton('shuffle', 'Barajar', () => {
    const on = node.getAttribute('aria-pressed') !== 'true';
    node.setAttribute('aria-pressed', String(on));
    onToggle(on);
  });
  node.setAttribute('aria-pressed', 'false');
  return node;
}

const saved = (activity) => Boolean(getItem(activity.id));

/* ---------- Tarjetas ---------- */

const GRADES = [
  { label: 'No la sabía', tone: 'bad', xp: 1 },
  { label: 'Casi', tone: 'mid', xp: 2 },
  { label: 'La sabía', tone: 'good', xp: 3 },
];
const MAX_REPEATS = 3;

function cards(activity, ctx) {
  const s = shell(activity, ctx);
  const entries = activity.items.map((card) => ({ ...card, deck: card.deck ?? activity.id }));
  let mode = 'flip';
  let mixed = false;
  let queue;
  let total;
  let tally;
  let gained;
  let repeats;
  let missed;
  let current = null;
  let flip = () => {};
  let rate = () => {};

  s.tools.append(
    segmented('Modo de repaso', [{ id: 'flip', label: 'Clásico' }, { id: 'write', label: 'Escribir' }], mode, (id) => { mode = id; start(entries); }),
    shuffleToggle((on) => { mixed = on; start(entries); }),
  );

  // Un mazo guardado empieza por las tarjetas que tocan hoy.
  const order = (list) => {
    if (mixed) return shuffle(list);
    if (!ctx.dueFirst) return [...list];
    const due = list.filter((card) => isDue(cardState(card.deck, card.key)));
    return [...due, ...list.filter((card) => !due.includes(card))];
  };

  function start(list) {
    queue = order(list);
    total = queue.length;
    tally = [0, 0, 0];
    gained = 0;
    repeats = new Map();
    missed = new Set();
    show();
  }

  function face(side, text, hint) {
    const node = el('span', `flash-face flash-${side === 'Pregunta' ? 'front' : 'back'}`);
    node.append(el('span', 'flash-side', side), el('span', 'flash-text', text));
    if (hint) node.append(el('span', 'flash-hint', hint));
    return node;
  }

  function show() {
    if (!queue.length) return done();
    current = queue[0];
    const card = current;
    const doneCount = total - queue.length;
    s.count(`${doneCount} de ${total}`);
    s.progress(doneCount, total);
    let flipped = false;
    let checked = mode === 'flip';

    const flash = el('button', 'flash');
    flash.type = 'button';
    const inner = el('span', 'flash-inner');
    const front = face('Pregunta', card.front, mode === 'flip' ? 'Toca para ver la respuesta' : 'Escribe tu respuesta debajo');
    const back = face('Respuesta', card.back);
    back.setAttribute('aria-hidden', 'true');
    inner.append(front, back);
    flash.append(inner);

    const verdict = el('p', 'flash-verdict');
    verdict.hidden = true;
    const ratings = el('div', 'flash-rate');
    ratings.setAttribute('role', 'group');
    ratings.setAttribute('aria-label', '¿Cómo te ha ido?');
    const rateButtons = GRADES.map((grade, i) => {
      const node = button('', `rate ${grade.tone}`, () => rate(i));
      node.append(el('span', '', grade.label), kbd(String(i + 1)));
      return node;
    });
    ratings.append(...rateButtons);
    ratings.hidden = true;

    flip = () => {
      if (!checked) return;
      flipped = !flipped;
      flash.classList.toggle('flipped', flipped);
      front.setAttribute('aria-hidden', String(flipped));
      back.setAttribute('aria-hidden', String(!flipped));
      if (flipped && ratings.hidden) {
        ratings.hidden = false;
        if (mode === 'flip') s.say(`Respuesta: ${card.back}`);
      }
    };
    flash.addEventListener('click', () => (checked ? flip() : answer.focus()));

    rate = (grade) => {
      if (ratings.hidden || current !== card) return;
      rateCard(card.deck, card.key, grade);
      tally[grade]++;
      gained += GRADES[grade].xp;
      award(GRADES[grade].xp);
      queue.shift();
      if (grade < 2) missed.add(card);
      // «No la sabía»: vuelve a salir en esta sesión (unas pocas veces como mucho).
      const times = repeats.get(card) ?? 0;
      if (grade === 0 && times < MAX_REPEATS) {
        repeats.set(card, times + 1);
        queue.push(card);
      }
      show();
    };

    const nodes = [flash];
    let answer = null;
    if (mode === 'write') {
      const form = el('form', 'flash-write');
      answer = el('input', 'study-input');
      answer.type = 'text';
      answer.autocomplete = 'off';
      answer.setAttribute('aria-label', `Tu respuesta a: ${card.front}`);
      answer.placeholder = 'Escribe la respuesta…';
      answer.maxLength = 300;
      const check = button('Comprobar', 'primary', () => form.requestSubmit());
      check.type = 'submit';
      form.append(answer, check);
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (checked) return;
        checked = true;
        answer.disabled = true;
        check.hidden = true;
        const result = judge(answer.value, card.back);
        const suggested = { right: 2, close: 1, wrong: 0 }[result];
        verdict.textContent = { right: '¡Correcto!', close: 'Casi: compara con la respuesta.', wrong: answer.value.trim() ? 'No coincide. Mira la respuesta.' : 'Mira la respuesta.' }[result];
        verdict.className = `flash-verdict ${GRADES[suggested].tone}`;
        verdict.hidden = false;
        flip();
        rateButtons.forEach((node, i) => node.classList.toggle('suggested', i === suggested));
        s.say(`${verdict.textContent} Respuesta: ${card.back}`);
        rateButtons[suggested].focus({ preventScroll: true });
      });
      nodes.push(form);
    }
    nodes.push(verdict, ratings);
    if (mode === 'flip') nodes.push(hints('Espacio gira', '1 2 3 califican'));
    s.show(nodes, answer ?? flash);
  }

  function done() {
    current = null;
    s.count(`${total} de ${total}`);
    s.progress(1, 1);
    gained += XP_BONUS;
    award(XP_BONUS, { session: true });
    const decks = [...new Set(entries.map((card) => card.deck))].filter((id) => getItem(id));
    for (const id of decks) recordPlay(id, 0, false);
    const isSaved = decks.length > 0;
    const perfect = tally[2] === total && tally[0] + tally[1] === 0;
    const again = [...missed];
    s.show([endScreen({
      mark: perfect ? 'star' : 'check',
      title: perfect ? '¡Todas a la primera!' : '¡Sesión completada!',
      lines: [
        `Has repasado ${plural(total, ['tarjeta', 'tarjetas'])}.`,
        isSaved ? 'Cada tarjeta volverá justo cuando toque repasarla.' : ctx.where === 'chat' ? 'Guárdalas en tu estudio y te avisaremos cuando toque repasarlas.' : '',
      ],
      chips: [[`La sabía · ${tally[2]}`, 'good'], [`Casi · ${tally[1]}`, 'mid'], [`No la sabía · ${tally[0]}`, 'bad']],
      xp: gained,
      buttons: [
        ...(again.length ? [button(`Repasar las difíciles (${again.length})`, '', () => start(again), 'replay')] : []),
        button('Empezar de nuevo', 'primary', () => start(entries)),
      ],
    })], s.body.querySelector('.study-btn'));
    if (!isSaved && ctx.where === 'chat') [...s.body.querySelectorAll('.study-end-line')].at(-1)?.classList.add('study-save-hint');
    s.say(`Sesión terminada. Has repasado ${plural(total, ['tarjeta', 'tarjetas'])}.`);
    s.body.querySelector('.study-end-actions .primary')?.focus({ preventScroll: true });
  }

  keys(s.box, (key, event) => {
    if (!current) return false;
    if ((key === ' ' || key === 'enter') && !event.target.closest('button:not(.flash)')) {
      if (event.target.closest('.flash')) return false; // el propio botón ya gira
      flip();
      return true;
    }
    if (['1', '2', '3'].includes(key)) {
      rate(Number(key) - 1);
      return true;
    }
    return false;
  });

  start(entries);
  return s.box;
}

function hints(...parts) {
  const node = el('p', 'study-hints');
  node.setAttribute('aria-hidden', 'true');
  node.append(icon('keyboard', 14), el('span', '', parts.join(' · ')));
  return node;
}

/* ---------- Test: modo Práctica y modo Examen ---------- */

function quiz(activity, ctx) {
  const s = shell(activity, ctx);
  let mode = 'practice';
  let mixed = false;
  let list;
  let index;
  let picks;
  let gained;
  let full;
  let timer = 0;
  let choose = () => {};
  let advance = null;

  s.tools.append(
    segmented('Modo del test', [{ id: 'practice', label: 'Práctica' }, { id: 'exam', label: 'Examen' }], mode, (id) => { mode = id; start(activity.items, true); }),
    shuffleToggle((on) => { mixed = on; start(activity.items, true); }),
  );

  // Barajar mezcla las preguntas y también sus opciones (sin perder cuál es la correcta).
  const prepare = (questions) => (mixed ? shuffle(questions) : questions).map((q) => {
    const order = mixed ? shuffle(q.options.map((_, i) => i)) : q.options.map((_, i) => i);
    return { ...q, source: q, options: order.map((i) => q.options[i]), correct: order.indexOf(q.correct) };
  });

  function start(questions, isFull) {
    clearInterval(timer);
    list = prepare(questions);
    full = isFull;
    index = 0;
    picks = [];
    gained = 0;
    show();
  }

  function show() {
    clearInterval(timer);
    advance = null;
    if (index === list.length) return done();
    const question = list[index];
    const exam = mode === 'exam';
    s.count(`Pregunta ${index + 1} de ${list.length}`);
    s.progress(index, list.length);
    const ask = el('p', 'quiz-ask', question.ask);
    const options = el('div', 'quiz-options');
    options.setAttribute('role', 'group');
    options.setAttribute('aria-label', 'Opciones');
    const why = el('p', 'quiz-why');
    why.hidden = true;
    const last = index === list.length - 1;
    const next = button(last ? 'Ver resultado' : 'Siguiente', 'primary quiz-next', () => {
      if (exam) picks[index] = chosen;
      index++;
      show();
    });
    next.hidden = !exam;
    next.disabled = exam;
    let chosen = -1;
    let answered = false;

    const buttons = question.options.map((option, i) => {
      const node = el('button', 'quiz-option');
      node.type = 'button';
      node.append(el('span', 'quiz-letter', LETTERS[i] ?? String(i + 1)), el('span', '', option));
      node.addEventListener('click', () => choose(i));
      return node;
    });
    options.append(...buttons);

    choose = (i) => {
      if (answered || i >= buttons.length) return;
      if (exam) {
        // En el examen se puede cambiar de opción hasta pulsar «Siguiente»; no hay pistas hasta el final.
        chosen = i;
        buttons.forEach((node, j) => {
          node.classList.toggle('chosen', j === i);
          node.setAttribute('aria-pressed', String(j === i));
        });
        next.disabled = false;
        return;
      }
      answered = true;
      picks[index] = i;
      const right = i === question.correct;
      for (const node of buttons) node.disabled = true;
      buttons[question.correct].classList.add('right');
      if (!right) buttons[i].classList.add('wrong');
      if (right) {
        gained += 3;
        award(3);
      }
      why.textContent = `${right ? '¡Correcto!' : `No es esa. La correcta es la ${LETTERS[question.correct]}.`} ${question.why}`.trim();
      why.classList.toggle('bad', !right);
      why.hidden = false;
      next.hidden = false;
      next.disabled = false;
      s.say(why.textContent);
      next.focus({ preventScroll: true });
    };
    advance = () => { if (!next.hidden && !next.disabled) next.click(); };

    const nodes = [ask, options, why];
    if (exam) {
      const clock = el('div', 'quiz-clock');
      const fillBar = el('i');
      const seconds = el('span', 'quiz-seconds');
      clock.append(icon('timer', 14), el('span', 'quiz-clock-bar', ''), seconds);
      clock.querySelector('.quiz-clock-bar').append(fillBar);
      const ends = performance.now() + EXAM_SECONDS * 1000;
      const tick = () => {
        if (!s.box.isConnected) return clearInterval(timer);
        const left = Math.max(0, ends - performance.now());
        fillBar.style.width = `${(left / (EXAM_SECONDS * 1000)) * 100}%`;
        seconds.textContent = `${Math.ceil(left / 1000)} s`;
        clock.classList.toggle('hurry', left < 8000);
        if (left === 0) {
          clearInterval(timer);
          picks[index] = chosen;
          index++;
          s.say('Se acabó el tiempo de esta pregunta.');
          show();
        }
      };
      tick();
      timer = setInterval(tick, 250);
      nodes.unshift(clock);
    }
    nodes.push(next, hints(exam ? 'A B C D eligen · Intro sigue' : 'A B C D o 1 2 3 4 responden'));
    s.show(nodes, buttons[0]);
  }

  function done() {
    clearInterval(timer);
    const exam = mode === 'exam';
    const score = list.reduce((sum, q, i) => sum + (picks[i] === q.correct ? 1 : 0), 0);
    const ratio = score / list.length;
    if (exam) {
      gained += Math.round(score * 4.5);
    }
    gained += XP_BONUS + (ratio === 1 && full ? 10 : 0);
    award(gained - (exam ? 0 : score * 3), { session: true, perfect: ratio === 1 && full, exam });
    recordPlay(activity.id, ratio, full);
    const best = bestOf(activity.id);
    s.count('Resultado');
    s.progress(1, 1);
    const failed = list.map((q, i) => ({ q, pick: picks[i] })).filter(({ q, pick }) => pick !== q.correct);
    let review = null;
    if (failed.length && exam) {
      review = el('details', 'quiz-review');
      review.open = true;
      review.append(el('summary', '', `Repasa tus fallos (${failed.length})`));
      const items = el('ol', '');
      for (const { q, pick } of failed) {
        const item = el('li', '');
        item.append(el('b', '', q.ask), el('span', 'quiz-review-bad', `Tu respuesta: ${pick >= 0 ? q.options[pick] : 'sin responder'}`), el('span', 'quiz-review-good', `Correcta: ${q.options[q.correct]}`));
        if (q.why) item.append(el('span', 'quiz-review-why', q.why));
        items.append(item);
      }
      review.append(items);
    }
    const verdict = ratio === 1 ? '¡Perfecto!' : ratio >= 0.7 ? '¡Muy bien!' : ratio >= 0.5 ? 'Vas por buen camino' : 'Toca repasar un poco más';
    s.show([endScreen({
      ratio,
      label: grade10(ratio),
      title: verdict,
      lines: [
        `Has acertado ${score} de ${plural(list.length, ['pregunta', 'preguntas'])}${exam ? ' en modo Examen' : ''}. Nota: ${grade10(ratio)} sobre 10.`,
        best !== null && best !== undefined && full ? `Tu mejor nota: ${grade10(best)}.` : '',
      ],
      xp: gained,
      extra: review,
      buttons: [
        ...(failed.length ? [button(`Repetir solo las falladas (${failed.length})`, '', () => start(failed.map(({ q }) => q.source), false), 'replay')] : []),
        button('Repetir el test', 'primary', () => start(activity.items, true)),
      ],
    })]);
    s.say(`${verdict} Nota: ${grade10(ratio)} sobre 10.`);
    s.body.querySelector('.study-end-actions .primary')?.focus({ preventScroll: true });
  }

  keys(s.box, (key, event) => {
    if (index === undefined || index >= list.length) return false;
    const at = 'abcdefgh'.indexOf(key);
    const digit = Number(key) - 1;
    if (at >= 0 && key.length === 1) return choose(at), true;
    if (digit >= 0 && digit < 8) return choose(digit), true;
    if (key === 'enter' && advance && !event.target.closest('button')) return advance(), true;
    return false;
  });

  start(activity.items, true);
  return s.box;
}

/* ---------- Verdadero o falso ---------- */

function trueFalse(activity, ctx) {
  const s = shell(activity, ctx);
  let mixed = false;
  let list;
  let index;
  let score;
  let combo;
  let gained;
  let answer = () => {};
  let advance = null;
  s.tools.append(shuffleToggle((on) => { mixed = on; start(); }));

  function start() {
    list = mixed ? shuffle(activity.items) : activity.items;
    index = 0;
    score = 0;
    combo = 0;
    gained = 0;
    show();
  }

  function show() {
    advance = null;
    if (index === list.length) return done();
    const entry = list[index];
    s.count(`${index + 1} de ${list.length}`);
    s.progress(index, list.length);
    const card = el('div', 'tf-card');
    card.append(el('span', 'tf-kicker', '¿Verdadero o falso?'), el('p', 'tf-text', entry.text));
    const streakTag = el('span', 'tf-combo');
    streakTag.hidden = combo < 2;
    streakTag.append(icon('flame', 14), el('span', '', `${combo} seguidas`));
    card.append(streakTag);
    const row = el('div', 'tf-buttons');
    const yes = button('Verdadero', 'tf-yes', () => answer(true), 'check');
    const no = button('Falso', 'tf-no', () => answer(false), 'close');
    yes.append(kbd('V'));
    no.append(kbd('F'));
    row.append(yes, no);
    const why = el('p', 'quiz-why');
    why.hidden = true;
    const next = button(index === list.length - 1 ? 'Ver resultado' : 'Siguiente', 'primary', () => { index++; show(); });
    next.hidden = true;
    let answered = false;
    answer = (value) => {
      if (answered) return;
      answered = true;
      const right = value === entry.truth;
      yes.disabled = true;
      no.disabled = true;
      (value ? yes : no).classList.add(right ? 'right' : 'wrong');
      (entry.truth ? yes : no).classList.add('right');
      card.classList.add(right ? 'is-right' : 'is-wrong');
      if (right) {
        score++;
        combo++;
        gained += 2;
        award(2);
      } else combo = 0;
      why.textContent = `${right ? '¡Bien!' : `No: es ${entry.truth ? 'verdadera' : 'falsa'}.`} ${entry.why}`.trim();
      why.classList.toggle('bad', !right);
      why.hidden = false;
      next.hidden = false;
      s.say(why.textContent);
      next.focus({ preventScroll: true });
    };
    advance = () => { if (!next.hidden) next.click(); };
    s.show([card, row, why, next, hints('V verdadero · F falso · Intro sigue')], yes);
  }

  function done() {
    const ratio = score / list.length;
    gained += XP_BONUS;
    award(XP_BONUS, { session: true });
    recordPlay(activity.id, ratio, true);
    s.count('Resultado');
    s.progress(1, 1);
    s.show([endScreen({
      ratio,
      label: `${score}/${list.length}`,
      title: ratio === 1 ? '¡Pleno!' : ratio >= 0.7 ? '¡Buen ojo!' : 'Sigue practicando',
      lines: [`Has acertado ${score} de ${plural(list.length, ['afirmación', 'afirmaciones'])}.`],
      xp: gained,
      buttons: [button('Jugar otra vez', 'primary', start)],
    })]);
    s.say(`Has acertado ${score} de ${list.length}.`);
    s.body.querySelector('.study-end-actions .primary')?.focus({ preventScroll: true });
  }

  keys(s.box, (key, event) => {
    if (key === 'v') return answer(true), true;
    if (key === 'f') return answer(false), true;
    if (key === 'enter' && advance && !event.target.closest('button')) return advance(), true;
    return false;
  });
  start();
  return s.box;
}

/* ---------- Unir parejas ---------- */

const ROUND = 5;
const clock = (ms) => {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

function pairs(activity, ctx) {
  const s = shell(activity, ctx);
  let rounds;
  let round;
  let tries;
  let found;
  let begun;
  let timer = 0;

  function start() {
    clearInterval(timer);
    const all = shuffle(activity.items);
    rounds = [];
    for (let i = 0; i < all.length; i += ROUND) rounds.push(all.slice(i, i + ROUND));
    // Que la última ronda no se quede con una sola pareja.
    if (rounds.length > 1 && rounds.at(-1).length === 1) rounds.at(-2).push(...rounds.pop());
    round = 0;
    tries = 0;
    found = 0;
    begun = 0;
    show();
  }

  const status = () => {
    s.count(`${found}/${activity.items.length} · ${clock(begun ? performance.now() - begun : 0)}`);
    s.progress(found, activity.items.length);
  };

  function show() {
    if (round === rounds.length) return done();
    const set = rounds[round];
    const grid = el('div', 'pairs-grid');
    const left = el('div', 'pairs-col');
    const right = el('div', 'pairs-col');
    left.setAttribute('aria-label', 'Términos');
    right.setAttribute('aria-label', 'Definiciones');
    left.setAttribute('role', 'group');
    right.setAttribute('role', 'group');
    let picked = null;
    let remaining = set.length;
    const tile = (pair, side) => {
      const node = el('button', `pairs-tile ${side}`);
      node.type = 'button';
      node.append(el('span', '', side === 'term' ? pair.term : pair.def));
      node.setAttribute('aria-pressed', 'false');
      node.addEventListener('click', () => pick(node, pair, side));
      return node;
    };
    const pick = (node, pair, side) => {
      if (!begun) {
        begun = performance.now();
        timer = setInterval(() => (s.box.isConnected ? status() : clearInterval(timer)), 1000);
      }
      if (!picked || picked.side === side) {
        if (picked) picked.node.setAttribute('aria-pressed', 'false');
        picked = picked?.node === node ? null : { node, pair, side };
        if (picked) node.setAttribute('aria-pressed', 'true');
        return;
      }
      tries++;
      const other = picked;
      picked = null;
      other.node.setAttribute('aria-pressed', 'false');
      if (other.pair === pair) {
        found++;
        remaining--;
        for (const hit of [node, other.node]) {
          hit.classList.add('matched');
          hit.disabled = true;
        }
        award(2);
        s.say(`Bien: ${pair.term}.`);
        status();
        if (!remaining) {
          round++;
          setTimeout(show, 450);
        } else grid.querySelector('.pairs-tile:not(:disabled)')?.focus({ preventScroll: true });
      } else {
        for (const miss of [node, other.node]) {
          miss.classList.remove('miss');
          void miss.offsetWidth;
          miss.classList.add('miss');
        }
        s.say('No es su pareja. Prueba otra vez.');
      }
    };
    left.append(...set.map((pair) => tile(pair, 'term')));
    right.append(...shuffle(set).map((pair) => tile(pair, 'def')));
    grid.append(left, right);
    const lead = el('p', 'pairs-lead', rounds.length > 1 ? `Ronda ${round + 1} de ${rounds.length} · toca un término y después su definición` : 'Toca un término y después su definición');
    status();
    s.show([lead, grid], left.firstChild);
  }

  function done() {
    clearInterval(timer);
    const time = begun ? performance.now() - begun : 0;
    const total = activity.items.length;
    const clean = tries === total;
    const accuracy = tries ? total / tries : 1;
    const gained = total * 2 + XP_BONUS + (clean ? 5 : 0);
    award(XP_BONUS + (clean ? 5 : 0), { session: true, cleanPairs: clean });
    recordPlay(activity.id, accuracy, true);
    s.count(`${total}/${total} · ${clock(time)}`);
    s.progress(1, 1);
    s.show([endScreen({
      mark: clean ? 'star' : 'pairs',
      title: clean ? '¡Sin un solo fallo!' : '¡Todas unidas!',
      lines: [`${plural(total, ['pareja', 'parejas'])} en ${clock(time)} con ${plural(tries, ['intento', 'intentos'])}.`],
      chips: [[`Precisión · ${Math.round(accuracy * 100)} %`, accuracy >= 0.8 ? 'good' : 'mid'], [`Tiempo · ${clock(time)}`, '']],
      xp: gained,
      buttons: [button('Jugar otra vez', 'primary', start)],
    })]);
    s.say(`Has unido todas las parejas en ${clock(time)}.`);
    s.body.querySelector('.study-end-actions .primary')?.focus({ preventScroll: true });
  }

  start();
  return s.box;
}

/* ---------- Rellenar huecos ---------- */

function gaps(activity, ctx) {
  const s = shell(activity, ctx);
  let mixed = false;
  let list;
  let index;
  let score;
  let gained;
  s.tools.append(shuffleToggle((on) => { mixed = on; start(); }));

  function start() {
    list = mixed ? shuffle(activity.items) : activity.items;
    index = 0;
    score = 0;
    gained = 0;
    show();
  }

  function show() {
    if (index === list.length) return done();
    const entry = list[index];
    s.count(`${index + 1} de ${list.length}`);
    s.progress(index, list.length);
    const form = el('form', 'gaps-form');
    const sentence = el('p', 'gaps-sentence');
    const input = el('input', 'gaps-input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.maxLength = 120;
    input.setAttribute('aria-label', `Hueco: ${entry.before} … ${entry.after}`.replace(/\s+/g, ' '));
    input.style.setProperty('--w', `${Math.min(22, Math.max(6, entry.answer.length + 2))}ch`);
    sentence.append(document.createTextNode(entry.before), input, document.createTextNode(entry.after));
    const hint = el('p', 'gaps-hint');
    hint.hidden = true;
    const feedback = el('p', 'quiz-why');
    feedback.hidden = true;
    let usedHint = false;
    let checked = false;
    const hintBtn = button('Pista', '', () => {
      usedHint = true;
      hint.textContent = entry.hint || `Empieza por «${entry.answer.charAt(0).toUpperCase()}» y tiene ${plural(entry.answer.length, ['letra', 'letras'])}.`;
      hint.hidden = false;
      hintBtn.disabled = true;
      s.say(hint.textContent);
      input.focus();
    }, 'bulb');
    const check = button('Comprobar', 'primary', () => form.requestSubmit());
    check.type = 'submit';
    const next = button(index === list.length - 1 ? 'Ver resultado' : 'Siguiente', 'primary', () => { index++; show(); });
    next.hidden = true;
    const row = el('div', 'gaps-actions');
    row.append(hintBtn, check, next);
    form.append(sentence, hint, feedback, row);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (checked) return;
      checked = true;
      const result = judge(input.value, entry.answer, entry.alts);
      const right = result === 'right';
      input.readOnly = true;
      input.classList.add(right ? 'right' : 'wrong');
      const exact = right && input.value.trim().toLowerCase() === entry.answer.toLowerCase();
      if (right) {
        score++;
        const xp = usedHint ? 2 : 3;
        gained += xp;
        award(xp);
      }
      feedback.textContent = right ? (exact ? '¡Exacto!' : `¡Bien! Se escribe «${entry.answer}».`) : `${result === 'close' ? 'Casi.' : 'No es eso.'} La respuesta es «${entry.answer}».`;
      feedback.classList.toggle('bad', !right);
      feedback.hidden = false;
      check.hidden = true;
      hintBtn.hidden = true;
      next.hidden = false;
      s.say(feedback.textContent);
      next.focus({ preventScroll: true });
    });
    s.show([form], input);
  }

  function done() {
    const ratio = score / list.length;
    gained += XP_BONUS;
    award(XP_BONUS, { session: true });
    recordPlay(activity.id, ratio, true);
    s.count('Resultado');
    s.progress(1, 1);
    s.show([endScreen({
      ratio,
      label: `${score}/${list.length}`,
      title: ratio === 1 ? '¡Ni un hueco vacío!' : ratio >= 0.7 ? '¡Muy bien!' : 'Sigue practicando',
      lines: [`Has completado bien ${score} de ${plural(list.length, ['frase', 'frases'])}.`],
      xp: gained,
      buttons: [button('Jugar otra vez', 'primary', start)],
    })]);
    s.say(`Has completado bien ${score} de ${list.length}.`);
    s.body.querySelector('.study-end-actions .primary')?.focus({ preventScroll: true });
  }

  start();
  return s.box;
}

/* ---------- Mapa mental ---------- */

function mindMap(activity, ctx) {
  const s = shell(activity, ctx);
  let quizMode = false;
  let opened;
  let rewarded = false;
  const branches = [];
  const tree = el('div', 'map-tree');
  const center = el('div', 'map-center');
  center.append(el('span', 'orb orb-xs'), el('b', '', activity.center ?? activity.title));
  center.firstChild.setAttribute('aria-hidden', 'true');
  const list = el('ul', 'map-branches');
  activity.items.forEach((branch, i) => {
    const item = el('li', 'map-branch');
    item.style.setProperty('--c', `var(--map-${i % 6})`);
    item.style.setProperty('--d', i);
    const head = el('button', 'map-head');
    head.type = 'button';
    const ideasId = `map-${activity.id}-${i}-${Math.random().toString(36).slice(2, 7)}`;
    head.setAttribute('aria-controls', ideasId);
    head.append(el('span', 'map-dot'), el('span', 'map-name', branch.name), el('span', 'map-n', String(branch.ideas.length)), icon('chevron', 14));
    const ideas = el('ul', 'map-ideas');
    ideas.id = ideasId;
    for (const idea of branch.ideas) ideas.append(el('li', '', idea));
    item.append(head, ideas);
    const set = (open) => {
      head.setAttribute('aria-expanded', String(open));
      item.classList.toggle('open', open);
    };
    head.addEventListener('click', () => {
      const open = head.getAttribute('aria-expanded') !== 'true';
      set(open);
      if (open && quizMode) {
        opened.add(i);
        status();
      }
    });
    branches.push({ set });
    list.append(item);
  });
  tree.append(center, list);

  const lead = el('p', 'map-lead');
  const toggleAll = button('Plegar todo', '', () => {
    const open = toggleAll.textContent === 'Desplegar todo';
    for (const branch of branches) branch.set(open);
    toggleAll.lastChild.textContent = open ? 'Plegar todo' : 'Desplegar todo';
  }, 'expand');
  const test = button('Ponte a prueba', '', () => setQuiz(!quizMode), 'eye');
  test.setAttribute('aria-pressed', 'false');
  s.tools.append(test, toggleAll);

  function status() {
    if (!quizMode) {
      s.count(nounOf('map', activity.items.length));
      s.progress(1, 1);
      lead.textContent = 'Toca una rama para plegarla o desplegarla.';
      return;
    }
    s.count(`${opened.size} de ${activity.items.length}`);
    s.progress(opened.size, activity.items.length);
    lead.textContent = 'Antes de abrir cada rama, intenta recordar sus ideas.';
    if (opened.size === activity.items.length) {
      lead.textContent = '¡Mapa repasado! ¿Cuántas ideas recordabas?';
      if (!rewarded) {
        rewarded = true;
        const xp = activity.items.length * 2 + XP_BONUS;
        award(xp, { session: true });
        recordPlay(activity.id, 1, true);
        s.say(`Mapa repasado. Has ganado ${xp} puntos de experiencia.`);
      }
    }
  }

  function setQuiz(on) {
    quizMode = on;
    opened = new Set();
    rewarded = false;
    test.setAttribute('aria-pressed', String(on));
    tree.classList.toggle('quiz', on);
    for (const branch of branches) branch.set(!on);
    toggleAll.lastChild.textContent = on ? 'Desplegar todo' : 'Plegar todo';
    status();
  }

  for (const branch of branches) branch.set(true);
  status();
  s.show([lead, tree], ctx.autofocus ? test : null);
  return s.box;
}

const PLAYERS = { cards, quiz, tf: trueFalse, pairs, gaps, map: mindMap };

// Monta una actividad (ya leída) en su componente interactivo.
export function play(activity, ctx = {}) {
  return PLAYERS[activity.kind](activity, ctx);
}

export { saved as isActivitySaved };
