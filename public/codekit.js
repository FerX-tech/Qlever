// Código en las respuestas: colores de sintaxis, descargar el bloque y ejecutar JavaScript.
// El código se ejecuta en un hilo aparte (Web Worker) sin acceso a la página, y se corta a los pocos segundos.
import * as backend from './backend.js';
import { on } from './hooks.js';
import { highlight, languageOf } from './highlight.js';
import { el, icon, notify } from './ui.js';

const RUN_LIMIT_MS = 8000;
const MAX_LINES = 300;
const MAX_CHARS = 30000;

const EXTENSIONS = {
  js: 'js', javascript: 'js', mjs: 'js', jsx: 'jsx', ts: 'ts', typescript: 'ts', tsx: 'tsx', node: 'js',
  py: 'py', python: 'py', java: 'java', c: 'c', cpp: 'cpp', 'c++': 'cpp', cs: 'cs', csharp: 'cs', go: 'go', golang: 'go',
  rust: 'rs', rs: 'rs', kotlin: 'kt', swift: 'swift', php: 'php', dart: 'dart', scala: 'scala',
  sh: 'sh', bash: 'sh', shell: 'sh', zsh: 'sh', sql: 'sql', json: 'json', css: 'css', scss: 'scss',
  html: 'html', xml: 'xml', svg: 'svg', yaml: 'yml', yml: 'yml', md: 'md', markdown: 'md', toml: 'toml',
};
const RUNNABLE = new Set(['js', 'javascript', 'mjs', 'node']);

const langOf = (code) => [...code.classList].find((name) => name.startsWith('language-'))?.slice(9) ?? '';

// Lo que se ejecuta dentro del hilo: console.* se envía a la página y el código va dentro de una función asíncrona.
const PRELUDE = `
const fmt = (v) => {
  if (typeof v === 'string') return v;
  if (v instanceof Error) return v.stack ? v.stack.split('\\n').slice(0, 3).join('\\n') : String(v);
  try { return JSON.stringify(v, (k, x) => (typeof x === 'bigint' ? x + 'n' : x), 2) ?? String(v); } catch { return String(v); }
};
const send = (kind, text) => postMessage({ kind, text });
for (const kind of ['log', 'info', 'warn', 'error', 'debug']) console[kind] = (...args) => send(kind === 'debug' || kind === 'info' ? 'log' : kind, args.map(fmt).join(' '));
self.alert = (message) => send('log', fmt(message));
self.prompt = () => null;
self.confirm = () => false;
`;

export const workerSource = (code) => `${PRELUDE}
(async () => {
  try {
${code}
  } catch (err) { send('error', fmt(err)); }
  send('end', '');
})();`;

// Ejecuta `code`; `onLine(kind, text)` recibe cada salida y `onEnd({ ok, ms, timedOut })` avisa del final.
// Devuelve una función para detenerlo.
export function runJs(code, onLine, onEnd) {
  const started = performance.now();
  let worker;
  let url;
  let finished = false;
  const finish = (extra) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    worker?.terminate();
    if (url) URL.revokeObjectURL(url);
    onEnd({ ms: Math.round(performance.now() - started), ...extra });
  };
  const timer = setTimeout(() => finish({ ok: false, timedOut: true }), RUN_LIMIT_MS);
  try {
    url = URL.createObjectURL(new Blob([workerSource(code)], { type: 'text/javascript' }));
    worker = new Worker(url);
  } catch {
    finished = true;
    clearTimeout(timer);
    onLine('error', 'Esta vista no permite ejecutar código. Cópialo y pruébalo en tu equipo.');
    onEnd({ ok: false, ms: 0, unsupported: true });
    return () => {};
  }
  let failed = false;
  worker.onmessage = ({ data }) => {
    if (data.kind === 'end') finish({ ok: !failed });
    else {
      if (data.kind === 'error') failed = true;
      onLine(data.kind, data.text);
    }
  };
  worker.onerror = (event) => {
    event.preventDefault();
    onLine('error', event.message || 'Error al ejecutar el código.');
    finish({ ok: false });
  };
  return () => finish({ ok: false, stopped: true });
}

function outputPanel(pre) {
  pre.nextElementSibling?.classList.contains('code-out') && pre.nextElementSibling.remove();
  const panel = el('div', 'code-out running');
  const status = el('span', '', 'ejecutando…');
  const head = el('div', 'code-out-head', 'Resultado');
  head.prepend(el('i'));
  head.append(status);
  const body = el('div', 'code-out-body');
  panel.append(head, body);
  pre.after(panel);
  return { panel, body, status };
}

function addRun(pre, tools, source) {
  const button = el('button', 'code-btn run');
  button.type = 'button';
  button.append(icon('bolt', 13), el('span', 'code-btn-label', 'Ejecutar'));
  button.setAttribute('aria-label', 'Ejecutar este código');
  let stop = null;
  button.addEventListener('click', () => {
    if (stop) {
      stop();
      return;
    }
    const { panel, body, status } = outputPanel(pre);
    let lines = 0;
    let chars = 0;
    const label = button.querySelector('.code-btn-label');
    label.textContent = 'Detener';
    stop = runJs(
      source(),
      (kind, text) => {
        if (lines >= MAX_LINES || chars >= MAX_CHARS) return;
        lines += 1;
        chars += text.length;
        const line = el('div', kind === 'warn' ? 'line-warn' : kind === 'error' ? 'line-error' : '', text);
        body.append(line);
        if (lines === MAX_LINES || chars >= MAX_CHARS) body.append(el('div', 'line-empty', '… salida recortada'));
      },
      ({ ok, ms, timedOut, stopped, unsupported }) => {
        stop = null;
        label.textContent = 'Ejecutar';
        panel.classList.remove('running');
        panel.classList.add(ok ? 'done' : 'failed');
        if (!lines) body.append(el('div', 'line-empty', ok ? 'El código terminó sin mostrar nada. Usa console.log(…) para ver valores.' : ''));
        status.textContent = timedOut ? `detenido a los ${RUN_LIMIT_MS / 1000} s` : stopped ? 'detenido' : unsupported ? 'no disponible' : `${ms} ms`;
      },
    );
  });
  tools.prepend(button);
}

function addDownload(tools, lang, source) {
  const ext = EXTENSIONS[lang.toLowerCase()] ?? 'txt';
  const button = el('button', 'code-btn');
  button.type = 'button';
  button.setAttribute('aria-label', `Descargar como archivo .${ext}`);
  button.title = `Descargar .${ext}`;
  button.append(icon('download', 13), el('span', 'code-btn-label', 'Descargar'));
  button.addEventListener('click', async () => {
    try {
      await backend.saveFile(new Blob([source()], { type: 'text/plain' }), `codigo.${ext}`);
    } catch (err) {
      if (err?.code !== 'declined') notify('No se pudo guardar el archivo.');
    }
  });
  tools.prepend(button);
}

// Prepara los bloques de código de una respuesta ya terminada.
export function decorate(md) {
  for (const pre of md.querySelectorAll('pre')) {
    const code = pre.querySelector(':scope > code');
    if (!code || pre.classList.contains('html-code') || pre.dataset.kit) continue;
    pre.dataset.kit = '1';
    const lang = langOf(code);
    const text = code.textContent;
    if (languageOf(lang)) highlight(code, lang);
    // El botón «Copiar» ya existe (lo pone app.js): se agrupa con los nuevos.
    const tools = el('div', 'code-tools');
    const copy = pre.querySelector(':scope > .copy-btn');
    if (copy) tools.append(copy);
    if (lang) addDownload(tools, lang, () => text);
    if (RUNNABLE.has(lang.toLowerCase())) addRun(pre, tools, () => text);
    pre.append(tools);
    pre.classList.add('has-tools');
  }
}

on('reply', ({ reply }) => decorate(reply.md));
