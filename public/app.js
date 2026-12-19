import * as backend from './backend.js';
import { initAccount } from './account.js';
import * as billing from './billing.js';
import { enhance } from './blocks.js';
import * as custom from './custom.js';
import { initExtras } from './extras.js';
import { app, emit } from './hooks.js';
import * as images from './images.js';
import * as library from './library.js';
import './codekit.js';
import './followups.js';
import './smartblocks.js';
import './motion.js';
import * as picker from './picker.js';
import { needsWeb, takeMemory, trimHistory } from './prompts.js';
import { explicitFact, memoryForRequest, remember } from './memory.js';
import { TOOLS, getTool } from './study.js';
import './studyblocks.js';
import { initVoice } from './voice.js';
import './delight.js';
import { $, drawScaled, el, icon, notify, openMenu, store } from './ui.js';

const MAX_ATTACHMENTS = 6;
const MAX_TEXT_CHARS = 200_000;
const MAX_IMAGE_SIDE = 1600;
const THUMB_SIDE = 220;
const FRESH_MS = 450;
const TEXT_FILE = /\.(txt|md|markdown|csv|tsv|json|xml|ya?ml|html?|css|jsx?|tsx?|py|java|c|h|cpp|cs|go|rs|rb|php|sql|sh|log|ini|toml)$/i;

const scroller = $('scroller');
const thread = $('thread');
const welcome = $('welcome');
const form = $('composer');
const input = $('input');
const sendBtn = $('send');
const caption = $('caption');
const tray = $('tray');
const fileInput = $('file');
const toBottom = $('to-bottom');
const dropZone = $('drop');
const incognitoBtn = $('incognito');
const imageBtn = $('image-mode');
const webBtn = $('web-search');
let imageHd = false; // el servidor pinta las imágenes en alta definición
let webAvailable = false; // hay buscador: las preguntas de actualidad buscan solas aunque el globo esté apagado
let webOn = false; // buscar en la web en los próximos mensajes (solo si el servidor tiene el buscador)
const attachBtn = $('attach');
const studyBtn = $('study');
const modes = $('modes');

let chat = { id: null, messages: [] };
let incognito = false;
let imageMode = false;
let studyTool = null; // herramienta de estudio elegida para el próximo mensaje
let tutor = store.get('tutor') === '1';
let pending = [];
// `controller`: la respuesta en curso del chat abierto. `jobs`: todas las respuestas en curso, una por conversación;
// siguen aunque se abra otro chat o uno nuevo, y se guardan al terminar.
let controller = null;
const jobs = new Map(); // conversación → { controller, nodes }
let speakingBtn = null;
let speaker = null;
let ready = false; // hasta saber quién usa Qlever y con qué modelos no se envía nada
let editing = null; // edición en curso: { removed, nodes, draft }
const touch = window.matchMedia('(pointer: coarse)');

/* ---------- Modelo y esfuerzo: se eligen en el panel selector (picker.js) ---------- */

// Los esfuerzos altos gastan más de tus límites por respuesta (según el plan): se avisa bajo el cuadro de texto.
function updateCaption() {
  const { model, effort, cost } = picker.current();
  if (imageMode) caption.textContent = imageHd ? 'Crear imagen · Qlever la pinta en alta definición' : 'Crear imagen · Qlever la dibuja como ilustración';
  else if (model && effort) {
    const spend = cost > 1 ? ` · esfuerzo ×${cost}` : '';
    caption.textContent = `${model.label} · ${model.description} · Esfuerzo ${effort.label.toLowerCase()}${spend}${tutor ? ' · Modo tutor' : ''}`;
  }
}

/* ---------- Scroll ---------- */

function nearBottom() {
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 140;
}

function scrollToBottom(smooth = false) {
  scroller.scrollTo({ top: scroller.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });
}

scroller.addEventListener('scroll', () => { toBottom.hidden = nearBottom(); }, { passive: true });
toBottom.addEventListener('click', () => scrollToBottom(true));

/* ---------- Archivos adjuntos ---------- */

function formatSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function readAttachment(file) {
  if (file.type.startsWith('image/')) {
    const bitmap = await createImageBitmap(file);
    return { kind: 'image', name: file.name, dataUrl: drawScaled(bitmap, MAX_IMAGE_SIDE, 0.86), thumb: drawScaled(bitmap, THUMB_SIDE, 0.7) };
  }
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    return { kind: 'pdf', name: file.name, detail: `PDF · ${formatSize(file.size)}`, ...(await backend.preparePdf(file)) };
  }
  if (file.type.startsWith('text/') || TEXT_FILE.test(file.name)) {
    const text = await file.text();
    if (text.length > MAX_TEXT_CHARS) throw new Error(`«${file.name}» es demasiado largo.`);
    return { kind: 'text', name: file.name, detail: formatSize(file.size), text };
  }
  throw new Error(`«${file.name}» no es compatible. Usa imágenes, PDF o archivos de texto.`);
}

async function addFiles(files) {
  if (imageMode) {
    // En el modo imagen se admite una foto de referencia («conviértela en ilustración»).
    const photo = files.find((file) => file.type.startsWith('image/'));
    if (!photo) {
      notify('En el modo imagen solo puedes añadir una foto de referencia. Sal del modo imagen para adjuntar otros archivos.');
      return;
    }
    if (pending.length) notify('Se usa la última foto como referencia.');
    pending = [];
    files = [photo];
  }
  for (const file of files) {
    if (pending.length >= MAX_ATTACHMENTS) {
      notify(`Puedes adjuntar hasta ${MAX_ATTACHMENTS} archivos por mensaje.`);
      break;
    }
    const slot = { kind: 'loading', name: file.name, detail: 'Leyendo…' };
    pending.push(slot);
    renderTray();
    try {
      const attachment = await readAttachment(file);
      pending = pending.map((item) => (item === slot ? attachment : item));
    } catch (err) {
      pending = pending.filter((item) => item !== slot);
      console.error(err);
      notify(err.message.startsWith('«') ? err.message : `No se pudo leer «${file.name}».`);
    }
    renderTray();
  }
}

function attachmentChip(attachment, onRemove) {
  const preview = attachment.kind === 'image' && (attachment.dataUrl ?? attachment.thumb);
  const chip = el('div', `file-chip ${preview ? 'image' : attachment.kind}`);
  if (preview) {
    const img = el('img');
    img.src = preview;
    img.alt = attachment.name;
    chip.append(img);
  } else {
    const text = el('span', 'file-text');
    text.append(el('span', 'file-name', attachment.name));
    if (attachment.detail) text.append(el('small', '', attachment.detail));
    chip.append(attachment.kind === 'loading' ? el('span', 'spinner') : icon('file'), text);
  }
  if (onRemove) {
    const remove = el('button', 'file-remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Quitar ${attachment.name}`);
    remove.append(icon('close'));
    remove.addEventListener('click', onRemove);
    chip.append(remove);
  }
  return chip;
}

function renderTray() {
  tray.replaceChildren(...pending.map((attachment) => attachmentChip(attachment, () => {
    pending = pending.filter((item) => item !== attachment);
    renderTray();
  })));
  tray.hidden = pending.length === 0;
  updateSendState();
}

attachBtn.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  addFiles([...fileInput.files]);
  fileInput.value = '';
});
input.addEventListener('paste', (event) => {
  if (event.clipboardData.files.length) {
    event.preventDefault();
    addFiles([...event.clipboardData.files]);
  }
});

let dragDepth = 0;
const hasFiles = (event) => event.dataTransfer?.types.includes('Files');
window.addEventListener('dragenter', (event) => {
  if (!hasFiles(event)) return;
  dragDepth++;
  dropZone.hidden = false;
});
window.addEventListener('dragleave', (event) => {
  if (hasFiles(event) && --dragDepth <= 0) {
    dragDepth = 0;
    dropZone.hidden = true;
  }
});
window.addEventListener('dragover', (event) => { if (hasFiles(event)) event.preventDefault(); });
window.addEventListener('drop', (event) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  dragDepth = 0;
  dropZone.hidden = true;
  addFiles([...event.dataTransfer.files]);
});

/* ---------- Mensajes ---------- */

// Cada fotograma se vuelve a pintar todo el Markdown; `births` recuerda cuándo apareció cada bloque para que su entrada animada no se reinicie.
// `message`: el mensaje ya terminado al que pertenece el texto, para los bloques que guardan algo en él.
function renderMarkdown(target, text, births, message) {
  target.innerHTML = backend.toHtml(text);
  for (const table of target.querySelectorAll('table')) {
    const wrap = el('div', 'table-wrap');
    table.replaceWith(wrap);
    wrap.append(table);
  }
  // Sin `births` la respuesta ya está completa: las páginas, tarjetas y tests se montan de verdad.
  enhance(target, !births, { message });
  if (!births) return;
  const now = performance.now();
  [...target.children].forEach((child, i) => {
    births[i] ??= now;
    const age = now - births[i];
    if (age < FRESH_MS) {
      child.classList.add('fresh');
      child.style.animationDelay = `-${age}ms`;
    }
  });
}

function actionButton(iconName, label, onClick) {
  const button = el('button', 'act');
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(icon(iconName));
  button.addEventListener('click', () => onClick(button));
  return button;
}

async function copyText(button, text) {
  let done = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    done = false;
    notify('No se pudo copiar el texto.');
  }
  if (!done) return;
  button.classList.add('done');
  button.querySelector('.ico').replaceWith(icon('check'));
  setTimeout(() => {
    button.classList.remove('done');
    button.querySelector('.ico').replaceWith(icon('copy'));
  }, 1500);
}

function stopSpeaking() {
  const button = speakingBtn;
  speakingBtn = null;
  button?.classList.remove('speaking');
  button?.setAttribute('aria-label', 'Leer en voz alta');
  speaker?.stop();
}

// Lo que se lee en voz alta: el texto que se ve, sin código ni botones; las páginas y actividades se nombran en una frase.
function speakableText(md) {
  const clone = md.cloneNode(true);
  for (const node of clone.querySelectorAll('.html-card')) node.replaceWith(`Página web: ${node.querySelector('.html-title')?.textContent ?? ''}.`);
  for (const node of clone.querySelectorAll('.study')) node.replaceWith('Actividad de estudio.');
  for (const node of clone.querySelectorAll('pre')) node.replaceWith('Bloque de código.');
  for (const node of clone.querySelectorAll('button, .building, [aria-hidden="true"]')) node.remove();
  // innerText solo respeta los saltos de línea de lo que está en la página: se mide fuera de la vista.
  const box = el('div', 'speak-box');
  box.setAttribute('aria-hidden', 'true');
  box.append(clone);
  document.body.append(box);
  const text = box.innerText.replace(/\n{3,}/g, '\n\n').trim();
  box.remove();
  return text;
}

function toggleSpeak(button, md) {
  const wasSpeaking = speakingBtn === button;
  stopSpeaking();
  if (wasSpeaking) return;
  speakingBtn = button;
  button.classList.add('speaking');
  button.setAttribute('aria-label', 'Detener la lectura');
  speaker.speak(speakableText(md), () => { if (speakingBtn === button) stopSpeaking(); });
}

function buildActions(reply, message) {
  const actions = el('div', 'actions');
  const copy = actionButton('copy', 'Copiar', (button) => copyText(button, message.content));
  copy.classList.add('with-label');
  copy.append(el('span', '', 'Copiar'));

  const votes = {
    up: actionButton('like', 'Me gusta', () => setVote('up')),
    down: actionButton('like', 'No me gusta', () => setVote('down')),
  };
  const showVote = () => {
    for (const [value, button] of Object.entries(votes)) button.setAttribute('aria-pressed', String(message.vote === value));
  };
  const setVote = (value) => {
    message.vote = message.vote === value ? undefined : value;
    showVote();
    persist();
  };
  votes.up.classList.add('vote', 'up');
  votes.down.classList.add('vote', 'down');
  showVote();

  if (message.image) {
    actions.append(...images.actions(message), votes.up, votes.down);
  } else {
    actions.append(copy, votes.up, votes.down);
    if (speaker) actions.append(actionButton('speak', 'Leer en voz alta', (button) => toggleSpeak(button, reply.md)));
    const again = actionButton('replay', 'Regenerar la respuesta', () => regenerate(reply, message));
    again.classList.add('regen');
    actions.append(again);
  }
  emit('actions', { actions, reply, message });
  return actions;
}

function hideWelcome(instant = false) {
  if (welcome.hidden || welcome.classList.contains('leaving')) return;
  if (instant) {
    welcome.hidden = true;
    return;
  }
  welcome.classList.add('leaving');
  welcome.addEventListener('animationend', () => {
    welcome.hidden = true;
    welcome.classList.remove('leaving');
  }, { once: true });
  // Sin animaciones (movimiento reducido) no hay animationend.
  if (getComputedStyle(welcome).animationName === 'none') welcome.dispatchEvent(new Event('animationend'));
}

function addUserMessage(message) {
  const { content, attachments = [], study } = message;
  const msg = el('article', 'msg user');
  const stack = el('div', 'stack');
  if (attachments.length) {
    const files = el('div', 'files');
    files.append(...attachments.map((attachment) => attachmentChip(attachment)));
    stack.append(files);
  }
  const tool = getTool(study);
  if (tool) {
    const tag = el('span', 'bubble-tag');
    tag.append(icon(tool.icon, 13), el('span', '', tool.label));
    stack.append(tag);
  }
  if (content) stack.append(el('div', 'bubble', content));
  const edit = el('button', 'msg-edit');
  edit.type = 'button';
  edit.title = 'Editar y volver a enviar';
  edit.append(icon('edit', 13), el('span', '', 'Editar'));
  edit.addEventListener('click', () => editMessage(msg, message));
  stack.append(edit);
  msg.append(stack);
  thread.append(msg);
  emit('user', { msg, message });
}

// Editar un mensaje: vuelve al cuadro de texto y lo que venía después se aparta (no se borra) hasta que se reenvía.
// Escape o «Cancelar» lo dejan todo como estaba.
function editMessage(msg, message) {
  const index = chat.messages.indexOf(message);
  if (controller || editing || index < 0) return;
  stopSpeaking();
  const nodes = [];
  for (let node = msg; node; node = node.nextElementSibling) if (node.classList.contains('msg')) nodes.push(node);
  for (const node of nodes) node.hidden = true;
  const draft = { text: input.value, pending, tool: studyTool, image: imageMode };
  editing = { removed: chat.messages.splice(index), nodes, draft };
  // Las peticiones de imagen se editan en el modo imagen (las antiguas no llevan `kind`, pero su respuesta es una imagen).
  const isImage = message.kind === 'image' || Boolean(editing.removed[1]?.image);
  setImageMode(isImage);
  pending = isImage ? [] : (message.attachments ?? []).filter((a) => a.dataUrl || a.text !== undefined || a.pages);
  renderTray();
  setStudyTool(getTool(message.study) ?? null);
  input.value = message.content;
  resizeInput();
  updateSendState();
  renderModes();
  if (chat.messages.length === 0) showWelcome();
  input.focus();
}

function cancelEdit() {
  if (!editing) return;
  const { removed, nodes, draft } = editing;
  editing = null;
  chat.messages.push(...removed);
  for (const node of nodes) node.hidden = false;
  hideWelcome(true);
  setImageMode(draft.image);
  pending = draft.pending;
  renderTray();
  setStudyTool(draft.tool);
  input.value = draft.text;
  resizeInput();
  updateSendState();
  renderModes();
}

// Al reenviar, lo apartado se descarta de verdad.
function commitEdit() {
  if (!editing) return;
  for (const node of editing.nodes) node.remove();
  editing = null;
  renderModes();
}

// Regenerar: la respuesta anterior se aparta y solo se descarta cuando llega la nueva; si falla, vuelve.
function regenerate(reply, message) {
  if (!ready || controller || editing || chat.messages.at(-1) !== message) return;
  stopSpeaking();
  chat.messages.pop();
  reply.msg.hidden = true;
  respond({ message, node: reply.msg });
}

// Botones bajo una respuesta que no llegó («Ver planes», «Reintentar»…).
function replyButtons(reply) {
  let row = reply.content.querySelector(':scope > .reply-btns');
  if (!row) {
    row = el('div', 'reply-btns');
    reply.content.append(row);
  }
  return row;
}

// «Reintentar» vuelve a pedir la respuesta a la misma pregunta (con el modelo y el esfuerzo elegidos ahora).
function addRetry(reply, again) {
  const asked = chat.messages.at(-1);
  const button = el('button', 'retry-btn');
  button.type = 'button';
  button.append(icon('retry', 15), el('span', '', 'Reintentar'));
  button.addEventListener('click', () => {
    if (!ready || controller || editing || chat.messages.at(-1) !== asked) return;
    reply.msg.remove();
    again();
  });
  replyButtons(reply).append(button);
}

// Al enviar algo nuevo, los «Reintentar» de antes ya no tienen sentido.
function clearRetries() {
  for (const node of thread.querySelectorAll('.msg.missing')) node.remove();
  for (const node of thread.querySelectorAll('.retry-btn')) node.remove();
}

function addAssistantMessage(tag, statusText = 'Pensando…') {
  const msg = el('article', 'msg assistant pending thinking');
  const orb = el('span', 'orb orb-xs');
  orb.setAttribute('aria-hidden', 'true');
  const content = el('div', 'content');
  const status = el('div', 'status');
  const statusLabel = el('span', '', statusText);
  status.append(statusLabel);
  const md = el('div', 'md');
  content.append(el('div', 'meta', tag), status, md);
  msg.append(orb, content);
  thread.append(msg);
  // `status`: el texto que se ve mientras Qlever piensa («Pensando…», «Dibujando…»).
  return { msg, content, md, status: statusLabel };
}

// `fresh`: la respuesta acaba de llegar (no viene de un chat reabierto).
function finishReply(reply, message, fresh = false) {
  reply.msg.classList.remove('pending', 'thinking');
  for (const pre of reply.md.querySelectorAll('pre')) {
    const copy = el('button', 'copy-btn', 'Copiar');
    copy.type = 'button';
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(pre.querySelector('code').textContent);
        copy.textContent = 'Copiado';
      } catch {
        copy.textContent = 'No se pudo copiar';
      }
      setTimeout(() => { copy.textContent = 'Copiar'; }, 1500);
    });
    pre.append(copy);
  }
  if (message.meta?.cut) reply.content.append(el('p', 'reply-note', 'Esta respuesta se cortó antes de terminar. Puedes regenerarla.'));
  reply.content.append(buildActions(reply, message));
  emit('reply', { reply, message, fresh });
}

function setBusy(busy) {
  document.body.classList.toggle('busy', busy);
  sendBtn.classList.toggle('busy', busy);
  sendBtn.setAttribute('aria-label', busy ? 'Detener' : 'Enviar');
  updateSendState();
}

function updateSendState() {
  const reading = pending.some((item) => item.kind === 'loading');
  // En el modo imagen hace falta una descripción; en el chat basta con un archivo.
  const empty = input.value.trim() === '' && (imageMode || pending.length === 0);
  sendBtn.disabled = !controller && (!ready || reading || empty);
}

function resizeInput() {
  input.style.height = 'auto';
  input.style.height = `${input.scrollHeight}px`;
}

/* ---------- Historial ---------- */

function persist() {
  if (incognito) return;
  // Durante una edición lo apartado sigue guardado: si se cancela o se cierra Qlever, no se pierde nada.
  const messages = editing ? [...chat.messages, ...editing.removed] : chat.messages;
  if (messages.length) chat.id = library.saveChat({ id: chat.id, messages });
  else if (chat.id) {
    library.deleteChat(chat.id);
    chat.id = null;
  }
}

// Los archivos de chats reabiertos ya no tienen contenido: se le recuerda al modelo solo su nombre.
function toWire(messages) {
  const wire = messages.map(({ role, content, attachments = [], imagePrompt, study }, i) => {
    if (imagePrompt) return { role, content: `[Creaste una imagen a partir de esta descripción: «${imagePrompt}»]` };
    const live = attachments.filter((a) => a.dataUrl || a.text !== undefined || a.pages);
    const gone = attachments.filter((a) => !live.includes(a));
    let text = gone.reduce((all, a) => `${all}\n\n[Archivo adjuntado antes y ya no disponible: ${a.name}]`, content);
    // El encargo de la herramienta de estudio solo acompaña al mensaje que se está enviando ahora.
    const tool = i === messages.length - 1 ? getTool(study) : null;
    if (tool) text = tool.wire(text, billing.currentPlan().studyItems);
    return { role, content: text, ...(live.length && { attachments: live.map(({ thumb, detail, ...rest }) => rest) }) };
  }).reduce((all, message) => {
    // Dos mensajes seguidos del mismo lado (una pregunta que se quedó sin respuesta y la siguiente) van como uno.
    const prev = all.at(-1);
    if (prev?.role !== message.role) return [...all, message];
    const attachments = [...(prev.attachments ?? []), ...(message.attachments ?? [])];
    all[all.length - 1] = { role: message.role, content: [prev.content, message.content].filter(Boolean).join('\n\n'), ...(attachments.length && { attachments }) };
    return all;
  }, []);
  // En conversaciones muy largas solo van los mensajes más recientes que caben, con un aviso para la IA.
  const { messages: recent, dropped } = trimHistory(wire);
  if (dropped) recent[0] = { ...recent[0], content: `[Nota: la conversación es larga y no ves sus ${dropped} primeros mensajes. Si te falta algo de entonces, pídelo.]\n\n${recent[0].content}` };
  return recent;
}

// `fading`: los mensajes se van con una animación corta. Solo se quitan esos nodos: si en ese margen la persona ya
// ha enviado algo nuevo, no se pierde.
function clearThread(fading = false) {
  parkRunning();
  stopSpeaking();
  editing = null; // lo apartado en una edición sigue guardado en el historial
  renderModes();
  const old = [...thread.querySelectorAll('.msg')];
  if (fading) {
    for (const msg of old) msg.classList.add('leaving');
    setTimeout(() => old.forEach((msg) => msg.remove()), 220);
  } else old.forEach((msg) => msg.remove());
  toBottom.hidden = true;
}

function showWelcome() {
  welcome.classList.remove('leaving');
  welcome.hidden = false;
}

// Al salir de un chat que está respondiendo, la respuesta sigue en segundo plano: sus mensajes se apartan (con su
// texto, que se sigue pintando) y vuelven si se reabre antes de que termine. En incógnito no hay dónde guardarla:
// se detiene.
function parkRunning() {
  const job = jobs.get(chat);
  if (!job || job.nodes) return;
  if (incognito) {
    job.controller.abort();
    return;
  }
  job.nodes = [...thread.querySelectorAll('.msg')].filter((node) => !node.classList.contains('leaving'));
  for (const node of job.nodes) node.remove();
  controller = null;
  setBusy(false);
}

function syncRunning() {
  library.setRunning([...jobs.keys()].map((target) => target.id).filter(Boolean));
}

// Empieza una respuesta (o un dibujo) en `target`.
function startJob(target) {
  const job = { controller: new AbortController(), nodes: null };
  jobs.set(target, job);
  controller = job.controller;
  setBusy(true);
  syncRunning();
  return job.controller.signal;
}

// Termina la respuesta de `target`. Si se terminó con el chat cerrado, se avisa.
function endJob(target, signal, { done = false } = {}) {
  if (jobs.get(target)?.controller.signal === signal) jobs.delete(target);
  syncRunning();
  if (chat !== target && done && !incognito) {
    const title = library.getChat(target.id)?.title;
    notify(title ? `Qlever ha terminado de responder en «${title}».` : 'Qlever ha terminado de responder.');
  }
  release(signal);
}

function newChat() {
  parkRunning(); // antes de soltar el chat abierto: si estaba respondiendo, sigue en segundo plano
  const old = thread.querySelectorAll('.msg').length;
  chat = { id: null, messages: [] };
  library.setActive(null);
  clearThread(old > 0);
  showWelcome();
  emit('chat', { chat });
  focusInput();
}

function openChat(id) {
  if (id === chat.id && chat.messages.length) return closeSidebarOnPhone();
  // Un chat que sigue respondiendo en segundo plano vuelve tal cual, con la respuesta escribiéndose.
  const running = [...jobs.entries()].find(([target]) => target.id === id);
  if (running) {
    const [target, job] = running;
    parkRunning();
    if (incognito) setIncognito(false);
    clearThread();
    chat = target;
    library.setActive(id);
    hideWelcome(true);
    thread.append(...(job.nodes ?? []));
    job.nodes = null;
    controller = job.controller;
    setBusy(true);
    scrollToBottom();
    closeSidebarOnPhone();
    emit('chat', { chat });
    return;
  }
  const saved = library.getChat(id);
  if (!saved) return;
  parkRunning();
  if (incognito) setIncognito(false);
  clearThread();
  chat = { id: saved.id, messages: saved.messages };
  library.setActive(id);
  hideWelcome(true);
  for (const message of chat.messages) {
    if (message.role === 'user') {
      addUserMessage(message);
    } else {
      const reply = addAssistantMessage(message.tag ?? 'Qlever');
      if (message.image) images.show(reply.md, message);
      else renderMarkdown(reply.md, message.content, null, message);
      finishReply(reply, message);
    }
  }
  // Una pregunta que se quedó sin respuesta (falló o se detuvo) se puede reintentar.
  const last = chat.messages.at(-1);
  if (last?.role === 'user') {
    const reply = addAssistantMessage('Qlever', '');
    reply.msg.classList.remove('pending', 'thinking');
    reply.msg.classList.add('missing');
    reply.md.textContent = 'Esta pregunta se quedó sin respuesta.';
    addRetry(reply, last.kind === 'image' ? () => drawImage(last, last.imageOptions ?? {}) : () => respond());
  }
  scrollToBottom();
  closeSidebarOnPhone();
  emit('chat', { chat });
}

/* ---------- Envío ---------- */

function send(text, attachments = [], tool = null) {
  hideWelcome();
  commitEdit();
  clearRetries();
  form.classList.remove('sent');
  void form.offsetWidth;
  form.classList.add('sent');
  const message = { role: 'user', content: text, ...(attachments.length && { attachments }), ...(tool && { study: tool.id }) };
  addUserMessage(message);
  chat.messages.push(message);
  persist();
  return respond();
}

// Pasos del esfuerzo Ultra, para contar qué está haciendo mientras no hay texto que enseñar.
const STAGES = { search: 'Buscando en la web…', draft: 'Paso 1 de 2 · Preparando la respuesta…', review: 'Paso 2 de 2 · Revisando y mejorando…' };

// Pide a Qlever la respuesta al último mensaje de la conversación (al enviar, al reintentar y al regenerar).
// `previous`: al regenerar, la respuesta anterior ({ message, node }), que vuelve si la nueva no llega.
async function respond(previous = null) {
  const { model, effort, cost } = picker.current();
  const target = chat;
  const signal = startJob(target);
  const tag = `${model.label} · ${effort.label}${tutor ? ' · Tutor' : ''}`;
  const reply = addAssistantMessage(tag);
  scrollToBottom();
  const started = performance.now();

  let answer = '';
  let raw = ''; // el texto tal cual llega (con las marcas de memoria, que no se enseñan)
  let failure = null;
  let frame = 0;
  const births = [];
  const paint = () => {
    frame = 0;
    const open = chat === target; // en segundo plano se sigue pintando, pero sin mover la vista del chat abierto
    const stick = open && nearBottom();
    renderMarkdown(reply.md, answer, births);
    if (stick) scrollToBottom();
  };

  // Las preguntas de actualidad («¿quién ganó…?», «precio de…») buscan solas en la web si hay buscador.
  const asked = [...target.messages].reverse().find((m) => m.role === 'user');
  const autoWeb = !webOn && webAvailable && !studyTool && !tutor && !asked?.attachments?.length && needsWeb(asked?.content);
  const web = webOn ? true : autoWeb ? 'auto' : false;
  if (web) {
    reply.status.textContent = STAGES.search;
    reply.msg.dataset.stage = 'search';
  }
  try {
    await backend.streamChat({
      model: model.id,
      effort: effort.id,
      messages: toWire(target.messages),
      instructions: custom.getInstructions(),
      mode: tutor ? 'tutor' : undefined,
      web,
      memory: memoryForRequest(),
      signal,
      onText: (value) => {
        raw = value;
        answer = takeMemory(value).text;
        if (reply.msg.dataset.stage === 'search') delete reply.msg.dataset.stage;
        reply.msg.classList.remove('thinking');
        frame ||= requestAnimationFrame(paint);
      },
      onStage: ({ stage, chars }) => {
        const detail = stage === 'draft' && chars ? ` ${chars.toLocaleString('es-ES')} caracteres` : '';
        reply.status.textContent = `${STAGES[stage] ?? 'Pensando…'}${detail}`;
        reply.msg.dataset.stage = stage;
      },
    });
    if (!answer) throw new Error('Qlever no devolvió ninguna respuesta. Inténtalo de nuevo.');
  } catch (err) {
    if (err.name === 'AbortError') reply.msg.classList.add('stopped');
    else failure = err;
  } finally {
    cancelAnimationFrame(frame);
    delete reply.msg.dataset.stage;
    const stillOpen = chat === target;
    if (answer) {
      // Lo que llegó se conserva aunque se detenga o se corte a mitad.
      const stick = nearBottom();
      // `meta`: datos de la respuesta que se guardan con ella (lo que tardó, los mensajes que gastó, si se cortó).
      const message = { role: 'assistant', content: answer, tag, meta: { ms: Math.round(performance.now() - started), cost, ...(failure && { cut: true }), ...(autoWeb && { autoWeb: true }) } };
      // Lo que la IA pidió recordar (o la persona con «recuerda que…») se guarda y se enseña bajo la respuesta.
      if (!failure && !incognito) {
        const facts = takeMemory(raw).facts;
        const asks = explicitFact(asked?.content);
        const saved = remember(facts.length ? facts : asks ? [asks] : []);
        if (saved.length) message.memorySaved = saved.map(({ id, text }) => ({ id, text }));
      }
      target.messages.push(message);
      previous?.node.remove();
      if (stillOpen) {
        renderMarkdown(reply.md, answer, null, message);
        finishReply(reply, message, true);
        if (stick) scrollToBottom();
      }
    } else {
      reply.msg.classList.remove('pending', 'thinking');
      if (previous) {
        // La nueva no llegó: vuelve la de antes.
        target.messages.push(previous.message);
        previous.node.hidden = false;
      }
      if (stillOpen) {
        // La pregunta se queda en la conversación (se puede editar o reintentar).
        if (failure) showError(reply, failure, previous ? null : () => respond());
        else if (previous) reply.msg.remove();
        else addRetry(reply, () => respond());
      }
    }
    if (stillOpen) persist();
    else if (!incognito) library.updateChat(target);
    endJob(target, signal, { done: Boolean(answer) });
  }
}

// Devuelve el foco al cuadro de mensaje, salvo que se esté escribiendo en otro sitio (una ventana, el buscador, un
// nombre…) o en una pantalla táctil, donde abriría el teclado encima de la respuesta.
function focusInput() {
  if (touch.matches) return;
  const active = document.activeElement;
  const elsewhere = active && active !== document.body && active !== input
    && (active.matches('input, textarea, select, [contenteditable="true"]') || active.closest('.modal, .menu, [role="dialog"]'));
  if (!elsewhere) input.focus({ preventScroll: true });
}

function release(signal) {
  billing.refresh();
  if (controller?.signal !== signal) return;
  controller = null;
  setBusy(false);
  focusInput();
}

// `again`: cómo volver a intentarlo (sin él, no se ofrece «Reintentar»).
function showError(reply, err, again = null) {
  reply.msg.classList.add('error');
  reply.md.textContent = err.message || 'No se pudo conectar con Qlever.';
  if (err.code === 'limit') {
    const upgrade = el('button', 'upgrade-btn', 'Ver planes');
    upgrade.type = 'button';
    upgrade.addEventListener('click', billing.openPlans);
    replyButtons(reply).append(upgrade);
  }
  // Con el límite agotado también tiene sentido: se puede cambiar de modelo o de esfuerzo y volver a probar.
  if (again) addRetry(reply, again);
}

/* ---------- Crear imágenes (el dibujo en sí está en images.js) ---------- */

// Archivos que no son fotos, apartados mientras se está en el modo imagen: vuelven al salir.
let parkedFiles = [];

function setImageMode(value) {
  if (value === imageMode) return;
  imageMode = value;
  imageBtn.setAttribute('aria-pressed', String(value));
  imageBtn.title = value ? 'Volver al chat normal' : 'Crear una imagen';
  form.classList.toggle('image-mode', value);
  attachBtn.title = value ? 'Añadir una foto de referencia' : 'Adjuntar archivos';
  attachBtn.setAttribute('aria-label', attachBtn.title);
  if (value) {
    // Nada se pierde: la primera foto se usa como referencia y el resto se guarda para cuando se vuelva al chat.
    const photo = pending.find((item) => item.kind === 'image');
    parkedFiles = pending.filter((item) => item !== photo && item.kind !== 'loading');
    pending = photo ? [photo] : [];
    if (photo) notify('Tu foto se usará como referencia para la imagen.');
    else if (parkedFiles.length) notify('Tus archivos se guardan aquí: vuelven al salir del modo imagen.');
    renderTray();
    studyTool = null;
    renderModes();
  } else if (parkedFiles.length) {
    pending = [...pending, ...parkedFiles].slice(0, MAX_ATTACHMENTS);
    parkedFiles = [];
    renderTray();
  }
  input.placeholder = value ? 'Describe la imagen que quieres crear…' : PLACEHOLDERS[placeholderIndex];
  updateCaption();
  emit('imagemode', { on: value });
  input.focus();
}

imageBtn.addEventListener('click', () => setImageMode(!imageMode));

// Buscar en la web: solo aparece si el servidor tiene Tavily configurado. Cuando está activo, cada mensaje busca antes de responder.
function setupWebSearch(available) {
  webAvailable = available;
  webBtn.hidden = !available;
  webBtn.addEventListener('click', () => {
    webOn = !webOn;
    webBtn.setAttribute('aria-pressed', String(webOn));
    notify(webOn ? 'Buscaré en la web antes de responder.' : 'Ya no busco en la web.');
  });
}

// `options`: lo que el estudio de imágenes quiera pasar a images.create (estilo, formato…). Se guardan en la petición.
// `reference`: foto adjunta que la imagen debe tomar como modelo (se ve en la petición y viaja aparte de las opciones).
function sendImage(prompt, options = {}, reference = null) {
  hideWelcome();
  commitEdit();
  clearRetries();
  const asked = {
    role: 'user', content: prompt, kind: 'image',
    ...(options && Object.keys(options).length && { imageOptions: options }),
    ...(reference && { attachments: [reference] }),
  };
  addUserMessage(asked);
  chat.messages.push(asked);
  persist();
  return drawImage(asked, reference ? { ...options, reference } : options);
}

// Dibuja la imagen que pide `asked` (al crearla y al reintentar).
async function drawImage(asked, options = {}) {
  const target = chat;
  const signal = startJob(target);
  const tag = 'Qlever · Imagen';
  const reply = addAssistantMessage(tag, 'Dibujando…');
  scrollToBottom();

  let message = null;
  let failure = null;
  try {
    // `onStatus`: images.js puede ir contando qué hace («Imaginando la escena…») mientras no hay imagen que enseñar.
    const onStatus = (text) => { reply.status.textContent = text; };
    message = { role: 'assistant', content: '', tag, ...(await images.create({ prompt: asked.content, signal, options, onStatus })) };
  } catch (err) {
    if (err.name === 'AbortError') reply.msg.classList.add('stopped');
    else failure = err;
  }
  const stillOpen = chat === target;
  if (message) {
    target.messages.push(message);
    if (stillOpen) {
      images.show(reply.md, message);
      finishReply(reply, message, true);
      scrollToBottom(true);
    }
  } else if (stillOpen) {
    reply.msg.classList.remove('pending', 'thinking');
    const again = () => drawImage(asked, options);
    if (failure) showError(reply, failure, again);
    else addRetry(reply, again);
  }
  if (stillOpen) persist();
  else if (!incognito) library.updateChat(target);
  endJob(target, signal, { done: Boolean(message) });
}

function submit() {
  if (!ready || controller) return;
  const text = input.value.trim();
  if (pending.some((item) => item.kind === 'loading')) return;
  if (imageMode) {
    if (!text) return;
    const reference = pending.find((item) => item.kind === 'image');
    pending = [];
    renderTray();
    input.value = '';
    resizeInput();
    return sendImage(text, images.options(), reference);
  }
  if (!text && pending.length === 0) return;
  const attachments = pending;
  const tool = studyTool;
  pending = [];
  renderTray();
  input.value = '';
  resizeInput();
  if (tool) setStudyTool(null);
  send(text, attachments, tool);
}

/* ---------- Estudiar: modo tutor y herramientas ---------- */

function modePill(label, iconName, onRemove, removeLabel = `Quitar: ${label}`) {
  const pill = el('span', 'mode-pill');
  const remove = el('button', 'mode-remove');
  remove.type = 'button';
  remove.setAttribute('aria-label', removeLabel);
  remove.append(icon('close', 12));
  remove.addEventListener('click', onRemove);
  pill.append(icon(iconName, 14), el('span', '', label), remove);
  return pill;
}

function renderModes() {
  const pills = [];
  if (editing) pills.push(modePill('Editando tu mensaje', 'edit', cancelEdit, 'Cancelar la edición'));
  if (tutor) pills.push(modePill('Modo tutor', 'cap', () => setTutor(false)));
  if (studyTool) pills.push(modePill(studyTool.label, studyTool.icon, () => setStudyTool(null)));
  modes.replaceChildren(...pills);
  modes.hidden = pills.length === 0;
  studyBtn.setAttribute('aria-pressed', String(Boolean(tutor || studyTool)));
}

function setTutor(value) {
  tutor = value;
  store.set('tutor', value ? '1' : '0');
  renderModes();
  updateCaption();
  if (value) notify('Modo tutor activado: Qlever te guía con preguntas y pistas en vez de darte la respuesta hecha.');
}

function setStudyTool(tool) {
  if (tool && imageMode) setImageMode(false);
  studyTool = tool;
  renderModes();
  input.placeholder = tool ? tool.placeholder : PLACEHOLDERS[placeholderIndex];
  input.focus();
}

studyBtn.addEventListener('click', () => {
  const items = [
    { label: tutor ? 'Desactivar el modo tutor' : 'Modo tutor: te guío paso a paso', icon: 'cap', onClick: () => setTutor(!tutor) },
    ...TOOLS.map((tool) => ({ label: tool.label, icon: tool.icon, onClick: () => setStudyTool(tool) })),
  ];
  // Los módulos pueden añadir entradas al menú (por ejemplo, el centro de estudio).
  emit('studymenu', { items });
  openMenu(studyBtn, items);
});

/* ---------- Exportar un chat ---------- */

async function exportChat(saved) {
  const lines = [`# ${saved.title}`, ''];
  for (const message of saved.messages) {
    const files = (message.attachments ?? []).map((a) => `[Archivo: ${a.name}]`).join(' ');
    const body = message.imagePrompt ? `[Imagen creada: ${message.imagePrompt}]` : message.content;
    lines.push(`## ${message.role === 'user' ? 'Tú' : message.tag ?? 'Qlever'}`, '', ...(files ? [files, ''] : []), body, '');
  }
  const slug = saved.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  try {
    await backend.saveFile(new Blob([lines.join('\n')], { type: 'text/markdown' }), `qlever-${slug || 'chat'}.md`);
  } catch (err) {
    if (err?.code !== 'declined') notify('No se pudo exportar el chat.');
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (controller) controller.abort();
  else submit();
});

input.addEventListener('input', () => {
  resizeInput();
  updateSendState();
});

input.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && editing) {
    event.preventDefault();
    cancelEdit();
  }
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    submit();
  }
});

for (const chip of document.querySelectorAll('.chip')) {
  chip.addEventListener('click', () => {
    if (imageMode) setImageMode(false);
    if (chip.dataset.action === 'attach') fileInput.click();
    else if (ready && !controller) send(chip.dataset.prompt);
  });
  chip.addEventListener('pointermove', (event) => {
    const rect = chip.getBoundingClientRect();
    chip.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    chip.style.setProperty('--my', `${event.clientY - rect.top}px`);
  });
}

$('new-chat').addEventListener('click', newChat);
$('side-new').addEventListener('click', () => {
  newChat();
  closeSidebarOnPhone();
});

/* ---------- Modo incógnito ---------- */

function setIncognito(value) {
  incognito = value;
  document.body.classList.toggle('incognito', value);
  incognitoBtn.setAttribute('aria-pressed', String(value));
  incognitoBtn.title = value ? 'Salir del modo incógnito' : 'Modo incógnito';
  $('incognito-banner').hidden = !value;
}

incognitoBtn.addEventListener('click', () => {
  parkRunning(); // antes de cambiar: lo que responde en incógnito se detiene; lo normal sigue en segundo plano
  setIncognito(!incognito);
  newChat();
});

/* ---------- Panel lateral ---------- */

const phone = window.matchMedia('(max-width: 860px)');

function setSidebar(open) {
  document.body.classList.toggle('side-open', open);
  $('side-toggle').setAttribute('aria-expanded', String(open));
  if (!phone.matches) store.set('sidebar', open ? 'open' : 'closed');
}

function closeSidebarOnPhone() {
  if (phone.matches) setSidebar(false);
}

$('side-toggle').addEventListener('click', () => setSidebar(!document.body.classList.contains('side-open')));
$('side-backdrop').addEventListener('click', () => setSidebar(false));

/* ---------- El orbe sigue al puntero ---------- */

const heroOrb = $('hero-orb');
window.addEventListener('pointermove', (event) => {
  if (welcome.hidden) return;
  const rect = heroOrb.getBoundingClientRect();
  const dx = (event.clientX - (rect.left + rect.width / 2)) / window.innerWidth;
  const dy = (event.clientY - (rect.top + rect.height / 2)) / window.innerHeight;
  heroOrb.style.setProperty('--px', `${Math.max(-1, Math.min(1, dx * 2))}`);
  heroOrb.style.setProperty('--py', `${Math.max(-1, Math.min(1, dy * 2))}`);
}, { passive: true });

/* ---------- Saludo y sugerencias del cuadro de texto ---------- */

function greet(user) {
  const hour = new Date().getHours();
  const base = hour >= 6 && hour < 13 ? 'Buenos días' : hour >= 13 && hour < 21 ? 'Buenas tardes' : 'Buenas noches';
  const firstName = user?.name.trim().split(/\s+/)[0];
  $('greeting').textContent = firstName ? `${base}, ${firstName}.` : `${base}.`;
}

const PLACEHOLDERS = ['Pregúntale a Qlever…', 'Resume este PDF…', 'Explícame esta imagen…', 'Ayúdame a escribir un correo…', 'Corrige este código…'];
let placeholderIndex = 0;
setInterval(() => {
  if (input.value || document.hidden || imageMode || studyTool) return;
  input.classList.add('ph-out');
  setTimeout(() => {
    input.classList.remove('ph-out');
    // Si entretanto se eligió el modo imagen o una herramienta, su texto de ayuda manda.
    if (imageMode || studyTool) return;
    placeholderIndex = (placeholderIndex + 1) % PLACEHOLDERS.length;
    input.placeholder = PLACEHOLDERS[placeholderIndex];
  }, 350);
}, 4000);

// Lo que el chat ofrece a los módulos de funciones (ver hooks.js).
Object.assign(app, {
  send(text, { attachments = [], tool = null } = {}) {
    if (!ready || controller) return false;
    if (imageMode) setImageMode(false);
    send(text, attachments, tool);
    return true;
  },
  sendImage(prompt, options) {
    if (!ready || controller || !prompt?.trim()) return false;
    sendImage(prompt, options);
    return true;
  },
  fill(text) {
    input.value = text;
    resizeInput();
    updateSendState();
    input.focus();
  },
  busy: () => Boolean(controller),
  chat: () => chat,
  openChat: (id) => openChat(id),
  persist,
  setStudyTool: (id) => setStudyTool(getTool(id) ?? null),
  setImageMode,
});

// La configuración (modelos y esfuerzos) es imprescindible: si no llega, se reintenta con calma.
async function loadConfig() {
  for (let attempt = 0; ; attempt++) {
    try {
      return await backend.loadConfig();
    } catch {
      if (attempt === 1) notify('No se pudo conectar con Qlever. Seguimos intentándolo…');
      await new Promise((resolve) => setTimeout(resolve, Math.min(10_000, 800 * 2 ** attempt)));
    }
  }
}

function onAccount(user) {
  greet(user);
  library.setUser(user?.id);
  emit('account', { user });
  newChat();
  billing.refresh();
}

async function init() {
  greet(null);
  setSidebar(!phone.matches && store.get('sidebar') !== 'closed');
  renderModes();
  updateSendState();
  backend.getSpeaker().then((value) => { speaker = value; });
  billing.initBilling(() => {
    picker.applyPlan(true);
    emit('plan', { plan: billing.currentPlan() });
  });
  custom.initCustom();
  images.initImages();
  initExtras();
  initVoice();
  // Primero se sabe quién usa Qlever (para no enseñar ni guardar nada en el historial de otra cuenta) y qué modelos hay.
  const [user, config] = await Promise.all([
    initAccount(onAccount, [
      { label: 'Tu plan y tu uso', icon: 'gauge', onClick: billing.openUsage },
      { label: 'Personalizar Qlever', icon: 'sliders', onClick: custom.openCustom },
    ]),
    loadConfig(),
  ]);
  library.setUser(user?.id);
  library.initLibrary({ onOpen: openChat, onDeleteActive: newChat, onExport: exportChat });
  greet(user);
  emit('account', { user });
  billing.refresh();
  picker.initPicker(config, updateCaption);
  setupWebSearch(Boolean(config?.search));
  imageHd = Boolean(config?.imageHd);
  updateCaption();
  ready = true;
  updateSendState();
}

init();
