// Botones de seguimiento bajo la última respuesta y recuadros de aviso («> **Ojo:** …»).
import { app, on } from './hooks.js';
import { el } from './ui.js';

const CALLOUTS = [
  [/^(nota|importante)/i, 'nota', 'i'],
  [/^(ojo|cuidado|aviso|atenci[oó]n)/i, 'ojo', '!'],
  [/^(ejemplo)/i, 'ejemplo', '›'],
  [/^(resumen|en resumen|conclusi[oó]n)/i, 'resumen', '≡'],
  [/^(consejo|truco|tip)/i, 'consejo', '★'],
];

export function styleCallouts(md) {
  for (const quote of md.querySelectorAll('blockquote')) {
    const first = quote.querySelector(':scope > p > strong:first-child');
    if (!first || quote.classList.contains('callout')) continue;
    const label = first.textContent.replace(/[:：.\s]+$/, '').trim();
    const hit = CALLOUTS.find(([regex]) => regex.test(label));
    if (!hit) continue;
    quote.classList.add('callout', `callout-${hit[1]}`);
    quote.dataset.icon = hit[2];
  }
}

const GENERAL = [
  ['Explícamelo más simple', 'Explícamelo más simple, como si no supiera nada del tema.'],
  ['Con un ejemplo', 'Ponme un ejemplo concreto para entenderlo mejor.'],
  ['Más a fondo', 'Profundiza más en esto, con más detalle.'],
  ['Resúmelo', 'Resúmelo en 3 puntos clave.'],
];
const CODE = [
  ['Explica el código', 'Explícame el código paso a paso, línea por línea.'],
  ['Comentarios y errores', 'Añade comentarios y manejo de errores al código.'],
  ['Escribe pruebas', 'Escribe pruebas para este código.'],
  ['Hazlo más corto', 'Hazlo más corto y limpio sin perder funcionalidad.'],
];

const CONTINUE = [['Continuar', 'Continúa exactamente donde lo dejaste, sin repetir lo anterior.']];
const DATA = [
  ['¿Qué conclusiones sacas?', 'Explícame en 3 puntos qué conclusiones se sacan de estos datos.'],
  ['Otro tipo de gráfico', 'Muéstrame los mismos datos con otro tipo de gráfico que encaje mejor.'],
  ['Compáralo con otro', 'Compara estos datos con otro caso parecido, también con un gráfico.'],
];

function removeOld() {
  for (const old of document.querySelectorAll('.followups')) {
    old.classList.add('leaving');
    setTimeout(() => old.remove(), 200);
  }
}

on('reply', ({ reply, message, fresh }) => {
  styleCallouts(reply.md);
  if (!fresh) return;
  removeOld();
  const text = reply.md.textContent.trim();
  const special = reply.md.querySelector('[class*="qlever-"], .block-card, .html-card, img, canvas, svg:not(.ico svg):not(.sb svg)');
  // Si la respuesta se cortó, lo primero es poder seguirla.
  const cut = Boolean(message?.meta?.cut);
  if (!cut && (special || text.length < 120)) return;
  const set = cut ? CONTINUE : reply.md.querySelector('pre.has-tools, pre') ? CODE : reply.md.querySelector('.sb-k-chart') ? DATA : GENERAL;
  const box = el('div', 'followups');
  set.forEach(([label, prompt], i) => {
    const chip = el('button', 'followup', label);
    chip.type = 'button';
    chip.style.setProperty('--i', i);
    chip.addEventListener('click', () => {
      if (app.busy?.()) return;
      box.classList.add('leaving');
      app.send(prompt);
    });
    box.append(chip);
  });
  reply.content.append(box);
});
on('user', removeOld);
on('chat', removeOld);
