// Bloques de estudio dentro de una respuesta: la IA devuelve cada actividad como datos (JSON) en un bloque de código con
// etiqueta propia y aquí se convierte en algo que se usa, con su botón «Guardar en mi estudio».
import * as billing from './billing.js';
import { registerBlock } from './blocks.js';
import { on } from './hooks.js';
import { el, icon, notify } from './ui.js';
import { getItem, onChange, saveItem } from './studystore.js';
import { guessKind, nounOf, parseActivity } from './studykit.js';
import { play } from './studyplay.js';
import { openHub } from './studyhub.js';

const BLOCKS = [
  { lang: 'qlever-tarjetas', kind: 'cards', building: 'Preparando tus tarjetas…', broken: 'No se pudieron preparar las tarjetas. Pídelas otra vez.' },
  { lang: 'qlever-test', kind: 'quiz', building: 'Preparando tu test…', broken: 'No se pudo preparar el test. Pídelo otra vez.' },
  { lang: 'qlever-vf', kind: 'tf', building: 'Preparando el verdadero o falso…', broken: 'No se pudo preparar el verdadero o falso. Pídelo otra vez.' },
  { lang: 'qlever-parejas', kind: 'pairs', building: 'Preparando las parejas…', broken: 'No se pudieron preparar las parejas. Pídelas otra vez.' },
  { lang: 'qlever-huecos', kind: 'gaps', building: 'Preparando las frases con huecos…', broken: 'No se pudieron preparar las frases con huecos. Pídelas otra vez.' },
  { lang: 'qlever-mapa', kind: 'map', building: 'Dibujando tu mapa mental…', broken: 'No se pudo preparar el mapa mental. Pídelo otra vez.' },
];

// Guardar en el centro de estudio. Si ya está guardada, lo dice y abre el centro.
function saveButton(activity) {
  const node = el('button', 'study-save');
  node.type = 'button';
  node.dataset.studySave = activity.id;
  let savedAt = 0;
  node.addEventListener('click', () => {
    // Un doble clic al guardar no debe abrir el centro de golpe.
    if (Date.now() - savedAt < 800) return;
    if (getItem(activity.id)) return openHub(activity.id);
    const plan = billing.currentPlan();
    const result = saveItem({ id: activity.id, kind: activity.kind, title: activity.title, data: { items: activity.items, ...(activity.center && { center: activity.center }) } }, plan.savedDecks);
    if (result === 'limit') {
      notify(`Con el plan ${plan.name} puedes guardar hasta ${plan.savedDecks} actividades. Mejora tu plan para guardar más.`);
      billing.openPlans();
      return;
    }
    savedAt = Date.now();
    node.classList.add('just-saved');
    node.closest('.study')?.querySelector('.study-save-hint')?.remove();
    // Si el dispositivo no deja guardar, ya se ha avisado de ello: no se dice «Guardado».
    if (result === 'saved') notify('Guardado en tu estudio. Lo tienes en el Centro de estudio.');
  });
  paint(node);
  return node;
}

function paint(node) {
  const isSaved = Boolean(getItem(node.dataset.studySave));
  node.classList.toggle('is-saved', isSaved);
  node.replaceChildren(icon(isSaved ? 'saved' : 'bookmark', 16), el('span', '', isSaved ? 'En tu estudio' : 'Guardar en mi estudio'));
  node.title = isSaved ? 'Abrir el centro de estudio' : 'Guardar en el centro de estudio para repasarla cuando toque';
}

// Los botones del chat reflejan al momento lo que se guarda o se borra (también desde el centro).
onChange(() => {
  for (const node of document.querySelectorAll('[data-study-save]')) paint(node);
});

// Aviso discreto cuando la IA ha devuelto más de lo que permite el plan.
function limitNote(kind, max, total) {
  const note = el('p', 'study-limit');
  note.append(icon('info', 14), el('span', '', `Tu plan permite hasta ${nounOf(kind, max)} por actividad (se han preparado ${total}). `));
  const link = el('button', 'study-link', 'Ver planes');
  link.type = 'button';
  link.addEventListener('click', billing.openPlans);
  note.append(link);
  return note;
}

function render(block, raw) {
  const parsed = parseActivity(block.kind, raw);
  if (!parsed) return el('p', 'study-broken', block.broken);
  const max = billing.currentPlan().studyItems;
  const activity = { ...parsed, items: parsed.items.slice(0, max) };
  return play(activity, {
    where: 'chat',
    tools: [saveButton(activity)],
    note: parsed.total > max ? limitNote(block.kind, max, parsed.total) : null,
    dueFirst: Boolean(getItem(activity.id)),
  });
}

for (const block of BLOCKS) registerBlock({ lang: block.lang, building: block.building, render: (raw) => render(block, raw) });

// A veces el modelo se equivoca de etiqueta («json», ninguna, «qlever-map»…) o escribe el JSON sin bloque. Si lo que
// llega tiene la forma exacta de una actividad, se monta igual en vez de enseñar el JSON.
function rescue(md) {
  if (!md || md.querySelector('.study, .study-broken')) return;
  for (const code of md.querySelectorAll('pre > code')) {
    const lang = [...code.classList].find((name) => name.startsWith('language-'))?.slice(9) ?? '';
    if (lang && lang !== 'json' && !lang.startsWith('qlever')) continue;
    const kind = guessKind(code.textContent);
    if (!kind) continue;
    code.parentElement.replaceWith(render(BLOCKS.find((block) => block.kind === kind), code.textContent));
    return;
  }
  if (md.querySelector('pre')) return;
  const text = md.textContent;
  const from = text.indexOf('{');
  const to = text.lastIndexOf('}');
  if (from < 0 || to <= from) return;
  const kind = guessKind(text.slice(from, to + 1));
  if (!kind) return;
  // Se sustituyen los párrafos que contienen el JSON (del primero con «{» al último con «}»).
  const parts = [...md.children];
  const first = parts.findIndex((node) => node.textContent.includes('{'));
  const last = parts.findLastIndex((node) => node.textContent.includes('}'));
  if (first < 0 || last < first) return;
  parts[first].replaceWith(render(BLOCKS.find((block) => block.kind === kind), text.slice(from, to + 1)));
  for (const node of parts.slice(first + 1, last + 1)) node.remove();
}

on('reply', ({ reply }) => rescue(reply.md));
