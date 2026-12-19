// Memoria de Qlever: datos duraderos que la persona cuenta de sí misma («me llamo Ana», «soy vegetariana») y que Qlever
// recuerda en los chats siguientes. Se guardan en este dispositivo, por cuenta. La IA propone qué recordar con una marca
// al final de su respuesta (prompts.js) y aquí se guarda, se enseña bajo la respuesta (con «Deshacer») y se gestiona en
// el panel «Memoria».
import { addSideTool, app, on } from './hooks.js';
import { MEMORY, cleanMemory } from './prompts.js';
import { createModal, el, icon, notify, store, uid } from './ui.js';

let owner = 'invitado';
const key = () => `memory.${owner}`;
const incognito = () => document.body.classList.contains('incognito');

function read() {
  try {
    const data = JSON.parse(store.get(key()));
    return { on: data?.on !== false, items: Array.isArray(data?.items) ? data.items : [] };
  } catch {
    return { on: true, items: [] };
  }
}
const write = (data) => store.set(key(), JSON.stringify(data));

// Lo que viaja con cada mensaje: null si la memoria está apagada o el chat es de incógnito.
export function memoryForRequest() {
  if (incognito()) return null;
  const { on: enabled, items } = read();
  return enabled ? cleanMemory(items.map((item) => item.text)) : null;
}

const norm = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]/g, '').trim();

// Guarda datos nuevos (sin repetir los que ya están). Devuelve los que se guardaron: [{ id, text }].
export function remember(facts) {
  if (incognito() || !facts?.length) return [];
  const data = read();
  if (!data.on) return [];
  const known = new Set(data.items.map((item) => norm(item.text)));
  const added = [];
  for (const fact of facts) {
    const text = String(fact).replace(/[\[\]\n\r]+/g, ' ').trim().slice(0, MEMORY.chars);
    if (text.length < 3 || known.has(norm(text))) continue;
    known.add(norm(text));
    added.push({ id: uid(), text, at: Date.now() });
  }
  if (!added.length) return [];
  data.items = [...added, ...data.items].slice(0, MEMORY.items);
  if (!write(data)) return [];
  if (view && !view.modal.modal.hidden) render();
  return added;
}

function forget(id) {
  const data = read();
  data.items = data.items.filter((item) => item.id !== id);
  write(data);
}

// «Recuerda que…» dicho por la persona: si la IA no lo marcó, se guarda igualmente.
const ASK = /^(?:por favor,?\s*)?(?:recuerda|acuérdate de|acuerdate de|apunta|no olvides|ten en cuenta)\s+(?:que\s+)?(.{3,200}?)[.!]?$/iu;
export function explicitFact(text) {
  const match = String(text ?? '').trim().match(ASK);
  return match ? match[1].trim().replace(/^./, (c) => c.toUpperCase()) : null;
}

/* ---------- Bajo la respuesta: «Recordado» con «Deshacer» ---------- */

function noteFor(reply, message) {
  const saved = (message.memorySaved ?? []).filter((item) => !item.undone);
  reply.content.querySelector(':scope > .mem-note')?.remove();
  if (!saved.length) return;
  const note = el('div', 'mem-note');
  note.append(icon('brain', 15));
  const text = el('span', 'mem-text');
  text.append(el('b', '', 'Recordado: '), saved.map((item) => item.text).join(' · '));
  const undo = el('button', 'mem-btn', 'Deshacer');
  undo.type = 'button';
  undo.addEventListener('click', () => {
    for (const item of saved) {
      forget(item.id);
      item.undone = true;
    }
    app.persist?.();
    note.classList.add('leaving');
    setTimeout(() => note.remove(), 250);
    notify('Hecho: Qlever ya no lo recuerda.');
  });
  const manage = el('button', 'mem-btn', 'Ver memoria');
  manage.type = 'button';
  manage.addEventListener('click', openMemory);
  note.append(text, undo, manage);
  const actions = reply.content.querySelector(':scope > .actions, :scope > .msg-actions');
  if (actions) actions.before(note);
  else reply.content.append(note);
}

on('reply', ({ reply, message }) => noteFor(reply, message));

/* ---------- Panel «Memoria» ---------- */

let view = null;
function memoryView() {
  if (view) return view;
  const modal = createModal({ id: 'memory-modal', title: 'Memoria', lead: 'Lo que Qlever recuerda de ti para ayudarte mejor en cualquier chat. Se guarda solo en este dispositivo y nunca en incógnito.', className: 'memory-card' });
  const toggle = el('label', 'mem-switch');
  const box = el('input');
  box.type = 'checkbox';
  box.setAttribute('role', 'switch');
  toggle.append(box, el('span', 'mem-track'), el('span', 'mem-label', 'Usar la memoria'));
  box.addEventListener('change', () => {
    const data = read();
    data.on = box.checked;
    write(data);
    render();
    notify(box.checked ? 'Memoria activada.' : 'Memoria desactivada: Qlever no usará ni guardará nada.');
  });
  const form = el('form', 'mem-add');
  const field = el('input');
  field.type = 'text';
  field.maxLength = MEMORY.chars;
  field.placeholder = 'Añade algo: «Prefiero respuestas cortas», «Estudio 2.º de Bachillerato»…';
  field.setAttribute('aria-label', 'Añadir a la memoria');
  const add = el('button', 'mem-add-btn');
  add.type = 'submit';
  add.append(icon('send', 15));
  add.setAttribute('aria-label', 'Añadir');
  form.append(field, add);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = field.value.trim();
    if (!text) return field.focus();
    if (!read().on) return notify('Activa la memoria para añadir cosas.');
    if (!remember([text]).length) notify('Eso ya lo recuerda.');
    field.value = '';
    render();
  });
  const list = el('ul', 'mem-list');
  const empty = el('div', 'mem-empty');
  const art = el('span', 'mem-empty-art');
  art.append(icon('brain', 30));
  empty.append(art, el('h3', '', 'Todavía no recuerda nada'), el('p', '', 'Cuéntale cosas de ti en cualquier chat («me llamo Lucía y estudio enfermería») o escribe «recuerda que…». También puedes añadirlas aquí.'));
  const clear = el('button', 'mem-clear', 'Borrar toda la memoria');
  clear.type = 'button';
  clear.addEventListener('click', () => {
    if (!confirm('¿Borrar todo lo que Qlever recuerda de ti?')) return;
    const data = read();
    data.items = [];
    write(data);
    render();
    notify('Memoria borrada.');
  });
  modal.body.append(toggle, form, list, empty, clear);
  view = { modal, box, list, empty, clear, form };
  return view;
}

function render() {
  const { box, list, empty, clear, form } = memoryView();
  const data = read();
  box.checked = data.on;
  form.classList.toggle('off', !data.on);
  list.classList.toggle('off', !data.on);
  list.replaceChildren();
  data.items.forEach((item, i) => {
    const li = el('li', 'mem-item');
    li.style.setProperty('--i', String(Math.min(i, 12)));
    li.append(el('span', 'mem-dot'), el('span', 'mem-item-text', item.text));
    const remove = el('button', 'icon-btn mem-remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Olvidar: ${item.text}`);
    remove.title = 'Olvidar';
    remove.append(icon('close', 14));
    remove.addEventListener('click', () => {
      li.classList.add('leaving');
      setTimeout(() => {
        forget(item.id);
        render();
      }, 220);
    });
    li.append(remove);
    list.append(li);
  });
  empty.hidden = data.items.length > 0;
  clear.hidden = !data.items.length;
}

export function openMemory() {
  render();
  memoryView().modal.open();
}

on('account', ({ user }) => {
  owner = user?.id ?? 'invitado';
});

addSideTool({ label: 'Memoria', icon: 'brain', onClick: openMemory });
