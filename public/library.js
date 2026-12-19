import { $, el, icon, notify, openMenu, store, uid } from './ui.js';

const TITLE_CHARS = 48;
const SNIPPET_CHARS = 34;
const nav = $('library');

let userKey = 'invitado';
let data = { folders: [], chats: [] };
let activeId = null;
let handlers = { onOpen() {}, onDeleteActive() {}, onExport() {} };
let query = '';
let warnedFull = false;
let unsaved = false; // el último guardado falló: lo que hay en memoria es lo único que vale
let renaming = false;
let renderLater = false;

const storageKey = () => `data.${userKey}`;

function load() {
  try {
    const parsed = JSON.parse(store.get(storageKey()));
    data = { folders: parsed?.folders ?? [], chats: parsed?.chats ?? [] };
  } catch {
    data = { folders: [], chats: [] };
  }
}

function save() {
  unsaved = !store.set(storageKey(), JSON.stringify(data));
  if (!unsaved || warnedFull) return;
  warnedFull = true;
  notify('No se pudo guardar el historial en este dispositivo: el almacenamiento está lleno o desactivado.');
}

// Todo cambio se aplica sobre lo último guardado y no sobre la copia en memoria: Qlever puede estar abierto en otra
// pestaña (o en la app instalada), y así ninguna pisa lo que guardó la otra. Los cambios localizan lo suyo por `id`.
function change(mutate) {
  if (!unsaved) load();
  mutate(data);
  save();
  render();
}

const findChat = (id) => data.chats.find((c) => c.id === id);
const findFolder = (id) => data.folders.find((f) => f.id === id);

// Lo que se guarda de cada mensaje: todo menos lo que solo vale mientras el chat está abierto (la imagen a tamaño
// completo, el contenido de los archivos adjuntos y cualquier campo cuyo nombre empiece por «_»).
function slimMessage({ imageFull, attachments, ...rest }) {
  const kept = Object.fromEntries(Object.entries(rest).filter(([key, value]) => !key.startsWith('_') && value !== undefined && value !== null));
  return {
    ...kept,
    ...(attachments?.length && { attachments: attachments.map(({ kind, name, detail, thumb }) => ({ kind, name, detail, thumb })) }),
  };
}

function titleFrom(chat) {
  const first = chat.messages[0];
  const text = (first?.content || first?.attachments?.[0]?.name || 'Chat nuevo').replace(/\s+/g, ' ').trim();
  return text.length > TITLE_CHARS ? `${text.slice(0, TITLE_CHARS).trimEnd()}…` : text;
}

// Guarda la conversación abierta (la crea si aún no existe) y devuelve su id.
export function saveChat(chat) {
  let id = chat.id;
  change((d) => {
    let entry = d.chats.find((c) => c.id === id);
    if (!entry) {
      entry = { id: uid(), title: titleFrom(chat), folderId: null };
      d.chats.push(entry);
      id = entry.id;
    }
    entry.messages = chat.messages.map(slimMessage);
    entry.updatedAt = Date.now();
    activeId = entry.id;
  });
  return id;
}

// Guarda una conversación que ya no está abierta (por ejemplo, la respuesta que llegó tras cambiar de chat).
// No la crea si ya no existe ni cambia cuál está activa.
export function updateChat(chat) {
  if (!chat.id) return;
  change((d) => {
    const entry = d.chats.find((c) => c.id === chat.id);
    if (!entry) return;
    entry.messages = chat.messages.map(slimMessage);
    entry.updatedAt = Date.now();
  });
}

export function getChat(id) {
  if (!unsaved) load();
  const entry = findChat(id);
  return entry ? JSON.parse(JSON.stringify(entry)) : null;
}

// Todas las conversaciones guardadas de la cuenta (copia): para los módulos que las recorren (galería, buscador…).
export function allChats() {
  if (!unsaved) load();
  return JSON.parse(JSON.stringify(data.chats));
}

export function deleteChat(id) {
  if (activeId === id) activeId = null;
  change((d) => { d.chats = d.chats.filter((c) => c.id !== id); });
}

export function setActive(id) {
  activeId = id;
  render();
}

// Chats en los que Qlever sigue respondiendo (aunque no estén abiertos): llevan un indicador animado.
let runningIds = new Set();
export function setRunning(ids) {
  runningIds = new Set(ids);
  render();
}

export function setUser(key) {
  userKey = key ?? 'invitado';
  activeId = null;
  unsaved = false;
  load();
  render();
}

function newFolder(andMoveChat = null) {
  // Con una búsqueda activa no se pintan las carpetas: se vacía para que la nueva se vea y se pueda nombrar.
  $('chat-search').value = '';
  query = '';
  const folder = { id: uid(), name: 'Nueva carpeta', open: true };
  change((d) => {
    d.folders.push(folder);
    const chat = andMoveChat && d.chats.find((c) => c.id === andMoveChat);
    if (chat) chat.folderId = folder.id;
  });
  startRename(nav.querySelector(`[data-folder="${folder.id}"] .row-name`), folder.name, (name) => renameFolder(folder.id, name));
}

const renameFolder = (id, name) => change(() => { const folder = findFolder(id); if (folder) folder.name = name; });
const renameChat = (id, name) => change(() => { const chat = findChat(id); if (chat) chat.title = name; });

export function initLibrary(callbacks) {
  handlers = callbacks;
  load();
  render();
  $('chat-search').addEventListener('input', (event) => {
    query = event.target.value.trim().toLowerCase();
    render();
  });
  $('new-folder').addEventListener('click', () => newFolder());
  // Otra pestaña ha guardado algo de esta misma cuenta: se enseña al momento.
  window.addEventListener('storage', (event) => {
    if (event.key !== `qlever.${storageKey()}` || unsaved) return;
    load();
    render();
  });
}

/* ---------- Pintado ---------- */

function startRename(label, currentName, apply) {
  if (!label) return;
  const field = el('input', 'row-rename');
  field.value = currentName;
  field.maxLength = 80;
  field.setAttribute('aria-label', 'Nombre');
  let done = false;
  renaming = true;
  const finish = (commit) => {
    if (done) return;
    done = true;
    renaming = false;
    renderLater = false;
    const name = field.value.trim();
    if (commit && name && name !== currentName) apply(name);
    else render();
  };
  field.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Enter') finish(true);
    if (event.key === 'Escape') finish(false);
  });
  field.addEventListener('click', (event) => event.stopPropagation());
  field.addEventListener('blur', () => finish(true));
  // El campo va fuera del botón de la fila: dentro, la barra espaciadora activaría el botón.
  const host = label.closest('.row-main');
  host.hidden = true;
  host.before(field);
  field.focus();
  field.select();
}

function moreButton(label, getItems) {
  const more = el('button', 'row-more');
  more.type = 'button';
  more.setAttribute('aria-label', label);
  more.setAttribute('aria-haspopup', 'menu');
  more.append(icon('more', 16));
  more.addEventListener('click', (event) => {
    event.stopPropagation();
    openMenu(more, getItems());
  });
  return more;
}

// En una búsqueda, el trozo del mensaje donde aparece lo buscado.
function snippetOf(chat) {
  if (chat.title.toLowerCase().includes(query)) return null;
  for (const message of chat.messages) {
    const text = (message.content ?? '').replace(/\s+/g, ' ');
    const at = text.toLowerCase().indexOf(query);
    if (at < 0) continue;
    const from = Math.max(0, at - SNIPPET_CHARS);
    const to = Math.min(text.length, at + query.length + SNIPPET_CHARS);
    const line = el('small', 'row-snippet');
    line.append(
      `${from > 0 ? '…' : ''}${text.slice(from, at)}`,
      el('mark', '', text.slice(at, at + query.length)),
      `${text.slice(at + query.length, to)}${to < text.length ? '…' : ''}`,
    );
    return line;
  }
  return null;
}

function chatRow(chat, index) {
  const row = el('div', `row${chat.id === activeId ? ' active' : ''}${runningIds.has(chat.id) ? ' running' : ''}`);
  row.style.setProperty('--d', index);
  const main = el('button', 'row-main');
  main.type = 'button';
  const label = el('span', 'row-name', chat.title);
  const texts = el('span', 'row-texts');
  texts.append(label);
  const snippet = query && snippetOf(chat);
  if (snippet) texts.append(snippet);
  main.append(icon(chat.pinned ? 'pin' : 'chat', 15), texts);
  if (runningIds.has(chat.id)) {
    const dot = el('span', 'row-running');
    dot.title = 'Qlever está respondiendo';
    dot.append(el('span', 'sr-only', 'Qlever está respondiendo'));
    main.append(dot);
  }
  main.addEventListener('click', () => handlers.onOpen(chat.id));

  const { id } = chat;
  const move = (folderId) => change(() => {
    const target = findChat(id);
    if (!target) return;
    target.folderId = folderId;
    const folder = findFolder(folderId);
    if (folder) folder.open = true;
  });
  row.append(main, moreButton(`Opciones de ${chat.title}`, () => [
    {
      label: chat.pinned ? 'Dejar de fijar' : 'Fijar arriba',
      icon: 'pin',
      onClick: () => change(() => { const target = findChat(id); if (target) target.pinned = !target.pinned; }),
    },
    { label: 'Cambiar nombre', icon: 'edit', onClick: () => startRename(label, chat.title, (name) => renameChat(id, name)) },
    ...data.folders.filter((f) => f.id !== chat.folderId).map((f) => ({ label: `Mover a «${f.name}»`, icon: 'folder', onClick: () => move(f.id) })),
    ...(chat.folderId ? [{ label: 'Sacar de la carpeta', icon: 'folderOut', onClick: () => move(null) }] : []),
    ...(data.folders.length === 0 ? [{ label: 'Mover a una carpeta nueva', icon: 'folderPlus', onClick: () => newFolder(id) }] : []),
    { label: 'Exportar', icon: 'download', onClick: () => handlers.onExport(getChat(id)) },
    {
      label: 'Borrar',
      icon: 'trash',
      danger: true,
      confirm: 'Confirmar borrado',
      onClick: () => {
        const wasActive = id === activeId;
        deleteChat(id);
        if (wasActive) handlers.onDeleteActive();
      },
    },
  ]));
  return row;
}

function folderBlock(folder, chats) {
  const block = el('div', `folder${folder.open ? ' open' : ''}`);
  block.dataset.folder = folder.id;
  const row = el('div', 'row folder-row');
  const main = el('button', 'row-main');
  main.type = 'button';
  main.setAttribute('aria-expanded', String(Boolean(folder.open)));
  const chevron = icon('chevron', 14);
  chevron.classList.add('chevron');
  const label = el('span', 'row-name', folder.name);
  main.append(chevron, icon('folder', 15), label, el('span', 'row-count', String(chats.length)));
  const { id } = folder;
  main.addEventListener('click', () => change(() => { const target = findFolder(id); if (target) target.open = !target.open; }));
  row.append(main, moreButton(`Opciones de la carpeta ${folder.name}`, () => [
    { label: 'Cambiar nombre', icon: 'edit', onClick: () => startRename(label, folder.name, (name) => renameFolder(id, name)) },
    {
      label: 'Borrar carpeta',
      icon: 'trash',
      danger: true,
      confirm: chats.length ? 'Confirmar (los chats se conservan)' : 'Confirmar borrado',
      onClick: () => change((d) => {
        for (const chat of d.chats) if (chat.folderId === id) chat.folderId = null;
        d.folders = d.folders.filter((f) => f.id !== id);
      }),
    },
  ]));
  block.append(row);
  if (folder.open) {
    const children = el('div', 'folder-children');
    if (chats.length) children.append(...chats.map(chatRow));
    else children.append(el('p', 'side-empty small', 'Carpeta vacía'));
    block.append(children);
  }
  return block;
}

// Busca en el título y en el texto de los mensajes.
const matches = (chat) => chat.title.toLowerCase().includes(query) || chat.messages.some((m) => (m.content ?? '').toLowerCase().includes(query));

// Los chats sueltos se agrupan por cuándo se usaron por última vez.
function byDate(chats) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  const groups = [
    { title: 'Hoy', from: today.getTime() },
    { title: 'Ayer', from: today.getTime() - day },
    { title: 'Últimos 7 días', from: today.getTime() - 7 * day },
    { title: 'Últimos 30 días', from: today.getTime() - 30 * day },
    { title: 'Anteriores', from: -Infinity },
  ].map((group) => ({ ...group, chats: [] }));
  for (const chat of chats) groups.find((group) => (chat.updatedAt ?? 0) >= group.from).chats.push(chat);
  return groups.filter((group) => group.chats.length);
}

function render() {
  // Mientras se cambia un nombre no se repinta: el campo desaparecería a mitad de escribir.
  if (renaming) {
    renderLater = true;
    return;
  }
  const sorted = [...data.chats].sort((a, b) => b.updatedAt - a.updatedAt);
  if (query) {
    const found = sorted.filter(matches);
    const title = el('h2', 'side-title', found.length === 1 ? '1 resultado' : `${found.length} resultados`);
    nav.replaceChildren(title, ...(found.length ? found.map(chatRow) : [el('p', 'side-empty', 'Ningún chat coincide con la búsqueda.')]));
    return;
  }
  const folderIds = new Set(data.folders.map((f) => f.id));
  const pinned = sorted.filter((c) => c.pinned);
  const rest = sorted.filter((c) => !c.pinned);
  const loose = rest.filter((c) => !folderIds.has(c.folderId));
  const parts = [];
  if (pinned.length) parts.push(el('h2', 'side-title', 'Fijados'), ...pinned.map(chatRow));
  if (data.folders.length) {
    parts.push(el('h2', 'side-title', 'Carpetas'));
    parts.push(...data.folders.map((folder) => folderBlock(folder, rest.filter((c) => c.folderId === folder.id))));
  }
  if (loose.length) {
    for (const group of byDate(loose)) parts.push(el('h2', 'side-title', group.title), ...group.chats.map(chatRow));
  } else {
    parts.push(el('h2', 'side-title', 'Chats'));
    parts.push(el('p', 'side-empty', data.chats.length ? 'Todos tus chats están fijados o en carpetas.' : 'Aún no hay chats. Tus conversaciones aparecerán aquí.'));
  }
  nav.replaceChildren(...parts);
}
