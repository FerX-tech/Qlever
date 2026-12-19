import * as backend from './backend.js';
import { getUser, openLogin, updateUser } from './account.js';
import { MODELS, getEffort } from './catalog.js';
import { BILLING, IMAGE_QUALITY, MODEL_WEIGHT, PLANS, firstPlanWith, formatPrice, formatReset, getPlan } from './plans.js';
import { $, closeModal, el, icon, notify, openModal, store, wireModal } from './ui.js';

const usageModal = $('usage-modal');
const plansModal = $('plans-modal');
const grid = $('plans-grid');
const checkout = $('checkout');

let report = { plan: 'gratis', meters: [] };
let onChange = () => {};

export const currentPlan = () => getPlan(report.plan);
export const limitOf = (meterId) => currentPlan().limits[meterId];
// Contador de un modelo, de las imágenes o de los archivos, según el último dato conocido.
export const meterOf = (meterId) => report.meters.find((meter) => meter.id === meterId);

const level = (percent) => (percent >= 100 ? 'full' : percent >= 80 ? 'high' : '');

function resetNote(meter) {
  if (meter.limit === null) return 'Sin límite en tu plan';
  if (!meter.used) return `Se renueva ${meter.every}`;
  return meter.percent >= 100 && meter.freesAt ? `Vuelve a tener hueco ${formatReset(meter.freesAt)}` : `Todo libre ${formatReset(meter.resetsAt)}`;
}

function meterRow(meter) {
  const row = el('div', 'meter');
  const head = el('div', 'meter-head');
  head.append(el('span', 'meter-label', meter.label));
  const bar = el('span', 'bar');
  const fill = el('i');
  bar.append(fill);

  if (meter.limit === 0) {
    row.classList.add('locked');
    const lock = el('span', 'meter-value');
    lock.append(icon('lock', 14), el('span', '', `Desde ${firstPlanWith(meter.id).name}`));
    head.append(lock);
    row.append(head, bar);
    return row;
  }
  head.append(el('span', 'meter-value', meter.limit === null ? 'Sin límite' : `${meter.percent} %`));
  fill.style.width = `${meter.limit === null ? 0 : meter.percent}%`;
  const state = level(meter.percent);
  if (state) row.classList.add(state);
  row.append(head, bar, el('small', 'meter-note', resetNote(meter)));
  return row;
}

// Anillo grande para los límites diario y semanal.
function ring(meter) {
  const box = el('div', `ring ${level(meter.percent)}`);
  const unlimited = meter.limit === null;
  box.style.setProperty('--p', unlimited ? 0 : meter.percent);
  const dial = el('div', 'ring-dial');
  dial.setAttribute('role', 'img');
  dial.setAttribute('aria-label', `${meter.label}: ${unlimited ? 'sin límite' : `${meter.percent} % usado`}`);
  dial.append(el('b', '', unlimited ? '∞' : `${meter.percent}%`), el('span', '', unlimited ? 'sin límite' : 'usado'));
  box.append(dial, el('strong', 'ring-label', meter.label), el('small', 'ring-hint', meter.hint), el('small', 'ring-note', resetNote(meter)));
  return box;
}

function section(title, rows, note) {
  const box = el('section', 'usage-section');
  const head = el('h3', '', title);
  box.append(head);
  if (note) box.append(el('p', 'usage-section-note', note));
  const list = el('div', 'usage-rows');
  list.append(...rows);
  box.append(list);
  return box;
}

const dayMonth = (at) => new Date(at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });

// Frase sobre el estado de la suscripción, o null si no hay nada que contar.
function subscriptionLine(user) {
  const sub = user?.subscription;
  if (!sub) return null;
  const plan = getPlan(user.plan);
  if (sub.status === 'past_due') return `No pudimos cobrar tu plan ${plan.name}. Revisa tu tarjeta en «Gestionar suscripción» para no perderlo.`;
  if (sub.endsAt) return `Tu plan ${plan.name} termina el ${dayMonth(sub.endsAt)} y no se renovará.`;
  if (sub.trialEnd) return `Estás probando ${plan.name} gratis hasta el ${dayMonth(sub.trialEnd)}. Después, ${paying(plan, sub)}.`;
  if (sub.renewsAt) return `Estás en el plan ${plan.name} (${paying(plan, sub)}). Se renueva el ${dayMonth(sub.renewsAt)}.`;
  return null;
}

// Lo que paga de verdad quien está suscrito: el importe y el periodo de su suscripción, que pueden ser de un precio anterior.
function paying(plan, sub) {
  const yearly = sub?.interval === 'year';
  return `${formatPrice(sub?.amount ?? (yearly ? plan.yearCents : plan.cents))} ${yearly ? 'al año' : 'al mes'}`;
}

function renderUsage() {
  const plan = currentPlan();
  $('usage-lead').textContent = plan.cents
    ? subscriptionLine(getUser()) ?? `Estás en el plan ${plan.name} (${paying(plan, getUser()?.subscription)}).`
    : 'Estás en el plan Gratis. Con un plan de pago tienes mucho más uso al día y a la semana, y los modelos más potentes.';
  $('usage-manage').hidden = !plan.cents;
  const weights = Object.entries(MODEL_WEIGHT).map(([id, w]) => `${MODELS.find((m) => m.id === id)?.label ?? id} ×${w}`).join(', ');
  $('usage-note').textContent = `Cada modelo gasta distinto de los límites diario y semanal: ${weights}. ${effortLine(plan)}.`;
  const by = (group) => report.meters.filter((meter) => meter.group === group);
  const rings = el('div', 'usage-rings');
  rings.append(...by('general').map(ring));
  $('usage-list').replaceChildren(
    rings,
    section('Todos los modelos', by('model').map(meterRow), 'Además, cada modelo tiene su propio límite semanal.'),
    section('Imágenes y archivos', by('extra').map(meterRow)),
  );
  $('usage-plans').textContent = plan.id === PLANS.at(-1).id ? 'Ver planes' : 'Mejorar plan';
}

// Tarjeta del panel lateral: el límite más apurado entre el diario, el semanal y el del modelo elegido.
function renderCard(modelId) {
  $('plan-card-name').textContent = `Plan ${currentPlan().name}`;
  const candidates = ['day', 'week', modelId].map((id) => report.meters.find((m) => m.id === id)).filter((m) => m && m.limit);
  const model = report.meters.find((m) => m.id === modelId);
  if (model?.limit === 0) {
    $('plan-card-count').textContent = `${model.short}: no incluido`;
    $('plan-card-bar').style.width = '0%';
    return;
  }
  const top = candidates.sort((x, y) => y.percent - x.percent)[0];
  if (!top) {
    $('plan-card-count').textContent = 'Sin límite';
    $('plan-card-bar').style.width = '0%';
    return;
  }
  const name = top.group === 'model' ? `${top.short} · semana` : top.short;
  $('plan-card-count').textContent = `${name} ${top.percent} %`;
  $('plan-card-bar').style.width = `${top.percent}%`;
  $('plan-card').dataset.level = level(top.percent);
}

let cardMeter = 'tenti';
export function showMeter(meterId) {
  cardMeter = meterId;
  renderCard(cardMeter);
}

export async function refresh() {
  try {
    report = await backend.usage();
  } catch {
    return; // sin conexión: se conserva el último dato
  }
  // La cuenta puede haber cambiado por fuera (un cambio de plan o una cancelación en Stripe).
  const user = getUser();
  if (report.user && user && report.user.id === user.id && signature(report.user) !== signature(user)) updateUser(report.user);
  renderCard(cardMeter);
  if (!usageModal.hidden) renderUsage();
  onChange();
}

export function openUsage() {
  renderUsage();
  openModal(usageModal);
  refresh();
}

/* ---------- Planes ---------- */

const list = (items) => new Intl.ListFormat('es', { type: 'conjunction' }).format(items);

// Cómo se cuenta el esfuerzo en cada plan, en una frase: «Alto sin gasto extra; Max gasta 2 mensajes y Ultra 3».
function effortLine({ effortCost }) {
  const included = Object.entries(effortCost).filter(([, cost]) => cost !== null).map(([id, cost]) => ({ label: getEffort(id).label, cost }));
  const free = included.filter((effort) => effort.cost === 1).map((effort) => effort.label);
  const extra = included.filter((effort) => effort.cost > 1).map((effort) => `${effort.label} ×${effort.cost}`);
  return [
    ...(free.length ? [`Esfuerzo ${list(free)} sin gasto extra`] : []),
    ...(extra.length ? [`${list(extra)}`] : []),
  ].join('; ');
}

function featureLines(plan) {
  const { limits, image } = plan;
  const base = getPlan('gratis').limits;
  const times = (id) => Math.round(limits[id] / base[id]);
  const model = (id, name) => ({
    text: limits[id] === 0 ? name : limits[id] === null ? `${name} · sin límite propio` : `${name} · con límite semanal`,
    on: limits[id] !== 0,
  });
  const usage = plan.id === 'gratis'
    ? [{ text: 'Límite diario y límite semanal', on: true }]
    : [{ text: `×${times('day')} de uso al día que en Gratis`, on: true }, { text: `×${times('week')} de uso a la semana que en Gratis`, on: true }];
  const decks = plan.savedDecks === null ? 'mazos guardados sin límite' : `${plan.savedDecks} mazos guardados`;
  return [
    ...usage,
    ...MODELS.map((m) => model(m.id, m.label)),
    { text: `${limits.images === null ? 'Imágenes sin límite' : `${limits.images} imágenes al día`} · ${IMAGE_QUALITY[plan.imageQuality]} · hasta ${image.side} px`, on: true },
    { text: image.animated ? 'Editar, variar y animar tus imágenes' : 'Editar imágenes y pedir variaciones', on: image.edit },
    { text: limits.files === null ? 'Archivos sin límite' : `${limits.files} archivos al día`, on: true },
    { text: `Tarjetas y tests de hasta ${plan.studyItems} preguntas · ${decks}`, on: true },
    { text: 'Esfuerzo Ultra: Qlever se revisa antes de responder', on: plan.effortCost.ultra !== null },
    { text: effortLine(plan), on: true },
    { text: 'Instrucciones personalizadas', on: plan.custom },
  ];
}

// Pago mensual o anual. El anual sale a diez meses: dos de regalo.
let period = 'month';
const yearly = () => period === 'year';
const perDay = (plan) => formatPrice(Math.round(yearly() ? plan.yearCents / 365 : plan.cents / 30));

function periodSwitch() {
  const box = el('div', 'period');
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', 'Forma de pago');
  box.style.setProperty('--i', yearly() ? 1 : 0);
  const option = (id, label, extra) => {
    const button = el('button', '', label);
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', String(period === id));
    if (extra) button.append(el('small', '', extra));
    button.addEventListener('click', () => {
      if (period === id) return;
      period = id;
      renderPlans();
    });
    return button;
  };
  box.append(option('month', 'Mensual'), option('year', 'Anual', `${BILLING.yearlyMonthsFree} meses gratis`));
  return box;
}

function planCard(plan) {
  const isCurrent = plan.id === report.plan;
  // Quien ya paga cambia de plan (o cancela) en Stripe, para no acabar con dos suscripciones; el descuento del
  // primer mes es solo para altas nuevas.
  const subscribed = currentPlan().cents > 0;
  const card = el('article', `plan${isCurrent ? ' current' : ''}${plan.id === 'pro' ? ' featured' : ''}`);
  card.append(el('h3', '', plan.name), el('p', 'plan-tagline', plan.tagline));
  const price = el('p', 'plan-price');
  if (!plan.cents) {
    price.append(el('b', '', '0 €'), el('span', '', ' siempre'));
    card.append(price, el('p', 'plan-offer', ' '), el('p', 'plan-day', ' '));
  } else {
    // En anual se enseña lo que sale cada mes, y debajo lo que se paga de una vez.
    const monthly = yearly() ? Math.floor(plan.yearCents / 12) : plan.cents;
    price.append(el('s', '', formatPrice(plan.wasCents)), el('b', '', formatPrice(monthly)), el('span', '', ' al mes'));
    const offer = yearly() ? `${formatPrice(plan.yearCents)} al año · ${BILLING.yearlyMonthsFree} meses gratis` : subscribed ? ' ' : `−${BILLING.firstMonthPercentOff} % el primer mes`;
    card.append(price, el('p', 'plan-offer', offer), el('p', 'plan-day', `Unos ${perDay(plan)} al día`));
  }

  const features = el('ul', 'plan-features');
  for (const line of featureLines(plan)) {
    const item = el('li', line.on ? '' : 'off');
    item.append(icon(line.on ? 'check' : 'close', 14));
    if (!line.on) item.append(el('span', 'sr-only', 'No incluido: '));
    item.append(el('span', '', line.text));
    features.append(item);
  }
  card.append(features);

  const label = isCurrent ? 'Tu plan actual' : !plan.cents ? 'Cancelar suscripción' : subscribed ? `Cambiar a ${plan.name}` : `Elegir ${plan.name}`;
  const button = el('button', isCurrent || !plan.cents ? 'plan-btn' : 'plan-btn primary-btn', label);
  button.type = 'button';
  button.disabled = isCurrent;
  button.addEventListener('click', () => (subscribed ? manage(plan) : choose(plan)));
  card.append(button);
  return card;
}

function renderPlans() {
  waiting = null;
  $('plans-title').textContent = 'Elige tu plan';
  $('plans-lead').textContent = currentPlan().cents > 0
    ? 'Cambia de plan o cancela cuando quieras: se hace en Stripe y solo pagas la diferencia.'
    : yearly()
      ? `Paga un año y llévate ${BILLING.yearlyMonthsFree} meses gratis. Precios nuevos, más bajos.`
      : `Precios nuevos, más bajos, y −${BILLING.firstMonthPercentOff} % el primer mes. Sin permanencia: cancela cuando quieras.`;
  const parts = [periodSwitch(), ...PLANS.map(planCard)];
  if (report.plan === 'gratis' && !getUser()?.studentTrialUsed) parts.push(studentBanner());
  if (report.plan === 'gratis' && getUser()) parts.push(restoreRow());
  grid.replaceChildren(...parts);
  grid.hidden = false;
  checkout.hidden = true;
}

// Para quien pagó y cerró la pestaña antes de volver: comprueba el plan sin pasar otra vez por el pago.
function restoreRow() {
  const row = el('div', 'restore');
  const status = el('p', 'confirm-status');
  status.setAttribute('role', 'status');
  const button = el('button', 'link-btn', '¿Ya has pagado? Comprobar mi plan');
  button.type = 'button';
  button.addEventListener('click', () => checkPayment({ status, button, unchanged: () => 'No hay ninguna suscripción activa a nombre de esta cuenta.' }));
  row.append(button, status);
  return row;
}

function studentBanner() {
  const { trialDays, planId } = BILLING.student;
  const banner = el('aside', 'student');
  const text = el('div', 'student-text');
  text.append(el('b', '', `¿Eres estudiante? Prueba ${getPlan(planId).name} gratis ${trialDays} días`), el('span', '', 'Sin pagar nada hoy. Cancela antes de que termine la prueba y no se te cobra.'));
  const button = el('button', 'plan-btn', 'Empezar prueba');
  button.type = 'button';
  button.addEventListener('click', chooseStudent);
  banner.append(el('span', 'student-badge', '🎓'), text, button);
  return banner;
}

/* ---------- Pago: el plan se activa cuando Stripe confirma la suscripción ---------- */

// Mientras se espera un pago, se guarda dónde avisar: al volver a la pestaña se comprueba solo.
let waiting = null;

async function checkPayment({ status, button, unchanged }) {
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = 'Comprobando con Stripe…';
  status.classList.remove('bad');
  try {
    const before = report.plan;
    const user = await backend.billing.sync();
    updateUser(user);
    await refresh();
    if (user.plan !== before) {
      waiting = null;
      closeModal(plansModal);
      notify(user.plan === 'gratis' ? 'Tu suscripción ha terminado: has vuelto al plan Gratis.' : subscriptionLine(user)?.replace(/^Estás en el plan/, 'Activado el plan') ?? `Plan ${getPlan(user.plan).name} activado.`);
      return;
    }
    status.textContent = unchanged(user);
  } catch (err) {
    status.textContent = err.message;
    status.classList.add('bad');
  } finally {
    button.disabled = false;
  }
}

function recheckOnReturn() {
  if (document.visibilityState !== 'visible') return;
  if (waiting && !plansModal.hidden) checkPayment(waiting);
  else syncPending();
}

/* ---------- Pagos a medias: quien abrió Stripe y cerró la ventana de planes ---------- */

// Al abrir un enlace de pago o de la suscripción se apunta (48 h). Mientras tanto, al volver a Qlever se pregunta a
// Stripe sin que la persona tenga que hacer nada, como mucho cada dos minutos.
const PENDING_MS = 48 * 3600e3;
const pendingKey = (user) => `pago.${user.id}`;
const signature = (user) => [user.plan, user.subscription?.endsAt, user.subscription?.renewsAt, user.subscription?.id].join('|');
let lastPendingCheck = 0;

function markPending() {
  const user = getUser();
  if (user) store.set(pendingKey(user), String(Date.now()));
}

async function syncPending(force = false) {
  const user = getUser();
  if (!user || (!force && Date.now() - lastPendingCheck < 120e3)) return false;
  const since = Number(store.get(pendingKey(user)));
  if (!since) return false;
  if (Date.now() - since > PENDING_MS) {
    store.remove(pendingKey(user));
    return false;
  }
  lastPendingCheck = Date.now();
  try {
    const fresh = await backend.billing.sync();
    if (getUser()?.id !== user.id || signature(fresh) === signature(user)) return false;
    store.remove(pendingKey(user));
    updateUser(fresh);
    await refresh();
    notify(fresh.plan === 'gratis' ? 'Tu suscripción ha terminado: has vuelto al plan Gratis.' : subscriptionLine(fresh)?.replace(/^Estás en el plan/, 'Activado el plan') ?? `Plan ${getPlan(fresh.plan).name} activado.`);
    return true;
  } catch {
    return false; // sin conexión o sin pagos en esta vista: se volverá a mirar
  }
}

// Antes de mandar a pagar, por si el pago anterior ya entró.
async function alreadyPaid() {
  if (!(await syncPending(true)) || currentPlan().cents === 0) return false;
  closeModal(plansModal);
  return true;
}

function payLink(url, user, label, withPromo) {
  const query = new URLSearchParams({ prefilled_email: user.email, client_reference_id: user.id });
  if (withPromo) query.set('prefilled_promo_code', BILLING.promoCode);
  const link = el('a', 'primary-btn pay-link');
  link.dataset.href = `${url}?${query}`;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.append(el('span', '', label), icon('external', 16));
  link.addEventListener('click', markPending);
  return link;
}

// Bloque «ya he pagado»: comprueba el pago a mano y deja lista la comprobación automática.
function confirmBlock(link, buttonLabel, hint, unchanged) {
  const box = el('div', 'confirm-box');
  const status = el('p', 'confirm-status');
  status.setAttribute('role', 'status');
  const button = el('button', 'plan-btn', buttonLabel);
  button.type = 'button';
  const check = { status, button, unchanged };
  button.addEventListener('click', () => checkPayment(check));
  link.addEventListener('click', () => {
    waiting = check;
    status.textContent = 'Te esperamos aquí. Cuando termines en Stripe, vuelve a esta pestaña.';
  });
  box.append(el('p', 'confirm-hint', hint), button, status);
  return box;
}

function backButton() {
  const back = el('button', 'link-btn', '← Ver todos los planes');
  back.type = 'button';
  back.addEventListener('click', renderPlans);
  return back;
}

function showStep(title, lead, parts) {
  $('plans-title').textContent = title;
  $('plans-lead').textContent = lead;
  checkout.replaceChildren(...parts, backButton());
  grid.hidden = true;
  checkout.hidden = false;
  plansModal.querySelector('.modal-card').scrollTop = 0;
}

const NOT_YET = () => 'Todavía no vemos tu pago. Si acabas de pagar, espera unos segundos y vuelve a intentarlo.';

function requireUser() {
  const user = getUser();
  if (user) return user;
  closeModal(plansModal);
  notify('Inicia sesión o crea tu cuenta para elegir un plan.');
  openLogin();
  return null;
}

// Si esta vista no puede comprobar pagos, no se manda a nadie a pagar.
let payable = Promise.resolve(false);
async function canPay() {
  if (await payable) return true;
  showStep('Pagos no disponibles aquí', 'Esta vista de Qlever todavía no puede comprobar pagos, así que no te pedimos que pagues. Mientras tanto puedes seguir usando el plan Gratis.', []);
  return false;
}

async function choose(plan) {
  const user = requireUser();
  if (!user || !(await canPay()) || (await alreadyPaid())) return;
  // El descuento del primer mes es solo para el pago mensual: el anual ya lleva sus meses gratis.
  const link = payLink(yearly() ? plan.yearlyCheckoutUrl : plan.checkoutUrl, user, 'Pagar de forma segura con Stripe', !yearly());
  link.href = link.dataset.href;
  showStep(
    `Qlever ${plan.name}`,
    yearly()
      ? `${formatPrice(plan.yearCents)} al año (sale a ${formatPrice(Math.floor(plan.yearCents / 12))} al mes): ${BILLING.yearlyMonthsFree} meses gratis frente al pago mensual.`
      : `${formatPrice(plan.cents)} al mes · −${BILLING.firstMonthPercentOff} % el primer mes con el código ${BILLING.promoCode}, que ya va aplicado.`,
    [link, confirmBlock(link, 'Ya he pagado · Activar mi plan', `Tu plan ${plan.name} se activa en cuanto Stripe confirma el pago.`, NOT_YET)],
  );
}

async function chooseStudent() {
  const user = requireUser();
  if (!user || !(await canPay()) || (await alreadyPaid())) return;
  const { trialDays, planId, checkoutUrl } = BILLING.student;
  const plan = getPlan(planId);
  const link = payLink(checkoutUrl, user, `Empezar mis ${trialDays} días gratis`, false);
  link.setAttribute('aria-disabled', 'true');

  const agree = el('label', 'agree');
  const box = el('input');
  box.type = 'checkbox';
  agree.append(box, el('span', '', 'Confirmo que soy estudiante.'));
  box.addEventListener('change', () => {
    link.setAttribute('aria-disabled', String(!box.checked));
    if (box.checked) link.href = link.dataset.href;
    else link.removeAttribute('href');
  });

  showStep(
    `${plan.name} para estudiantes`,
    `${trialDays} días de ${plan.name} gratis. Stripe te pide una tarjeta, pero hoy no se cobra nada. Después son ${formatPrice(plan.cents)} al mes; si cancelas antes, no pagas. Una prueba por cuenta.`,
    [agree, link, confirmBlock(link, 'Ya he terminado · Activar mi prueba', 'La prueba empieza en cuanto Stripe confirma el alta.', NOT_YET)],
  );
}

// Cambiar de plan o cancelar, para quien ya tiene una suscripción: se hace en la página de cliente de Stripe.
function manage(plan) {
  const user = requireUser();
  if (!user) return;
  const link = el('a', 'primary-btn pay-link');
  link.href = BILLING.portalUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.append(el('span', '', 'Abrir mi suscripción en Stripe'), icon('external', 16));
  link.addEventListener('click', markPending);
  const leaving = !plan.cents;
  showStep(
    leaving ? 'Cancelar suscripción' : `Cambiar a ${plan.name}`,
    leaving
      ? 'En Stripe puedes cancelar tu suscripción. Conservas tu plan hasta el final del periodo que ya has pagado y luego pasas a Gratis.'
      : `En Stripe puedes pasar tu suscripción a ${plan.name} (${formatPrice(plan.cents)} al mes o ${formatPrice(plan.yearCents)} al año); solo pagas la diferencia. Entra con el correo que usaste al pagar.`,
    [link, confirmBlock(link, 'Ya lo he hecho · Actualizar mi plan', 'Stripe te envía un enlace de acceso a tu correo.', (u) => subscriptionLine(u) ?? 'Tu plan sigue igual.')],
  );
}

export function openPlans() {
  closeModal(usageModal);
  renderPlans();
  openModal(plansModal);
}

export function initBilling(callback) {
  onChange = callback;
  wireModal(usageModal);
  wireModal(plansModal, () => { waiting = null; });
  $('usage').addEventListener('click', openUsage);
  $('plan-card').addEventListener('click', openUsage);
  $('usage-plans').addEventListener('click', openPlans);
  $('usage-manage').href = BILLING.portalUrl;
  payable = backend.billing.available().catch(() => false);
  document.addEventListener('visibilitychange', recheckOnReturn);
  window.addEventListener('focus', recheckOnReturn);
  renderCard(cardMeter);
  payable.then((ok) => ok && syncPending());
}
