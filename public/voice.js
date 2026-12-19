// Dictado por voz: el botón del micrófono escribe en el cuadro de mensaje lo que dices.
import * as backend from './backend.js';
import { $, notify as toast } from './ui.js';

// El dictado del navegador (Chrome, Edge, Safari) con la misma forma que el de la página publicada.
function webSpeech() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return null;
  const handlers = { partial: () => {}, final: () => {}, state: () => {} };
  let rec = null;
  let reason = 'stopped';
  return {
    onPartial: (fn) => { handlers.partial = fn; },
    onFinal: (fn) => { handlers.final = fn; },
    onState: (fn) => { handlers.state = fn; },
    start() {
      rec = new Recognition();
      rec.lang = document.documentElement.lang === 'es' ? 'es-ES' : navigator.language || 'es-ES';
      rec.continuous = true;
      rec.interimResults = true;
      reason = 'stopped';
      return new Promise((resolve, reject) => {
        rec.onstart = () => { handlers.state({ state: 'listening' }); resolve(); };
        rec.onresult = (event) => {
          let partial = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const text = event.results[i][0].transcript;
            if (event.results[i].isFinal) handlers.final({ text });
            else partial += text;
          }
          handlers.partial({ text: partial });
        };
        rec.onerror = (event) => {
          reason = event.error === 'not-allowed' ? 'not_granted' : event.error;
          if (event.error === 'not-allowed') reject(Object.assign(new Error('not_granted'), { code: 'not_granted' }));
        };
        rec.onend = () => { handlers.state({ state: 'idle', reason }); rec = null; };
        rec.start();
      });
    },
    async stop() { rec?.stop(); },
  };
}

export async function initVoice() {
  const button = $('mic');
  const input = $('input');
  if (!button || !input) return;
  let d = null;
  try { d = backend.dictation ? await backend.dictation() : null; } catch { d = false; }
  if (d === false) return; // esta versión solo usa su propio dictado, y no lo hay
  d ??= webSpeech();
  if (!d) return; // sin dictado: se escribe como siempre

  let base = '';
  let listening = false;
  let refused = false;
  const join = (a, b) => (a && b && !/\s$/.test(a) ? `${a} ${b.trimStart()}` : a + b);
  const show = (text) => {
    input.value = join(base, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const setListening = (on) => {
    listening = on;
    button.classList.toggle('listening', on);
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? 'Dejar de dictar' : 'Dictar por voz';
    button.setAttribute('aria-label', button.title);
  };

  d.onPartial(({ text }) => show(text));
  d.onFinal(({ text }) => { base = join(base, text); show(''); });
  d.onState(({ state, reason }) => {
    setListening(state === 'listening');
    if (state === 'idle' && reason && !['stopped', 'viewer_stopped', 'hidden', 'no-speech', 'aborted'].includes(reason)) {
      toast('El dictado se ha parado. Pulsa el micrófono para seguir.');
    }
  });

  button.hidden = false;
  button.addEventListener('click', () => {
    if (listening) { d.stop().catch(() => {}); return; }
    if (refused) { toast('No has dado permiso para usar el micrófono. Puedes seguir escribiendo.'); return; }
    base = input.value;
    // start() va directo desde el clic, sin esperar nada antes.
    d.start().catch((err) => {
      setListening(false);
      const code = err?.code || err?.message;
      if (code === 'not_granted') {
        refused = true;
        toast('Sin permiso para el micrófono. Puedes seguir escribiendo.');
      } else if (code !== 'dismissed') toast('No se pudo empezar a dictar. Inténtalo de nuevo.');
    });
    setListening(true);
    input.focus();
  });
  // Al enviar, se para el dictado.
  $('composer')?.addEventListener('submit', () => { if (listening) d.stop().catch(() => {}); base = ''; });
}
