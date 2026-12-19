// Planes y límites de Qlever. Lo usan la página y el servidor, así que aquí no hay nada del navegador.

const HOURS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOURS;
export const WEEK_MS = 7 * DAY_MS;

// Cuánto gasta cada modelo de los límites diario y semanal (comunes a todos los modelos): un mensaje con Orys pesa
// como ocho con Tenti. El esfuerzo multiplica encima (effortCost).
export const MODEL_WEIGHT = { tenti: 1, kale: 2, urel: 4, orys: 8 };

// `group`: 'general' (diario y semanal, todos los modelos), 'model' (el límite semanal propio de cada modelo) y
// 'extra' (imágenes y archivos). La persona ve el uso en porcentaje.
export const METERS = [
  { id: 'day', label: 'Límite diario', short: 'Hoy', group: 'general', windowMs: DAY_MS, every: 'cada día', hint: 'Todos los modelos · últimas 24 horas' },
  { id: 'week', label: 'Límite semanal', short: 'Semana', group: 'general', windowMs: WEEK_MS, every: 'cada semana', hint: 'Todos los modelos · últimos 7 días' },
  { id: 'tenti', label: 'Tenti 1.0', short: 'Tenti', group: 'model', windowMs: WEEK_MS, every: 'cada semana' },
  { id: 'kale', label: 'Kale 1.0', short: 'Kale', group: 'model', windowMs: WEEK_MS, every: 'cada semana' },
  { id: 'urel', label: 'Urel 1.0', short: 'Urel', group: 'model', windowMs: WEEK_MS, every: 'cada semana' },
  { id: 'orys', label: 'Orys', short: 'Orys', group: 'model', windowMs: WEEK_MS, every: 'cada semana' },
  { id: 'images', label: 'Imágenes creadas', short: 'Imágenes', group: 'extra', windowMs: DAY_MS, every: 'al día' },
  { id: 'files', label: 'Archivos adjuntos', short: 'Archivos', group: 'extra', windowMs: DAY_MS, every: 'al día' },
];

// Límite 0: no incluido en el plan. Límite null: sin límite. `day` y `week` van en unidades (mensaje × peso del modelo ×
// esfuerzo); los de cada modelo, en mensajes de ese modelo × esfuerzo.
// `cents`: precio al mes. `yearCents`: precio de un año entero (dos meses gratis). `wasCents`: precio anterior, para enseñar la rebaja.
// `custom`: permite instrucciones personalizadas. `imageQuality`: quién dibuja las imágenes.
// `effortCost`: cuánto multiplica el gasto el esfuerzo Alto, Max o Ultra (null: ese esfuerzo no está incluido).
// `studyItems`: tamaño máximo de tarjetas y tests. `savedDecks`: mazos que se pueden guardar en el centro de estudio (null: sin límite).
// `image`: ventajas al crear imágenes. `side`: lado máximo en píxeles al descargar; `edit`: editar y pedir variaciones; `animated`: imágenes animadas.
export const PLANS = [
  {
    id: 'gratis',
    name: 'Gratis',
    cents: 0,
    tagline: 'Para probar Qlever',
    limits: { day: 60, week: 250, tenti: 200, kale: 80, urel: 0, orys: 0, images: 8, files: 15 },
    custom: false,
    imageQuality: 'standard',
    image: { side: 1024, edit: false, animated: false },
    effortCost: { alto: 2, max: 3, ultra: null },
    studyItems: 6,
    savedDecks: 3,
  },
  {
    id: 'plus',
    name: 'Plus',
    cents: 299,
    yearCents: 2990,
    wasCents: 399,
    tagline: 'El gran salto: Urel, Orys y Qlever a tu manera',
    limits: { day: 300, week: 1500, tenti: null, kale: 500, urel: 150, orys: 40, images: 60, files: 100 },
    custom: true,
    imageQuality: 'high',
    image: { side: 2048, edit: true, animated: false },
    effortCost: { alto: 2, max: 3, ultra: 5 },
    studyItems: 15,
    savedDecks: 30,
    // Todos los precios de Stripe que dan este plan: los actuales (mensual y anual) y los de versiones anteriores.
    priceIds: ['price_1UjNXnK94SgFTNALmtqKFN6C', 'price_1UjNXrK94SgFTNALw147y2Xo', 'price_1UjLtzK94SgFTNALQ893gmgz'],
    checkoutUrl: 'https://buy.stripe.com/test_aFacN6c3EeYN0SOdxf0co07',
    yearlyCheckoutUrl: 'https://buy.stripe.com/test_cNi4gA4Bc7wleJE8cV0co0a',
  },
  {
    id: 'pro',
    name: 'Pro',
    cents: 899,
    yearCents: 8990,
    wasCents: 1199,
    tagline: 'Para trabajar y estudiar en serio',
    limits: { day: 1500, week: 7500, tenti: null, kale: null, urel: 800, orys: 300, images: 300, files: 500 },
    custom: true,
    imageQuality: 'max',
    image: { side: 4096, edit: true, animated: true },
    effortCost: { alto: 1, max: 2, ultra: 3 },
    studyItems: 25,
    savedDecks: 150,
    priceIds: ['price_1UjNXvK94SgFTNALZCCHQxZi', 'price_1UjNXzK94SgFTNAL56MJq9GG', 'price_1UjLu3K94SgFTNALJIK5fcvf'],
    checkoutUrl: 'https://buy.stripe.com/test_eVq14o7No4k94503WF0co08',
    yearlyCheckoutUrl: 'https://buy.stripe.com/test_5kQ4gA7No2c1fNIfFn0co0b',
  },
  {
    id: 'ultra',
    name: 'Ultra',
    cents: 1999,
    yearCents: 19990,
    wasCents: 2899,
    tagline: 'Casi todo sin límite',
    limits: { day: 6000, week: 30000, tenti: null, kale: null, urel: null, orys: 2000, images: 1000, files: null },
    custom: true,
    imageQuality: 'max',
    image: { side: 4096, edit: true, animated: true },
    effortCost: { alto: 1, max: 1, ultra: 2 },
    studyItems: 40,
    savedDecks: null,
    priceIds: ['price_1UjNYBK94SgFTNALd593zNx0', 'price_1UjNYEK94SgFTNALYFwxpKkA', 'price_1UjLu6K94SgFTNALsEixk4LA'],
    checkoutUrl: 'https://buy.stripe.com/test_7sY00kebMg2R4508cV0co09',
    yearlyCheckoutUrl: 'https://buy.stripe.com/test_9B6fZi4BceYN1WSfFn0co0c',
  },
];

export const IMAGE_QUALITY = { standard: 'calidad estándar', high: 'alta calidad', max: 'máxima calidad' };
export const MAX_CUSTOM_CHARS = 1500;

// Pagos con Stripe. Un plan solo se activa cuando Stripe confirma la suscripción.
export const BILLING = {
  promoCode: 'PRIMERMES',
  firstMonthPercentOff: 50,
  yearlyMonthsFree: 2,
  // Página de Stripe donde cada cliente cambia de plan, de tarjeta o cancela.
  portalUrl: 'https://billing.stripe.com/p/login/test_00w28sd7IdUJ6d8eBj0co00',
  student: {
    planId: 'pro',
    trialDays: 7,
    // Enlaces con los que se ha dado la prueba (el actual y los anteriores): quien usó uno ya no puede repetirla.
    paymentLinkIds: ['plink_1UjNcYK94SgFTNALmutI3yPa', 'plink_1UjLuQK94SgFTNALw9W8uneb'],
    checkoutUrl: 'https://buy.stripe.com/test_eVqfZi7No5od4508cV0co0d',
  },
};

export const getPlan = (id) => PLANS.find((plan) => plan.id === id) ?? PLANS[0];
export const getMeter = (id) => METERS.find((meter) => meter.id === id);
// Mensajes que gasta una respuesta según el esfuerzo elegido: cuanto más piensa, más cuesta. null: el plan no incluye ese esfuerzo.
export function effortCost(planId, effortId) {
  const cost = getPlan(planId).effortCost[effortId];
  return cost === undefined ? 1 : cost;
}
// Primer plan que incluye un esfuerzo, para decir «disponible desde Plus».
export const firstPlanWithEffort = (effortId) => PLANS.find((plan) => plan.effortCost[effortId] !== null);

export function formatPrice(cents) {
  return `${(cents / 100).toFixed(2).replace('.', ',')} €`;
}

// Primer plan que incluye un contador, para decir «disponible desde Plus».
export const firstPlanWith = (meterId) => PLANS.find((plan) => plan.limits[meterId] !== 0);

// `state` guarda, por contador, cada uso como [momento, cantidad]: { day: [[ms, 2], …] }. Los datos antiguos (solo
// el momento) cuentan como cantidad 1.
function recent(state, meter, now) {
  return (state[meter.id] ?? [])
    .map((entry) => (Array.isArray(entry) ? entry : [entry, 1]))
    .filter(([at]) => at > now - meter.windowMs)
    .sort((x, y) => x[0] - y[0]);
}
const total = (entries) => entries.reduce((sum, [, amount]) => sum + amount, 0);

export const percentOf = (used, limit) => (limit ? Math.min(100, Math.round((used / limit) * 100)) : 0);

export function snapshot(planId, state, now = Date.now()) {
  const plan = getPlan(planId);
  return METERS.map((meter) => {
    const entries = recent(state, meter, now);
    const used = total(entries);
    const limit = plan.limits[meter.id];
    return {
      id: meter.id,
      label: meter.label,
      short: meter.short,
      group: meter.group,
      hint: meter.hint ?? '',
      every: meter.every,
      limit,
      used,
      percent: limit === null || limit === 0 ? 0 : percentOf(used, limit),
      // Cuándo se habrá liberado todo lo gastado (los usos caducan uno a uno al cumplir su plazo).
      resetsAt: entries.length ? entries.at(-1)[0] + meter.windowMs : null,
      // Cuándo empieza a liberarse (caduca el uso más antiguo).
      freesAt: entries.length ? entries[0][0] + meter.windowMs : null,
    };
  });
}

// Devuelve null si cabe; si no, por qué no: { meter, limit, resetsAt, left, percent }.
export function exceeded(planId, state, meterId, amount = 1, now = Date.now()) {
  if (amount <= 0) return null;
  const meter = getMeter(meterId);
  const limit = getPlan(planId).limits[meterId];
  if (limit === null || limit === undefined) return null;
  const entries = recent(state, meter, now);
  const used = total(entries);
  if (used + amount <= limit) return null;
  // Momento en que habrá caducado lo suficiente para que quepa `amount`.
  let needed = used + amount - limit;
  let resetsAt = null;
  if (limit > 0 && amount <= limit) {
    for (const [at, value] of entries) {
      needed -= value;
      if (needed <= 0) {
        resetsAt = at + meter.windowMs;
        break;
      }
    }
  }
  return { meter: meterId, limit, resetsAt, left: Math.max(0, limit - used), percent: percentOf(used, limit) };
}

// Lo que gasta una respuesta del chat: su modelo, y los límites diario y semanal de todos los modelos.
export function chatCharges(modelId, cost) {
  const units = cost * (MODEL_WEIGHT[modelId] ?? 1);
  return [[modelId, cost], ['day', units], ['week', units]];
}

// El primer límite de la lista que no deja pasar, o null.
export function exceededAny(planId, state, charges, now = Date.now()) {
  for (const [meterId, amount] of charges) {
    const problem = exceeded(planId, state, meterId, amount, now);
    if (problem) return problem;
  }
  return null;
}

export function record(state, meterId, amount = 1, now = Date.now()) {
  if (amount <= 0) return;
  const meter = getMeter(meterId);
  state[meterId] = [...recent(state, meter, now), [now, amount]];
}

// Devuelve un uso apuntado con record() en el instante `at` (por ejemplo, si al final la respuesta no llegó).
export function release(state, meterId, amount, at) {
  const entries = state[meterId] ?? [];
  const index = entries.findLastIndex((entry) => (Array.isArray(entry) ? entry[0] === at && entry[1] === amount : entry === at));
  if (index >= 0) entries.splice(index, 1);
}

export function limitMessage(planId, problem) {
  const plan = getPlan(planId);
  // El esfuerzo elegido no está incluido en el plan.
  if (problem.effort) return `El esfuerzo ${problem.effortLabel ?? problem.effort} no está incluido en tu plan ${plan.name}. Está disponible desde el plan ${firstPlanWithEffort(problem.effort).name}.`;
  const meter = getMeter(problem.meter);
  const what = meter.group === 'general' ? `tu ${meter.label.toLowerCase()}` : meter.group === 'model' ? `tu límite semanal de ${meter.label}` : `tu límite de ${meter.label.toLowerCase()}`;
  if (problem.limit === 0) return `Tu plan ${plan.name} no incluye ${meter.group === 'model' ? meter.label : meter.label.toLowerCase()}. Está disponible desde el plan ${firstPlanWith(problem.meter).name}.`;
  const when = problem.resetsAt ? ` Vuelve a tener hueco ${formatReset(problem.resetsAt)}.` : '';
  // `cost`: lo que gastaba este mensaje por su esfuerzo. Si aún queda algo, quizá baste con bajar el esfuerzo o cambiar de modelo.
  if (problem.left > 0 && (problem.cost > 1 || meter.group === 'general')) {
    return `Has usado el ${problem.percent} % de ${what} y esta respuesta no cabe en lo que queda. Baja el esfuerzo o elige un modelo más ligero, como Tenti.${when}`;
  }
  return `Has llegado al 100 % de ${what} en el plan ${plan.name}.${when || ' Mejora tu plan para tener más.'}`;
}

export function formatReset(resetsAt, now = Date.now()) {
  const at = new Date(resetsAt);
  const time = at.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  const minutes = Math.ceil((resetsAt - now) / 60000);
  if (minutes < 60) return `en ${Math.max(1, minutes)} min`;
  const days = Math.round((new Date(at.toDateString()) - new Date(new Date(now).toDateString())) / DAY_MS);
  if (days === 0) return `hoy a las ${time}`;
  if (days === 1) return `mañana a las ${time}`;
  return `el ${at.toLocaleDateString('es-ES', { weekday: 'long' })} a las ${time}`;
}
