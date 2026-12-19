import { getUser } from './account.js';
import { currentPlan, openPlans } from './billing.js';
import { MAX_CUSTOM_CHARS, PLANS } from './plans.js';
import { $, el, notify, openModal, store, wireModal } from './ui.js';

// Instrucciones personalizadas: cómo quiere cada persona que le responda Qlever. Se guardan por cuenta en este dispositivo.
const IDEAS = [
  ['Respuestas cortas', 'Responde de forma breve y directa.'],
  ['Paso a paso', 'Explícame las cosas paso a paso.'],
  ['Con ejemplos', 'Pon siempre un ejemplo sencillo.'],
  ['Tono cercano', 'Háblame de tú y con un tono cercano.'],
];

const modal = $('custom-modal');
const field = $('custom-text');
const counter = $('custom-count');
const save = $('custom-save');
let close = () => {};

const key = () => `custom:${getUser()?.id ?? 'anon'}`;
const saved = () => store.get(key()) ?? '';

// Lo que se envía con cada mensaje: vacío si el plan no lo incluye.
export const getInstructions = () => (currentPlan().custom ? saved() : '');

function count() {
  counter.textContent = `${field.value.length} / ${MAX_CUSTOM_CHARS}`;
}

export function openCustom() {
  const allowed = currentPlan().custom;
  const from = PLANS.find((plan) => plan.custom);
  $('custom-lead').textContent = allowed
    ? 'Cuéntale a Qlever quién eres y cómo quieres que te responda. Lo tendrá en cuenta en todas tus conversaciones.'
    : `Dile a Qlever cómo quieres que te responda siempre. Disponible desde el plan ${from.name}.`;
  field.value = allowed ? saved() : '';
  field.disabled = !allowed;
  for (const chip of $('custom-ideas').children) chip.disabled = !allowed;
  save.textContent = allowed ? 'Guardar' : 'Ver planes';
  count();
  openModal(modal);
  if (allowed) field.focus();
}

export function initCustom() {
  close = wireModal(modal);
  field.maxLength = MAX_CUSTOM_CHARS;
  field.addEventListener('input', count);
  for (const [label, text] of IDEAS) {
    const chip = el('button', 'custom-idea', label);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      if (field.value.includes(text)) return;
      field.value = `${field.value.trim()} ${text}`.trim().slice(0, MAX_CUSTOM_CHARS);
      count();
      field.focus();
    });
    $('custom-ideas').append(chip);
  }
  save.addEventListener('click', () => {
    close();
    if (!currentPlan().custom) return openPlans();
    store.set(key(), field.value.trim());
    notify(field.value.trim() ? 'Guardado. Qlever lo tendrá en cuenta desde tu próximo mensaje.' : 'Instrucciones borradas.');
  });
}
