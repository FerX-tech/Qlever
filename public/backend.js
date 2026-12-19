import { marked } from '/vendor/marked.js';
import DOMPurify from '/vendor/purify.js';
import { limitMessage } from './plans.js';
import { makeToHtml } from './sanitize.js';
import { featureMessage } from './imageprompt.js';
import { sanitizeSvg } from './svgsafe.js';

marked.setOptions({ gfm: true, breaks: true });

// Sin conexión, el navegador da un error técnico en inglés («Failed to fetch»): se cambia por uno claro.
const OFFLINE = 'No se pudo conectar con Qlever. Comprueba tu conexión e inténtalo de nuevo.';
async function request(path, options) {
  try {
    return await fetch(path, options);
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error(OFFLINE);
  }
}

const MAX_PDF_BYTES = 8 * 1024 * 1024;

export async function preparePdf(file) {
  if (file.size > MAX_PDF_BYTES) throw new Error(`«${file.name}» supera los 8 MB.`);
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  return { dataUrl: dataUrl.replace(/^data:[^;]*;/, 'data:application/pdf;') };
}

// Convierte la respuesta de error del servidor en un Error; los de límite llevan code = 'limit'.
function apiError(data) {
  if (data?.code !== 'limit') return new Error(data?.error ?? 'No se pudo completar. Inténtalo de nuevo.');
  return Object.assign(new Error(limitMessage(data.plan, data.problem)), { code: 'limit' });
}

async function call(path, body, signal) {
  const res = await request(path, {
    method: body ? 'POST' : 'GET',
    signal,
    headers: body && { 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw apiError(data);
  return data;
}
const authCall = async (path, body) => (await call(path, body)).user ?? null;

export const usage = () => call('/api/usage');
// Pregunta al servidor (y este a Stripe) qué plan tiene la cuenta. Devuelve la cuenta actualizada.
export const billing = {
  sync: () => authCall('/api/billing/sync', {}),
  // Sin Stripe conectado no se puede comprobar un pago, así que tampoco se ofrece pagar.
  available: async () => Boolean((await loadConfig()).payments),
};

// Imágenes: la limpieza del SVG es común a las dos versiones (svgsafe.js). `animated`: conserva la animación.
export const cleanSvg = (svg, { animated = false } = {}) => sanitizeSvg(svg, { animated });
// `options`: estilo, formato, paleta, modo (crear, variación, editar, animar)…; `retryToken`: repite gratis un dibujo roto.
// Errores: code 'limit' (cupo o función fuera del plan) y code 'broken' (el dibujo no llegó: se puede reintentar).
export async function createImage({ prompt, options = {}, retry = false, retryToken = null, signal }) {
  const res = await fetch('/api/image', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, options, retry, retryToken }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;
  if (data?.problem?.feature) throw Object.assign(new Error(featureMessage(data.plan, data.problem.feature)), { code: 'limit' });
  if (data?.code === 'broken') throw Object.assign(new Error(data.error), { code: 'broken' });
  throw apiError(data);
}

export async function saveFile(blob, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export const auth = {
  async providers() {
    const { googleClientId } = await loadConfig().catch(() => ({}));
    return googleClientId ? [{ id: 'google', label: 'Continuar con Google', clientId: googleClientId }] : [];
  },
  google: (credential) => authCall('/api/auth/google', { credential }),
  me: () => authCall('/api/auth/me'),
  login: ({ email, password }) => authCall('/api/auth/login', { email, password }),
  register: ({ name, email, password }) => authCall('/api/auth/register', { name, email, password }),
  logout: () => authCall('/api/auth/logout', {}),
};

export const toHtml = makeToHtml(DOMPurify, (markdown) => marked.parse(markdown));

let config;
export function loadConfig() {
  // Si falla, no se guarda el fallo: la siguiente llamada vuelve a intentarlo.
  config ??= request('/api/config')
    .then((res) => {
      if (!res.ok) throw new Error(OFFLINE);
      return res.json();
    })
    .catch((err) => {
      config = null;
      throw err;
    });
  return config;
}

// El servidor intercala avisos (en qué paso va, un error a mitad de respuesta) como JSON entre dos caracteres de control.
const FRAME = '\u001e';
function splitFrames(raw) {
  const parts = raw.split(FRAME);
  let text = '';
  const frames = [];
  parts.forEach((part, i) => {
    if (i % 2 === 0) text += part;
    // El último trozo impar es un aviso que todavía está llegando: se espera a tenerlo entero.
    else if (i < parts.length - 1) frames.push(part);
  });
  return { text, frames };
}

// `onStage({ stage, chars })` avisa de los pasos del esfuerzo Ultra: 'draft' (prepara la respuesta) y 'review' (la revisa).
export async function streamChat({ model, effort, messages, instructions, mode, web = false, memory = null, signal, onText, onStage = () => {} }) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const res = await request('/api/chat', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, effort, messages, instructions, mode, timeZone, ...(web ? { web } : {}), ...(Array.isArray(memory) ? { memory } : {}) }),
  });
  if (!res.ok) throw apiError(await res.json().catch(() => ({})));

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let raw = '';
  let seen = 0;
  for (;;) {
    let chunk;
    try {
      chunk = await reader.read();
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      throw new Error('La respuesta se cortó antes de terminar. Inténtalo de nuevo.');
    }
    const { done, value } = chunk;
    if (done) break;
    raw += decoder.decode(value, { stream: true });
    const { text, frames } = splitFrames(raw);
    for (const frame of frames.slice(seen)) {
      const notice = JSON.parse(frame);
      if (notice.error) throw new Error(notice.error);
      if (notice.stage) onStage(notice);
    }
    seen = frames.length;
    if (text) onText(text);
  }
}

export async function getSpeaker() {
  if (!('speechSynthesis' in window)) return null;
  return {
    speak(text, onEnd) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = document.documentElement.lang;
      utterance.onend = utterance.onerror = onEnd;
      speechSynthesis.speak(utterance);
    },
    stop: () => speechSynthesis.cancel(),
  };
}
