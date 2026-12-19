import express from 'express';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import { createAuth } from './auth.js';
import { EFFORTS, MODELS as CATALOG, getEffort } from './public/catalog.js';
import { DAY_MS, MAX_CUSTOM_CHARS, chatCharges, effortCost, exceeded, exceededAny, getPlan, record, release, snapshot } from './public/plans.js';
import { MODES, ULTRA_REVIEW, cleanMemory, searchQuery, systemLines } from './public/prompts.js';
import { extractSvg, featureMessage, imageMessages, imageUserContent, normalizeImageRequest, paintPrompt, paintable, planProblem } from './public/imageprompt.js';
import { resolveSubscription } from './public/subscription.js';
import { searchContext, searchEnabled, sourcesFooter, webSearch } from './search.js';

// QLEVER_AI_URL permite apuntar a otro endpoint compatible (por ejemplo, una IA simulada en las pruebas).
const GEMINI_URL = process.env.QLEVER_AI_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const PORT = process.env.PORT || 3000;
const MAX_MESSAGES = 100;
const MAX_TOTAL_CHARS = 400_000;
const MAX_ATTACHMENTS = 6;
const MAX_DATA_URL_CHARS = 14_000_000;
const DATA_URL = /^data:(image\/(png|jpeg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/;
const ROOT = path.dirname(fileURLToPath(import.meta.url));

// Motor de cada modelo. Cada motor acepta niveles de razonamiento distintos, por eso el mapa de esfuerzo es por modelo.
// `fallbacks`: si el motor principal está sin cupo, se responde con el siguiente en vez de fallar.
const ENGINES = {
  tenti: {
    gemini: process.env.QLEVER_TENTI_MODEL || 'gemini-3.5-flash-lite',
    fallbacks: ['gemini-flash-lite-latest', 'gemini-3.1-flash-lite'],
    // Tenti casi no se para a razonar: por eso contesta antes.
    efforts: { bajo: 'minimal', medio: 'minimal', alto: 'low', max: 'medium', ultra: 'medium' },
  },
  kale: {
    // gemini-flash-latest tardaba casi 30 s en empezar a responder: queda solo de reserva.
    gemini: process.env.QLEVER_KALE_MODEL || 'gemini-3.5-flash',
    fallbacks: ['gemini-flash-latest'],
    efforts: { bajo: 'none', medio: 'low', alto: 'medium', max: 'high', ultra: 'high' },
  },
  urel: {
    gemini: process.env.QLEVER_UREL_MODEL || 'gemini-3.5-flash',
    fallbacks: ['gemini-4-hydrogen'],
    // Un escalón más de razonamiento que Kale en cada nivel.
    efforts: { bajo: 'low', medio: 'medium', alto: 'high', max: 'high', ultra: 'high' },
  },
  orys: {
    gemini: process.env.QLEVER_ORYS_MODEL || 'gemini-4-hydrogen',
    fallbacks: [],
    efforts: { bajo: 'none', medio: 'low', alto: 'medium', max: 'high', ultra: 'high' },
  },
};
// Nombre y descripción vienen del catálogo; el motor, de aquí.
const MODELS = Object.fromEntries(CATALOG.map((model) => [model.id, { ...model, ...ENGINES[model.id] }]));

const UPSTREAM_ERRORS = {
  429: 'Este modelo alcanzó su límite de uso por ahora. Elige otro modelo abajo o inténtalo más tarde.',
  503: 'El modelo está saturado ahora mismo. Inténtalo de nuevo en unos segundos.',
};
const GENERIC_ERROR = 'Qlever no pudo generar una respuesta. Inténtalo de nuevo.';

const systemPrompt = (model, { custom, mode, effort, timeZone, web = false, memory = null }) => systemLines({ modelId: model.id, modelLabel: model.label, custom, mode, effortId: effort, timeZone, web, memory }).join(' ');

function validateAttachments(message) {
  const { attachments = [] } = message;
  if (!Array.isArray(attachments) || attachments.length > MAX_ATTACHMENTS) return 'Demasiados archivos adjuntos.';
  if (attachments.length && message.role !== 'user') return 'Mensaje con formato no válido.';
  for (const a of attachments) {
    if (!a || typeof a.name !== 'string' || a.name.length > 300) return 'Archivo adjunto no válido.';
    if (a.kind === 'text') {
      if (typeof a.text !== 'string') return 'Archivo adjunto no válido.';
    } else if (a.kind === 'image' || a.kind === 'pdf') {
      if (typeof a.dataUrl !== 'string' || a.dataUrl.length > MAX_DATA_URL_CHARS || !DATA_URL.test(a.dataUrl)) {
        return `No se pudo leer «${a.name}» o es demasiado grande.`;
      }
    } else {
      return 'Archivo adjunto no válido.';
    }
  }
  return null;
}

function toGeminiMessage({ role, content, attachments = [] }) {
  if (attachments.length === 0) return { role, content };
  let text = content;
  const media = [];
  for (const a of attachments) {
    if (a.kind === 'text') text += `\n\nArchivo adjunto «${a.name}»:\n\n${a.text}`;
    else media.push({ type: 'image_url', image_url: { url: a.dataUrl } });
  }
  return { role, content: [{ type: 'text', text: text.trim() || 'Mira los archivos adjuntos.' }, ...media] };
}

function validateBody(body) {
  const { model, effort, messages, instructions = '', mode, timeZone } = body ?? {};
  if (mode !== undefined && !MODES.includes(mode)) return 'Modo no válido.';
  if (timeZone !== undefined && (typeof timeZone !== 'string' || timeZone.length > 64)) return 'Zona horaria no válida.';
  if (body?.web !== undefined && typeof body.web !== 'boolean' && body.web !== 'auto') return 'Búsqueda web no válida.';
  if (body?.memory !== undefined && body.memory !== null && (!Array.isArray(body.memory) || body.memory.length > 100)) return 'Memoria no válida.';
  if (typeof instructions !== 'string' || instructions.length > MAX_CUSTOM_CHARS) return 'Las instrucciones personalizadas son demasiado largas.';
  if (!Object.hasOwn(MODELS, model)) return 'Modelo no válido.';
  if (!getEffort(effort)) return 'Nivel de esfuerzo no válido.';
  if (!Array.isArray(messages) || messages.length === 0) return 'Falta el mensaje.';
  if (messages.length > MAX_MESSAGES) return 'La conversación es demasiado larga. Empieza una nueva.';
  let total = 0;
  for (const m of messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) return 'Mensaje con formato no válido.';
    if (typeof m.content !== 'string') return 'Mensaje con formato no válido.';
    const attachmentError = validateAttachments(m);
    if (attachmentError) return attachmentError;
    if (m.content.trim() === '' && !m.attachments?.length) return 'Mensaje vacío.';
    total += m.content.length;
    for (const a of m.attachments ?? []) total += a.text?.length ?? 0;
  }
  if (total > MAX_TOTAL_CHARS) return 'La conversación es demasiado larga. Empieza una nueva.';
  if (messages.at(-1).role !== 'user') return 'El último mensaje debe ser del usuario.';
  return null;
}

// Espera como mucho `firstByteMs` a que el proveedor empiece a contestar. Cuanto más esfuerzo, más tarda en empezar:
// se le da más margen. Un motor que no empieza a tiempo no se reintenta: se pasa al siguiente (ver callModel).
const FIRST_BYTE_MS = { bajo: 20_000, medio: 20_000, alto: 30_000, max: 45_000, ultra: 45_000 };
// Los motores de reserva deben ser rápidos: si tampoco empiezan en este tiempo, se sigue con el siguiente.
const FALLBACK_FIRST_BYTE_MS = 12_000;
const ATTEMPTS = 2;

class SlowEngine extends Error {}

async function callGemini(payload, apiKey, signal, firstByteMs) {
  for (let attempt = 1; ; attempt++) {
    const waiting = new AbortController();
    const timer = setTimeout(() => waiting.abort(), firstByteMs);
    try {
      const response = await fetch(GEMINI_URL, {
        method: 'POST',
        signal: AbortSignal.any([signal, waiting.signal]),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(payload),
      });
      if (response.status !== 503 || attempt === ATTEMPTS) return response;
      await response.body?.cancel();
    } catch (err) {
      if (signal.aborted) throw err;
      if (waiting.signal.aborted) throw new SlowEngine(`${payload.model} no empezó a responder en ${firstByteMs / 1000} s`);
      if (attempt === ATTEMPTS) throw err;
    } finally {
      clearTimeout(timer);
    }
    await sleep(800, undefined, { signal });
  }
}

/* ---------- Salud de los motores ---------- */

// Qué motores están sin cupo, caídos o lentos, y hasta cuándo no se vuelven a probar. Así, cuando un motor agota su
// cupo del día, las siguientes preguntas no pierden tiempo con él: van directas al siguiente.
const engineDown = new Map();
const isDown = (engine) => (engineDown.get(engine) ?? 0) > Date.now();
function markDown(engine, ms, why) {
  engineDown.set(engine, Date.now() + ms);
  console.error(`Motor ${engine} apartado ${Math.round(ms / 1000)} s: ${why}`);
}
// Cuánto pide el proveedor que se espere tras un 429 («retryDelay»: "32401s"). Como mucho 6 horas.
async function retryDelayOf(response) {
  try {
    const text = await response.text();
    const seconds = Number(text.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/)?.[1]);
    if (/PerDay/.test(text)) return Math.min(6 * 3600_000, Math.max(600_000, (seconds || 3600) * 1000));
    return Math.min(6 * 3600_000, Math.max(20_000, (seconds || 60) * 1000));
  } catch {
    return 60_000;
  }
}

// Motores rápidos que sirven de última reserva a cualquier modelo: mejor una respuesta un poco más sencilla que un error.
const LAST_RESORT = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite'];

// Llama al motor del modelo y, si está sin cupo (429), ya no existe (404), está caído (5xx) o no empieza a tiempo, prueba
// con sus sustitutos y, al final, con los motores rápidos de reserva. Devuelve la respuesta del primero que contesta.
async function callModel(model, effortId, messages, apiKey, signal) {
  const own = [model.gemini, ...model.fallbacks];
  const chain = [...own, ...LAST_RESORT.filter((engine) => !own.includes(engine))];
  // Si todos están apartados, se prueban igualmente (quizá ya se recuperaron).
  const usable = chain.filter((engine) => !isDown(engine));
  let response = null;
  let lastError = null;
  for (const [i, engine] of (usable.length ? usable : chain).entries()) {
    const reserve = !own.includes(engine);
    const effort = reserve ? MODELS.tenti.efforts[effortId] : model.efforts[effortId];
    try {
      response = await callGemini({ model: engine, stream: true, reasoning_effort: effort, messages }, apiKey, signal, i === 0 ? FIRST_BYTE_MS[effortId] : Math.min(FIRST_BYTE_MS[effortId], FALLBACK_FIRST_BYTE_MS));
    } catch (err) {
      if (signal.aborted) throw err;
      lastError = err;
      markDown(engine, err instanceof SlowEngine ? 5 * 60_000 : 60_000, err.message);
      continue;
    }
    if (response.ok) {
      if (i > 0) console.error(`${model.label}: responde ${engine} (reserva).`);
      return response;
    }
    if (response.status === 429) markDown(engine, await retryDelayOf(response), 'sin cupo (429)');
    else if (response.status === 404) markDown(engine, 24 * 3600_000, 'no existe (404)');
    else if (response.status >= 500) markDown(engine, 60_000, `error ${response.status}`);
    else return response; // 400 y similares: el problema es la petición, no el motor
  }
  if (response) return new Response(JSON.stringify({ error: 'sin motores' }), { status: response.status === 429 ? 429 : 503 });
  throw lastError ?? new Error('Ningún motor respondió');
}

// La respuesta al navegador es texto plano. Los avisos (en qué paso va, un error a mitad) viajan dentro,
// como JSON entre dos caracteres de control que el texto del modelo nunca lleva.
const FRAME = '\u001e';
const frame = (data) => `${FRAME}${JSON.stringify(data)}${FRAME}`;

async function* textStream(response) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      const data = line.startsWith('data:') ? line.slice(5).trim() : '';
      if (!data || data === '[DONE]') continue;
      const text = JSON.parse(data).choices?.[0]?.delta?.content?.replaceAll(FRAME, '');
      if (text) yield text;
    }
  }
}

const app = express();
app.use(express.json({ limit: '60mb' }));
app.use(express.static(path.join(ROOT, 'public')));
app.get('/vendor/marked.js', (_req, res) => res.sendFile(path.join(ROOT, 'node_modules/marked/lib/marked.esm.js')));
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const auth = await createAuth(process.env.QLEVER_DATA_DIR || path.join(ROOT, 'data'), {
  googleClientId: GOOGLE_CLIENT_ID,
  ...(process.env.GOOGLE_TOKENINFO_URL ? { googleTokenInfo: process.env.GOOGLE_TOKENINFO_URL } : {}),
});
app.use('/api/auth', auth.router);

/* ---------- Uso y planes ---------- */

// El uso se cuenta por cuenta, o por dirección IP si no hay sesión. Vive en memoria: se reinicia con el servidor.
// Detrás de un proxy (al desplegar), TRUST_PROXY=1 hace que req.ip sea la del visitante y no la del proxy.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
const usageByWho = new Map();

// Un plan de pago deja de valer cuando acaba su periodo (si se canceló), aunque todavía no se haya podido mirar Stripe.
function activePlan(user) {
  const plan = user?.plan ?? 'gratis';
  const endsAt = user?.subscription?.endsAt;
  return plan !== 'gratis' && endsAt && endsAt < Date.now() ? 'gratis' : plan;
}

function account(req, user = auth.currentUser(req)) {
  const key = user ? `u:${user.id}` : `ip:${req.ip}`;
  if (!usageByWho.has(key)) usageByWho.set(key, {});
  return { user, plan: activePlan(user), usage: usageByWho.get(key) };
}

// Antes de usar un plan de pago se vuelve a mirar en Stripe si hace rato que no se mira: puede haberse cancelado o
// dejado de pagar. Si ya hay una comprobación en marcha para esa cuenta, se espera a esa.
const syncing = new Map();
async function freshAccount(req) {
  const user = auth.currentUser(req);
  if (!user?.subscription || !STRIPE_KEY || Date.now() - (user.billingCheckedAt ?? 0) <= BILLING_RECHECK_MS) return account(req, user);
  if (!syncing.has(user.id)) {
    syncing.set(user.id, syncBilling(user)
      .catch((err) => console.error('No se pudo comprobar la suscripción:', err.message))
      .finally(() => syncing.delete(user.id)));
  }
  await syncing.get(user.id);
  return account(req);
}

// Cada archivo cuenta una vez al día, aunque vuelva a viajar con los mensajes siguientes de la misma conversación.
function newFiles(usage, messages, now) {
  usage.seenFiles ??= new Map();
  for (const [hash, at] of usage.seenFiles) if (at <= now - DAY_MS) usage.seenFiles.delete(hash);
  const fresh = new Set();
  for (const message of messages) {
    for (const a of message.attachments ?? []) {
      const hash = createHash('sha256').update(`${a.kind}\n${a.name}\n${a.dataUrl ?? ''}\n${a.text ?? ''}\n${(a.pages ?? []).join('\n')}`).digest('hex');
      if (!usage.seenFiles.has(hash)) fresh.add(hash);
    }
  }
  return [...fresh];
}

// El uso se apunta en el mismo instante en que se comprueba el límite, para que no se cuelen peticiones simultáneas, y
// se devuelve si al final no se entrega nada. Devuelve la función que lo devuelve (llamarla dos veces no hace nada).
function reserve(usage, entries, now, fileHashes = []) {
  for (const [meterId, amount] of entries) record(usage, meterId, amount, now);
  for (const hash of fileHashes) usage.seenFiles.set(hash, now);
  let refunded = false;
  return () => {
    if (refunded) return;
    refunded = true;
    for (const [meterId, amount] of entries) release(usage, meterId, amount, now);
    for (const hash of fileHashes) usage.seenFiles.delete(hash);
  };
}
const usageReport = ({ plan, usage }) => ({ plan, meters: snapshot(plan, usage) });
const overLimit = (res, who, problem) => res.status(429).json({ code: 'limit', plan: who.plan, problem });

/* ---------- Pagos: el plan solo cambia cuando Stripe confirma la suscripción ---------- */

const STRIPE_KEY = process.env.STRIPE_SECRET_KEY;
const STRIPE_API = process.env.STRIPE_API_BASE || 'https://api.stripe.com';
const BILLING_RECHECK_MS = 15 * 60 * 1000;
const BILLING_MIN_GAP_MS = 4000;

async function stripeGet(pathname, params = {}) {
  const res = await fetch(`${STRIPE_API}/v1/${pathname}?${new URLSearchParams(params)}`, {
    headers: { authorization: `Bearer ${STRIPE_KEY}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Stripe ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

// Se miran los últimos 100 pagos completados. Con muchos clientes, lo propio es un webhook de Stripe.
const stripe = {
  completedSessions: async () => (await stripeGet('checkout/sessions', { status: 'complete', limit: 100 })).data,
  subscription: (id) => stripeGet(`subscriptions/${encodeURIComponent(id)}`),
};

async function syncBilling(user) {
  const found = await resolveSubscription({ userId: user.id, subscriptionId: user.subscription?.id, studentTrialUsed: user.studentTrialUsed }, stripe);
  return auth.setBilling(user, found);
}

// Devuelve también la cuenta, para que la app vea los cambios hechos en Stripe (cambio de plan, cancelación…).
app.get('/api/usage', async (req, res) => {
  const who = await freshAccount(req);
  res.json({ ...usageReport(who), user: who.user ? auth.publicUser(who.user) : null });
});

app.post('/api/billing/sync', async (req, res) => {
  const user = auth.currentUser(req);
  if (!user) return res.status(401).json({ error: 'Inicia sesión para comprobar tu plan.' });
  if (!STRIPE_KEY) return res.status(503).json({ error: 'Los pagos todavía no están conectados en este servidor.' });
  if (Date.now() - (user.billingCheckedAt ?? 0) < BILLING_MIN_GAP_MS) return res.json({ user: auth.publicUser(user) });
  try {
    res.json({ user: await syncBilling(user) });
  } catch (err) {
    console.error('Error al comprobar el pago:', err.message);
    res.status(502).json({ error: 'No se pudo comprobar el pago ahora mismo. Inténtalo de nuevo en un momento.' });
  }
});
app.get('/vendor/purify.js', (_req, res) => res.sendFile(path.join(ROOT, 'node_modules/dompurify/dist/purify.es.mjs')));

app.get('/api/config', (_req, res) => {
  res.json({
    models: CATALOG,
    efforts: EFFORTS,
    payments: Boolean(STRIPE_KEY),
    search: searchEnabled(),
    googleClientId: GOOGLE_CLIENT_ID || null,
    imageHd: NANO_ON,
  });
});

app.post('/api/chat', async (req, res) => {
  const invalid = validateBody(req.body);
  if (invalid) return res.status(400).json({ error: invalid });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'El servidor no tiene configurada la clave de la API.' });

  const who = await freshAccount(req);
  const { effort } = req.body;
  // Cuanto más esfuerzo, más mensajes gasta cada respuesta (según el plan). null: el plan no incluye ese esfuerzo.
  const cost = effortCost(who.plan, effort);
  if (cost === null) return overLimit(res, who, { effort, effortLabel: getEffort(effort).label });
  const now = Date.now();
  const fileHashes = newFiles(who.usage, req.body.messages, now);
  const files = fileHashes.length;
  // Cada respuesta gasta de su modelo y de los límites diario y semanal (comunes a todos los modelos).
  const charges = chatCharges(req.body.model, cost);
  const short = exceededAny(who.plan, who.usage, charges, now);
  const problem = short ? { ...short, cost } : exceeded(who.plan, who.usage, 'files', files, now);
  if (problem) return overLimit(res, who, problem);
  // Si al final no se entrega ningún texto (fallo del proveedor, o la persona lo detiene antes), no se cobra.
  const refund = reserve(who.usage, [...charges, ['files', files]], now, fileHashes);
  let delivered = false;
  const deliver = (text) => {
    delivered = true;
    res.write(text);
  };

  const model = MODELS[req.body.model];
  // Las instrucciones personalizadas son una ventaja de los planes de pago.
  const custom = getPlan(who.plan).custom ? (req.body.instructions ?? '').trim() : '';
  const abort = new AbortController();
  res.on('close', () => {
    abort.abort();
    if (!delivered) refund();
  });

  try {
    // Búsqueda web (Tavily), solo si la persona la activa en el mensaje. Los resultados se pasan a la IA y sus fuentes se muestran al final.
    // 'auto': la app detectó una pregunta de actualidad; si la búsqueda falla, se responde sin avisar del fallo.
    const wantsWeb = (req.body.web === true || req.body.web === 'auto') && searchEnabled();
    let sources = [];
    if (wantsWeb) sources = await webSearch(searchQuery(req.body.messages), { signal: abort.signal });
    const web = wantsWeb && (req.body.web === true || sources?.length) ? searchContext(sources) : '';
    // La memoria (lo que la persona contó de sí en otros chats): null si está apagada o es incógnito.
    const memory = Array.isArray(req.body.memory) ? cleanMemory(req.body.memory) : null;
    const system = { role: 'system', content: [systemPrompt(model, { custom, mode: req.body.mode, effort, timeZone: req.body.timeZone, web: Boolean(web) && Boolean(sources?.length), memory }), web].filter(Boolean).join('\n\n') };
    const messages = [system, ...req.body.messages.map(toGeminiMessage)];
    const upstream = await callModel(model, effort, messages, apiKey, abort.signal);

    if (!upstream.ok) {
      console.error(`Gemini ${upstream.status}:`, (await upstream.text()).slice(0, 500));
      return res.status(502).json({ error: UPSTREAM_ERRORS[upstream.status] ?? GENERIC_ERROR });
    }

    res.setHeader('content-type', 'text/plain; charset=utf-8');
    res.setHeader('cache-control', 'no-cache');
    // Para que el aviso de cada paso llegue enseguida aunque haya un proxy intermedio que acumule.
    res.setHeader('x-accel-buffering', 'no');

    if (effort !== 'ultra') {
      for await (const text of textStream(upstream)) deliver(text);
      if (web) deliver(sourcesFooter(sources));
      return res.end();
    }

    // Esfuerzo Ultra, dos pasadas: primero prepara un borrador (no se enseña) y luego lo revisa y entrega la versión corregida.
    let draft = '';
    let told = 0;
    res.write(frame({ stage: 'draft' }));
    for await (const text of textStream(upstream)) {
      draft += text;
      if (draft.length - told >= 400) {
        told = draft.length;
        res.write(frame({ stage: 'draft', chars: told }));
      }
    }
    if (!draft.trim()) throw new Error('El borrador llegó vacío.');

    res.write(frame({ stage: 'review' }));
    let reviewed = 0;
    try {
      const review = await callModel(model, effort, [...messages, { role: 'assistant', content: draft }, { role: 'user', content: ULTRA_REVIEW }], apiKey, abort.signal);
      if (!review.ok) throw new Error(`la revisión respondió ${review.status}: ${(await review.text()).slice(0, 300)}`);
      for await (const text of textStream(review)) {
        reviewed += text.length;
        deliver(text);
      }
      if (!reviewed) throw new Error('la revisión llegó vacía');
    } catch (err) {
      if (abort.signal.aborted) return;
      console.error('Ultra: no se pudo revisar;', err.message);
      // Si la revisión falla antes de escribir nada, se entrega el borrador: es una respuesta completa.
      if (reviewed) throw err;
      deliver(draft);
    }
    if (web) deliver(sourcesFooter(sources));
    res.end();
  } catch (err) {
    if (abort.signal.aborted) return;
    console.error('Error en /api/chat:', err);
    const message = err.name === 'AbortError' || err instanceof SlowEngine ? 'Qlever tardó demasiado en responder. Inténtalo de nuevo.' : GENERIC_ERROR;
    // Con la respuesta ya empezada no se puede cambiar el código de estado: el error viaja como aviso dentro del texto.
    if (res.headersSent) res.end(frame({ error: 'La respuesta se cortó antes de terminar. Inténtalo de nuevo.' }));
    else res.status(502).json({ error: message });
  }
});

/* ---------- Imágenes: ilustraciones que el modelo dibuja como SVG ---------- */

// La dirección de arte (estilos, formatos, paletas e indicaciones) es la misma que usa la página: public/imageprompt.js.
const IMAGE_MODELS = {
  standard: [MODELS.tenti],
  high: [MODELS.urel, MODELS.tenti],
  max: [MODELS.orys, MODELS.urel, MODELS.tenti],
};
const BROKEN_IMAGE = 'Qlever no consiguió dibujar la imagen. Inténtalo con otra descripción.';

// Imágenes en alta definición: Nano Banana pinta la imagen (JPEG/PNG). Mejor modelo cuanto mejor es el plan; si la clave
// no tiene cupo para ninguno, se dibuja como siempre (SVG) y no se vuelve a intentar durante un rato.
// QLEVER_NANO_BANANA=off lo desactiva; QLEVER_NANO_BANANA_MODEL cambia el modelo de todos los planes.
const NANO_ON = process.env.QLEVER_NANO_BANANA !== 'off';
const NANO_ONE = process.env.QLEVER_NANO_BANANA_MODEL;
const NANO_MODELS = NANO_ONE ? { standard: [NANO_ONE], high: [NANO_ONE], max: [NANO_ONE] } : {
  standard: ['gemini-2.5-flash-image'],
  high: ['gemini-3.1-flash-image', 'gemini-2.5-flash-image'],
  max: ['gemini-3-pro-image', 'gemini-3.1-flash-image', 'gemini-2.5-flash-image'],
};
const IMAGES_URL = process.env.QLEVER_IMAGES_URL
  || (GEMINI_URL.endsWith('/chat/completions') ? GEMINI_URL.replace(/chat\/completions$/, 'images/generations') : `${new URL(GEMINI_URL).origin}/images`);
const NANO_PAUSE_MS = 10 * 60 * 1000;
const nanoPausedUntil = new Map(); // modelo → hasta cuándo no se intenta (sin cupo o no disponible)

const MIME_BY_START = { iVBOR: 'image/png', '/9j/': 'image/jpeg', UklGR: 'image/webp' };
function dataUrlOf(item) {
  if (typeof item?.b64_json === 'string' && item.b64_json.length > 100) {
    const mime = Object.entries(MIME_BY_START).find(([start]) => item.b64_json.startsWith(start))?.[1] ?? 'image/png';
    return `data:${mime};base64,${item.b64_json}`;
  }
  if (typeof item?.url === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(item.url)) return item.url;
  return null;
}

// Devuelve { image } (data URL) o null si no se pudo pintar (sin cupo, modelo no disponible, error): entonces se dibuja.
async function paintImage(request, quality, apiKey, signal) {
  if (!NANO_ON) return null;
  const prompt = paintPrompt(request);
  for (const model of NANO_MODELS[quality] ?? NANO_MODELS.standard) {
    if ((nanoPausedUntil.get(model) ?? 0) > Date.now()) continue;
    let res;
    try {
      res = await fetch(IMAGES_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, prompt, n: 1, response_format: 'b64_json' }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
      });
    } catch (err) {
      if (signal.aborted) throw err;
      console.error(`Nano Banana (${model}): sin respuesta.`, err.message);
      continue;
    }
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      console.error(`Nano Banana (${model}) respondió ${res.status}: ${detail}`);
      if ([400, 403, 404, 429].includes(res.status)) nanoPausedUntil.set(model, Date.now() + NANO_PAUSE_MS);
      continue;
    }
    const data = await res.json().catch(() => null);
    const image = dataUrlOf(data?.data?.[0]);
    if (image) return { image, model };
    console.error(`Nano Banana (${model}): la respuesta no traía imagen.`);
  }
  return null;
}
// Si el dibujo llega bien al servidor pero el navegador no puede pintarlo, el reintento no gasta otra imagen:
// cada imagen cobrada deja una contraseña de un solo uso para repetirla gratis (una por cuenta, la última).
const imageRetries = new WeakMap();

app.post('/api/image', async (req, res) => {
  const request = normalizeImageRequest(req.body);
  if (request.error) return res.status(400).json({ error: request.error });
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'El servidor no tiene configurada la clave de la API.' });
  const who = await freshAccount(req);
  // Editar, variaciones y animadas dependen del plan: no basta con ocultar los botones.
  const feature = planProblem(who.plan, request);
  if (feature) return overLimit(res, who, { feature, message: featureMessage(who.plan, feature) });
  const retryToken = typeof req.body.retryToken === 'string' ? req.body.retryToken : '';
  const free = Boolean(retryToken) && imageRetries.get(who.usage) === retryToken;
  const problem = free ? null : exceeded(who.plan, who.usage, 'images');
  if (problem) return overLimit(res, who, problem);

  // Se apunta ya (para que dos peticiones a la vez no se salten el límite) y se devuelve si no llega dibujo.
  const refund = free ? () => {} : reserve(who.usage, [['images', 1]], Date.now());
  let delivered = false;
  const abort = new AbortController();
  res.on('close', () => {
    abort.abort();
    if (!delivered) refund();
  });
  try {
    const quality = getPlan(who.plan).imageQuality;
    if (paintable(request)) {
      const painted = await paintImage(request, quality, apiKey, abort.signal);
      if (painted) {
        if (free) imageRetries.delete(who.usage);
        else imageRetries.set(who.usage, randomUUID());
        delivered = true;
        return res.json({ image: painted.image, hd: true, retryToken: free ? null : imageRetries.get(who.usage) });
      }
    }
    // Sin alta definición, una imagen pintada se edita volviendo a dibujarla con el cambio.
    if (request.sourceKind === 'raster') {
      Object.assign(request, { mode: 'create', prompt: `${request.prompt}. ${request.instruction}` });
      delete request.source;
      delete request.sourceKind;
    }
    const { system, user } = imageMessages(request, { retry: req.body.retry === true });
    // «Mejorar mi descripción» deja pensar un poco más al modelo antes de dibujar.
    const effort = request.enhance && request.mode !== 'edit' && request.mode !== 'animate' ? 'medio' : 'bajo';
    let upstream;
    // La calidad depende del plan. Si un modelo está sin cupo, se intenta con el siguiente.
    for (const model of IMAGE_MODELS[quality]) {
      upstream = await callModel(model, effort, [{ role: 'system', content: system }, { role: 'user', content: imageUserContent(request, user) }], apiKey, abort.signal);
      if (upstream.status !== 429 && upstream.status !== 404) break;
    }
    if (!upstream.ok) {
      refund();
      console.error(`Imagen ${upstream.status}:`, (await upstream.text()).slice(0, 500));
      return res.status(502).json({ error: UPSTREAM_ERRORS[upstream.status] ?? GENERIC_ERROR });
    }
    // Se pide en streaming para que el proveedor empiece a contestar enseguida, aunque el dibujo tarde.
    let text = '';
    for await (const piece of textStream(upstream)) text += piece;
    const svg = extractSvg(text);
    // Sin dibujo no se cobra: el navegador lo reintenta una vez.
    if (!svg) {
      refund();
      return res.status(502).json({ error: BROKEN_IMAGE, code: 'broken' });
    }
    if (free) imageRetries.delete(who.usage);
    else imageRetries.set(who.usage, randomUUID());
    delivered = true;
    res.json({ svg, retryToken: free ? null : imageRetries.get(who.usage) });
  } catch (err) {
    refund();
    if (abort.signal.aborted) return;
    console.error('Error en /api/image:', err);
    res.status(502).json({ error: GENERIC_ERROR });
  }
});

app.listen(PORT, () => console.log(`Qlever en http://localhost:${PORT}`));
