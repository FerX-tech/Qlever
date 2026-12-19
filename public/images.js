// Crear imágenes: Qlever las dibuja como SVG con la dirección de arte de imageprompt.js. Aquí se limpian, se ajustan al
// formato elegido, se enseñan (nítidas a cualquier tamaño), se descargan y se editan. El estudio (estilo, formato…) está en
// imagestudio.js, el visor en imageviewer.js y la galería en gallery.js.
import * as backend from './backend.js';
import * as billing from './billing.js';
import { addToGallery, galleryOwner, initGallery } from './gallery.js';
import { app, on } from './hooks.js';
import { FORMATS, firstPlanWithImage, getFormat, getStyle } from './imageprompt.js';
import { loadImage, lockedFeature, openDownloads, optionsLabel, sizeOf, svgUrl } from './imagekit.js';
import * as studio from './imagestudio.js';
import { openViewer } from './imageviewer.js';
import { getHd, putHd } from './imagestore.js';
import { drawScaled, el, icon, notify, openMenu, uid } from './ui.js';

const FAILED = 'Qlever no consiguió dibujar la imagen. Inténtalo con otra descripción.';
const BUSY = 'Espera a que Qlever termine lo que está haciendo.';
// Lo que se guarda en el historial: el SVG (si no es enorme) y una miniatura pequeña para los chats y versiones antiguas.
const MAX_SAVED_SVG = 90_000;
const THUMB_SIDE = 360;
const OLD_THUMB_SIDE = 512;
// Las escenas detalladas pueden tardar más de un minuto: se sigue contando qué pasa para que no parezca parado.
const LONG = [[35000, 'Casi está: añadiendo luz y sombras…'], [70000, 'Las escenas con mucho detalle tardan un poco más…']];
const STAGES = {
  create: [[0, 'Imaginando la escena…'], [2600, 'Dibujando…'], [8000, 'Dando color…'], [16000, 'Puliendo los detalles…']],
  variation: [[0, 'Buscando otra composición…'], [2600, 'Dibujando…'], [8000, 'Dando color…'], [16000, 'Puliendo los detalles…']],
  edit: [[0, 'Leyendo tu cambio…'], [2200, 'Redibujando…'], [9000, 'Ajustando los detalles…']],
  animate: [[0, 'Preparando el movimiento…'], [2600, 'Animando…'], [9000, 'Ajustando el ritmo…']],
};
const KIND_TAG = { variation: 'Variación', edit: 'Edición', animate: 'Animación' };

// Etiqueta discreta para la petición del chat («Acuarela · 16:9»): se apunta aquí justo antes de pedir la imagen y se
// pega al mensaje de la persona en cuanto se pinta (evento 'user').
let nextTag = null;

const plan = () => billing.currentPlan();
const metaOf = (message) => message.imageMeta ?? {};
const itemOf = (message) => ({ prompt: message.imagePrompt ?? '', svg: message.svg, src: message.imageFull ?? message.image, meta: metaOf(message) });

/* ---------- Opciones y creación ---------- */

// Opciones elegidas en el estudio para la próxima imagen. El chat se las pasa a create().
export function options() {
  const chosen = studio.current();
  nextTag = optionsLabel(chosen);
  return chosen;
}

// El SVG limpio se ajusta al formato: viewBox propio y medidas del formato (si el dibujo no encaja, se recorta centrado).
function fitToFormat(svgText, format) {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.nodeName !== 'svg' || doc.querySelector('parsererror')) throw Object.assign(new Error(FAILED), { code: 'broken' });
  if (!/^\s*[-\d.]+[\s,]+[-\d.]+[\s,]+[\d.]+[\s,]+[\d.]+\s*$/.test(svg.getAttribute('viewBox') ?? '')) {
    svg.setAttribute('viewBox', `0 0 ${parseFloat(svg.getAttribute('width')) || format.w} ${parseFloat(svg.getAttribute('height')) || format.h}`);
  }
  svg.setAttribute('width', format.w);
  svg.setAttribute('height', format.h);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const text = (selector) => svg.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim().slice(0, 240) ?? '';
  return { svg: new XMLSerializer().serializeToString(svg), title: text('title').slice(0, 80), scene: text('desc') };
}

// Mientras dibuja: un lienzo con la proporción elegida que «respira» dentro de la respuesta pendiente.
function showForming(format) {
  const md = [...document.querySelectorAll('#thread .msg.assistant.pending .md')].at(-1);
  if (!md) return null;
  const box = el('div', 'gi-forming');
  box.style.setProperty('--ratio', `${format.w} / ${format.h}`);
  box.style.setProperty('--width', format.w >= format.h ? '520px' : `${Math.round(440 * (format.w / format.h))}px`);
  box.setAttribute('aria-hidden', 'true');
  box.append(el('span', 'blob a'), el('span', 'blob b'), el('span', 'blob c'));
  md.replaceChildren(box);
  return box;
}

function runStages(mode, onStatus) {
  const timers = [...(STAGES[mode] ?? STAGES.create), ...LONG].map(([at, text]) => setTimeout(() => onStatus(text), at));
  return () => timers.forEach(clearTimeout);
}

// Una imagen pintada (alta definición) se recorta al formato pedido; si llegó con otra proporción muy distinta, al
// formato más parecido, para no perder media imagen. Devuelve el lienzo y el formato final.
function fitPainted(img, wanted) {
  const ratio = img.naturalWidth / img.naturalHeight;
  const close = (f) => Math.abs(Math.log((f.w / f.h) / ratio));
  const format = close(wanted) < 0.08 ? wanted : FORMATS.reduce((best, f) => (close(f) < close(best) ? f : best), FORMATS[0]);
  // A la resolución que trae la imagen (sin agrandarla): el recorte más grande con la proporción del formato.
  const scale = Math.min(img.naturalWidth / format.w, img.naturalHeight / format.h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(format.w * scale);
  canvas.height = Math.round(format.h * scale);
  const cover = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
  const w = img.naturalWidth * cover;
  const h = img.naturalHeight * cover;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  return { canvas, format };
}

// Pide la imagen y devuelve lo que se guarda en el mensaje de respuesta.
// `image`: miniatura JPEG (compatibilidad con chats antiguos); `svg`: el dibujo limpio; `imageMeta`: con qué se hizo.
export async function create({ prompt, signal, options: chosen = {}, onStatus = () => {} }) {
  const mode = chosen.mode ?? 'create';
  const format = getFormat(chosen.format);
  const basePrompt = chosen.basePrompt ?? prompt;
  const wire = {
    style: chosen.style, format: format.id, palette: chosen.palette, enhance: chosen.enhance, transparent: chosen.transparent,
    animated: chosen.animated || mode === 'animate', mode, variant: chosen.variant, instruction: chosen.instruction, source: chosen.source,
    reference: chosen.reference?.dataUrl,
  };
  const owner = galleryOwner(); // la cuenta que pidió la imagen, aunque se cambie a mitad
  const stop = runStages(mode, onStatus);
  const forming = showForming(format);
  let retryToken = null;
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await backend.createImage({ prompt: basePrompt, options: wire, retry: attempt > 1, retryToken, signal });
        retryToken = res.retryToken ?? null;
        const imagePromptOf = () => (mode === 'edit' ? `${basePrompt}, ${chosen.instruction}` : basePrompt);
        if (res.image) {
          // Alta definición: se guarda como JPEG de calidad (cabe en el historial) y una miniatura.
          const { canvas, format: final } = fitPainted(await loadImage(res.image), format);
          const meta = { style: getStyle(wire.style).id, format: final.id, palette: wire.palette ?? 'auto', transparent: false, animated: false, mode, hd: true, title: '', scene: '' };
          const imagePrompt = imagePromptOf();
          const full = canvas.toDataURL('image/jpeg', 0.9);
          // La imagen grande se guarda aparte (el historial solo lleva la miniatura); en incógnito no se guarda.
          const hdId = document.body.classList.contains('incognito') ? null : uid();
          if (hdId) await putHd(hdId, full);
          addToGallery({ prompt: imagePrompt, svg: null, thumb: drawScaled(canvas, 720, 0.86), meta: { ...meta, hdId } }, owner);
          return { imagePrompt, image: drawScaled(canvas, THUMB_SIDE, 0.82), imageMeta: { ...meta, hdId }, imageFull: full, _fresh: true };
        }
        const clean = backend.cleanSvg(res.svg, { animated: wire.animated });
        if (!clean) throw Object.assign(new Error(FAILED), { code: 'broken' });
        const { svg, title, scene } = fitToFormat(clean, format);
        const img = await loadImage(svgUrl(svg));
        const keepSvg = svg.length <= MAX_SAVED_SVG;
        const canvas = document.createElement('canvas');
        canvas.width = format.w;
        canvas.height = format.h;
        canvas.getContext('2d').drawImage(img, 0, 0, format.w, format.h);
        const thumb = drawScaled(canvas, keepSvg ? THUMB_SIDE : OLD_THUMB_SIDE, 0.82);
        const meta = { style: getStyle(wire.style).id, format: format.id, palette: wire.palette ?? 'auto', transparent: Boolean(wire.transparent), animated: wire.animated, mode, title, scene };
        const imagePrompt = imagePromptOf();
        addToGallery({ prompt: imagePrompt, svg: keepSvg ? svg : null, thumb, meta }, owner);
        return {
          imagePrompt,
          image: thumb,
          imageMeta: meta,
          ...(keepSvg ? { svg } : { imageFull: canvas.toDataURL('image/png') }),
          _fresh: true,
        };
      } catch (err) {
        if (signal?.aborted || err?.name === 'AbortError') throw err;
        // Un dibujo roto se repite una vez (sin gastar otra imagen); si vuelve a fallar, el aviso de siempre.
        if (err?.code !== 'broken' || attempt >= 2) throw err?.code === 'broken' ? new Error(FAILED) : err;
        onStatus('Repasando el dibujo…');
      }
    }
  } catch (err) {
    forming?.remove();
    throw err;
  } finally {
    stop();
  }
}

/* ---------- La imagen en el chat ---------- */

function imagesInChat() {
  return (app.chat()?.messages ?? []).filter((message) => message.image);
}

export function useDescription(item) {
  app.setImageMode(true);
  if (item.meta) studio.setFrom(item.meta);
  app.fill(item.prompt);
}

function openInViewer(message) {
  const list = imagesInChat();
  const index = Math.max(0, list.indexOf(message));
  openViewer(list.length ? list.map(itemOf) : [itemOf(message)], index, { use: useDescription });
}

// Pinta la imagen de un mensaje dentro de la respuesta.
export function show(target, message) {
  const meta = metaOf(message);
  const { w, h } = sizeOf(meta);
  const figure = el('figure', 'gen-image');
  figure.style.setProperty('--ratio', `${w} / ${h}`);
  figure.dataset.shape = w > h ? 'wide' : w < h ? 'tall' : 'square';
  if (meta.transparent) figure.classList.add('clear');
  const open = el('button', 'gi-open');
  open.type = 'button';
  const label = meta.title || message.imagePrompt;
  open.setAttribute('aria-label', `Ver en grande: ${label}`);
  const img = el('img');
  img.src = message.svg ? svgUrl(message.svg) : message.imageFull ?? message.image;
  img.alt = label ?? '';
  // Un SVG guardado que ya no se puede pintar (datos dañados): se enseña la miniatura.
  img.addEventListener('error', () => { if (message.image && img.src !== message.image) img.src = message.image; }, { once: true });
  // Imagen en alta definición de un chat reabierto: primero la miniatura y, en cuanto se lee, la grande.
  if (!message.svg && !message.imageFull && meta.hdId) {
    getHd(meta.hdId).then((full) => {
      if (typeof full !== 'string') return;
      message.imageFull = full;
      img.src = full;
    });
  }
  open.append(img, el('span', 'gi-zoom'));
  open.querySelector('.gi-zoom').append(icon('expand', 16));
  open.addEventListener('click', () => openInViewer(message));
  figure.append(open);
  if (message.imageMeta) {
    const caption = el('figcaption', 'gi-caption');
    if (meta.title) caption.append(el('span', 'gi-title', meta.title));
    const chip = el('span', 'gi-opts', optionsLabel(meta));
    if (meta.animated) chip.prepend(el('i', 'gi-live'));
    caption.append(chip);
    figure.append(caption);
  }
  if (message._fresh) {
    figure.classList.add('reveal');
    delete message._fresh;
  }
  target.replaceChildren(figure);
}

/* ---------- Variaciones, edición y animación ---------- */

// Pide otra imagen desde la respuesta: la petición queda en el chat con su etiqueta («Variación · Acuarela · 16:9»).
function request(prompt, chosen, tag) {
  if (app.busy()) {
    notify(BUSY);
    return false;
  }
  nextTag = tag;
  if (!app.sendImage(prompt, chosen)) {
    nextTag = null;
    notify(BUSY);
    return false;
  }
  return true;
}

const baseOptions = (meta) => ({ style: meta.style, format: meta.format, palette: meta.palette, transparent: meta.transparent, enhance: true });

function variation(message) {
  if (!plan().image.edit) return lockedFeature('edit');
  const meta = metaOf(message);
  const variant = Math.floor(Math.random() * 100);
  request(message.imagePrompt, { ...baseOptions(meta), animated: Boolean(meta.animated) && plan().image.animated, mode: 'variation', variant }, `${KIND_TAG.variation} · ${optionsLabel(meta)}`);
}

function animate(message) {
  if (!plan().image.animated) return lockedFeature('animated');
  if (metaOf(message).hd) return notify('Las imágenes en alta definición no se pueden animar. Crea una ilustración animada desde el estudio de imagen.');
  if (!message.svg) return notify('Esta imagen es de antes del estudio y no se puede animar. Pide una variación.');
  const meta = metaOf(message);
  const short = message.imagePrompt.length > 70 ? `${message.imagePrompt.slice(0, 68)}…` : message.imagePrompt;
  request(`Animar: ${short}`, { ...baseOptions(meta), mode: 'animate', animated: true, source: message.svg, basePrompt: message.imagePrompt }, `${KIND_TAG.animate} · ${optionsLabel({ ...meta, animated: true })}`);
}

// «¿Qué cambio?»: un campo dentro de la tarjeta de la imagen, sin ventanas.
function toggleEdit(button, message) {
  if (!plan().image.edit) return lockedFeature('edit');
  const painted = Boolean(metaOf(message).hd && message.imageFull);
  if (!message.svg && !painted) return notify('Esta imagen es de antes del estudio y no se puede editar. Pide una variación.');
  const figure = button.closest('.msg')?.querySelector('.gen-image');
  if (!figure) return;
  const existing = figure.querySelector('.gi-edit');
  if (existing) {
    existing.remove();
    button.setAttribute('aria-expanded', 'false');
    return;
  }
  const form = el('form', 'gi-edit');
  const input = el('input');
  input.type = 'text';
  input.maxLength = 300;
  input.placeholder = '¿Qué cambio? Por ejemplo: hazlo de noche';
  input.setAttribute('aria-label', '¿Qué quieres cambiar de la imagen?');
  const cancel = el('button', 'gi-edit-cancel');
  cancel.type = 'button';
  cancel.setAttribute('aria-label', 'Cancelar la edición');
  cancel.append(icon('close', 15));
  const send = el('button', 'gi-edit-send');
  send.type = 'submit';
  send.setAttribute('aria-label', 'Aplicar el cambio');
  send.append(icon('send', 16));
  const close = () => {
    form.remove();
    button.setAttribute('aria-expanded', 'false');
    button.focus();
  };
  cancel.addEventListener('click', close);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const instruction = input.value.trim();
    if (!instruction) return input.focus();
    const meta = metaOf(message);
    const sent = request(`Editar: ${instruction}`, { ...baseOptions(meta), animated: Boolean(meta.animated) && plan().image.animated, mode: 'edit', instruction, source: message.svg ?? message.imageFull, basePrompt: message.imagePrompt }, `${KIND_TAG.edit} · ${optionsLabel(meta)}`);
    if (sent) form.remove();
  });
  form.append(icon('wand', 16), input, cancel, send);
  figure.append(form);
  button.setAttribute('aria-expanded', 'true');
  input.focus({ preventScroll: true });
  form.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function actButton(label, iconName, onClick, { text, locked } = {}) {
  const button = el('button', `act${text ? ' with-label' : ''}${locked ? ' locked' : ''}`);
  button.type = 'button';
  button.title = locked ? `${label} · no incluido en tu plan` : label;
  button.setAttribute('aria-label', button.title);
  button.append(icon(iconName));
  if (text) button.append(el('span', '', text));
  if (locked) button.append(el('i', 'act-lock'));
  button.addEventListener('click', () => onClick(button));
  return button;
}

// Botones propios de una respuesta con imagen (van delante de «me gusta»).
export function actions(message) {
  const item = () => itemOf(message);
  const canEdit = plan().image.edit;
  const download = actButton('Descargar', 'download', (button) => openDownloads(button, item()), { text: 'Descargar' });
  download.setAttribute('aria-haspopup', 'menu');
  const vary = actButton('Variación', 'shuffle', () => variation(message), { text: 'Variación', locked: !canEdit });
  vary.classList.add('gi-act');
  const edit = actButton('Editar', 'wand', (button) => toggleEdit(button, message), { text: 'Editar', locked: !canEdit });
  edit.classList.add('gi-act');
  edit.setAttribute('aria-expanded', 'false');
  const more = actButton('Más opciones', 'more', (button) => {
    const animated = Boolean(metaOf(message).animated);
    openMenu(button, [
      { label: 'Ver en grande', icon: 'expand', onClick: () => openInViewer(message) },
      ...(animated ? [] : [{ label: plan().image.animated ? 'Animar' : `Animar · desde ${firstPlanWithImage('animated').name}`, icon: plan().image.animated ? 'play' : 'lock', onClick: () => animate(message) }]),
      { label: 'Usar esta descripción', icon: 'edit', onClick: () => useDescription(item()) },
    ]);
  });
  more.setAttribute('aria-haspopup', 'menu');
  return [download, vary, edit, more];
}

/* ---------- Arranque ---------- */

// Se llama una vez al arrancar.
export function initImages() {
  studio.initStudio();
  initGallery({ use: useDescription });
  // La petición de la persona muestra con qué estilo y formato se pidió.
  on('user', ({ msg, message }) => {
    if (message.kind !== 'image') return;
    if (!message.imageTag && nextTag) message.imageTag = nextTag;
    nextTag = null;
    if (!message.imageTag) return;
    const tag = el('span', 'bubble-tag gi-request');
    tag.append(icon('image', 13), el('span', '', message.imageTag));
    msg.querySelector('.stack')?.insertBefore(tag, msg.querySelector('.bubble'));
  });
}
