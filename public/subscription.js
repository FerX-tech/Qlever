// Decide qué plan tiene una cuenta a partir de lo que dice Stripe. Lo usan el servidor y la página.
import { BILLING, PLANS } from './plans.js';

// `past_due`: Stripe sigue reintentando el cobro; se mantiene el plan mientras tanto (salvo justo al acabar una prueba).
const ACTIVE = new Set(['active', 'trialing', 'past_due']);
const MAX_CANDIDATES = 5;

const paidPlan = (id) => PLANS.find((plan) => plan.id === id && plan.cents > 0)?.id ?? null;
const planForPrice = (priceId) => PLANS.find((plan) => plan.priceIds?.includes(priceId))?.id ?? null;
const ms = (seconds) => (seconds ? seconds * 1000 : null);

function describe(sub) {
  const item = sub.items?.data?.[0];
  const ending = sub.cancel_at_period_end || sub.cancel_at;
  return {
    id: sub.id,
    status: sub.status,
    // 'month' o 'year': cada cuánto se cobra.
    interval: item?.price?.recurring?.interval ?? 'month',
    // Lo que se cobra en cada periodo, en céntimos (puede ser un precio anterior al actual).
    amount: item?.price?.unit_amount ?? null,
    trialEnd: sub.status === 'trialing' ? ms(sub.trial_end) : null,
    renewsAt: ending ? null : ms(item?.current_period_end ?? sub.current_period_end),
    endsAt: ending ? ms(sub.cancel_at ?? item?.current_period_end ?? sub.current_period_end) : null,
  };
}

// `stripe` es quien habla con Stripe: { completedSessions(): [...], subscription(id): {...} | null }.
// Los pagos se reconocen porque el enlace de pago lleva el id de la cuenta en client_reference_id.
export async function resolveSubscription({ userId, subscriptionId, studentTrialUsed = false }, stripe) {
  const sessions = (await stripe.completedSessions()).filter((s) => s.client_reference_id === userId && s.subscription);
  const student = sessions.filter((s) => BILLING.student.paymentLinkIds.includes(s.payment_link));
  const usedTrial = studentTrialUsed || student.length > 0;
  // Una sola prueba de estudiante por cuenta: solo vale la primera suscripción que salió de ese enlace.
  const studentIds = new Set(student.map((s) => s.subscription));
  const firstTrial = [...student].sort((a, b) => (a.created ?? 0) - (b.created ?? 0))[0]?.subscription;
  const ids = [...new Set([...sessions.map((s) => s.subscription), subscriptionId].filter(Boolean))].slice(0, MAX_CANDIDATES);

  for (const id of ids) {
    const sub = await stripe.subscription(id);
    if (!sub || !ACTIVE.has(sub.status)) continue;
    if (sub.status === 'trialing' && studentIds.has(sub.id) && sub.id !== firstTrial && sub.id !== subscriptionId) continue;
    // Si falla el primer cobro después de la prueba, el plan no se mantiene mientras Stripe reintenta.
    const periodStart = sub.items?.data?.[0]?.current_period_start ?? sub.current_period_start;
    if (sub.status === 'past_due' && sub.trial_end && periodStart && periodStart <= sub.trial_end) continue;
    // El precio manda (cambia si el cliente cambia de plan en Stripe); la etiqueta del enlace es el respaldo.
    const plan = planForPrice(sub.items?.data?.[0]?.price?.id) ?? paidPlan(sub.metadata?.qlever_plan);
    if (plan) return { plan, studentTrialUsed: usedTrial, subscription: describe(sub) };
  }
  return { plan: 'gratis', studentTrialUsed: usedTrial, subscription: null };
}
