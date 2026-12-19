// Bloques especiales dentro de una respuesta: un bloque de código con una etiqueta conocida se convierte en algo
// interactivo (una página HTML con vista previa, tarjetas de repaso, un test…). Cada módulo registra los suyos.
import * as backend from './backend.js';
import { el, icon, notify } from './ui.js';

const kinds = [];

// Registra un tipo de bloque:
//   lang      etiqueta del bloque de código (```qlever-tarjetas → 'qlever-tarjetas')
//   accepts   opcional: (text) => boolean, para descartar bloques que no lo son (por defecto, todos)
//   building  texto mientras la respuesta sigue llegando («Preparando tus tarjetas…»)
//   count     opcional: (text) => string, detalle junto al aviso («42 líneas»)
//   render    (text, context) => Node, cuando la respuesta ya está completa. context = { message } (puede faltar)
export function registerBlock(kind) {
  kinds.push(kind);
}

function kindOf(code) {
  const text = code.textContent;
  return kinds.find((kind) => code.classList.contains(`language-${kind.lang}`) && (kind.accepts?.(text) ?? true));
}

// Sustituye los bloques especiales de una respuesta ya pintada. `final`: la respuesta ha terminado de llegar.
export function enhance(md, final, context = {}) {
  for (const code of md.querySelectorAll('pre > code')) {
    const kind = kindOf(code);
    if (!kind) continue;
    const text = code.textContent;
    let block;
    if (!final) block = building(kind, text);
    else {
      try {
        block = kind.render(text, context);
      } catch (err) {
        console.error(`No se pudo montar el bloque «${kind.lang}»:`, err);
        continue; // se queda como código
      }
    }
    code.parentElement.replaceWith(block);
  }
}

// Mientras llega la respuesta se enseña un aviso animado en vez del código a medio escribir.
function building(kind, text) {
  const box = el('div', 'building');
  // La respuesta se repinta en cada fotograma: el desfase mantiene la animación continua.
  box.style.setProperty('--t', Math.round(performance.now()));
  const orb = el('span', 'orb orb-xs');
  orb.setAttribute('aria-hidden', 'true');
  box.append(orb, el('span', 'building-label', kind.building), el('span', 'building-count', kind.count?.(text) ?? ''), el('span', 'building-bar'));
  return box;
}

/* ---------- Páginas HTML: vista previa, código y descarga ---------- */

function pageTitle(code) {
  const title = code.match(/<title[^>]*>([^<]{1,80})<\/title>/i)?.[1].trim();
  return title || 'Página web';
}

function fileName(title) {
  const slug = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug || 'pagina'}.html`;
}

// La página se ejecuta aislada: puede usar scripts, pero no tocar Qlever ni lo que hay guardado.
function pageFrame(code, title) {
  const frame = el('iframe', 'html-frame');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.title = `Vista previa: ${title}`;
  frame.srcdoc = code;
  return frame;
}

function barButton(iconName, label, onClick) {
  const button = el('button', 'html-btn');
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(icon(iconName, 16));
  button.addEventListener('click', onClick);
  return button;
}

function openFull(code, title) {
  const overlay = el('div', 'html-full');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', title);
  const bar = el('div', 'html-full-bar');
  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (event) => { if (event.key === 'Escape') close(); };
  const closeBtn = barButton('close', 'Cerrar', close);
  bar.append(el('span', 'html-title', title), closeBtn);
  overlay.append(bar, pageFrame(code, title));
  document.body.append(overlay);
  document.addEventListener('keydown', onKey);
  closeBtn.focus();
}

async function download(code, title) {
  try {
    await backend.saveFile(new Blob([code], { type: 'text/html' }), fileName(title));
  } catch (err) {
    if (err?.code !== 'declined') notify('No se pudo descargar la página.');
  }
}

function htmlCard(code) {
  const title = pageTitle(code);
  const card = el('section', 'html-card');
  const stage = el('div', 'html-stage');
  const source = el('pre', 'html-code');
  source.hidden = true;
  source.append(el('code', '', code));

  const play = () => {
    const frame = pageFrame(code, title);
    stage.classList.remove('ready');
    frame.addEventListener('load', () => stage.classList.add('ready'), { once: true });
    stage.replaceChildren(frame);
  };

  const tabs = el('div', 'html-tabs');
  tabs.setAttribute('role', 'tablist');
  const tab = (label, showCode) => {
    const button = el('button', '', label);
    button.type = 'button';
    button.setAttribute('role', 'tab');
    button.addEventListener('click', () => {
      stage.hidden = showCode;
      source.hidden = !showCode;
      for (const other of tabs.children) other.setAttribute('aria-selected', String(other === button));
      tabs.style.setProperty('--i', showCode ? 1 : 0);
    });
    return button;
  };
  const previewTab = tab('Vista previa', false);
  previewTab.setAttribute('aria-selected', 'true');
  tabs.append(previewTab, tab('Código', true));

  const dots = el('span', 'html-dots');
  dots.setAttribute('aria-hidden', 'true');
  dots.append(el('i'), el('i'), el('i'));
  const bar = el('header', 'html-bar');
  const tools = el('div', 'html-tools');
  const save = barButton('download', 'Descargar el archivo .html', () => download(code, title));
  save.classList.add('with-label');
  save.append(el('span', '', 'Descargar'));
  tools.append(
    barButton('replay', 'Volver a reproducir', () => { previewTab.click(); play(); }),
    barButton('expand', 'Ver en grande', () => openFull(code, title)),
    save,
  );
  bar.append(dots, el('span', 'html-title', title), tabs, tools);
  card.append(bar, stage, source);
  play();
  return card;
}

const MIN_PAGE_CHARS = 300;
registerBlock({
  lang: 'html',
  // Un bloque html corto que no es una página (un ejemplo de etiqueta) se deja como código normal.
  // Solo un documento HTML completo se muestra como página; fragmentos y ejemplos se quedan como código.
  accepts: (code) => /<!doctype\s+html|<html\b/i.test(code) && code.length >= MIN_PAGE_CHARS,
  building: 'Construyendo la página…',
  count: (code) => `${code.split('\n').length} líneas`,
  render: htmlCard,
});
