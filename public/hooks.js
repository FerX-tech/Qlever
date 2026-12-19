// Punto de encuentro entre el chat (app.js) y los módulos de funciones (estudio, imágenes, extras…),
// para que colaboren sin importarse unos a otros.
import { $, el, icon } from './ui.js';

// Lo que el chat ofrece a los módulos; app.js lo rellena al arrancar:
//   send(text, { attachments, tool })  envía un mensaje como si lo escribiera la persona (false si Qlever está respondiendo)
//   sendImage(prompt, options)         pide una imagen (false si Qlever está respondiendo)
//   fill(text)                         deja un texto en el cuadro de mensaje, sin enviarlo
//   busy()                             true mientras Qlever está respondiendo
//   chat()                             conversación abierta: { id, messages }
//   persist()                          guarda la conversación abierta después de cambiar algo en un mensaje
//   setStudyTool(id | null)            prepara una herramienta de estudio para el próximo mensaje
//   setImageMode(on)                   entra o sale de «crear imagen»
export const app = {};

// Avisos que emite el chat. Cada módulo se apunta con on():
//   'reply'      { reply, message, fresh }   una respuesta de Qlever ya está pintada. reply = { msg, content, md };
//                                            fresh: acaba de llegar (false: viene de un chat reabierto)
//   'actions'    { actions, reply, message } se está montando la fila de botones de una respuesta: se pueden añadir más
//   'user'       { msg, message }            se ha pintado un mensaje de la persona
//   'chat'       { chat }                    se ha abierto, empezado o vaciado una conversación
//   'plan'       { plan }                    ha cambiado el plan o el uso
//   'account'    { user }                    se sabe quién usa Qlever (al arrancar) o ha cambiado (entrar, salir); user = null sin sesión
//   'imagemode'  { on }                      se ha entrado o salido de «crear imagen»
//   'studymenu'  { items }                   se va a abrir el menú «Estudiar»: se pueden añadir entradas { label, icon, onClick }
//
// Los mensajes de la conversación son objetos sencillos ({ role, content, tag, meta, … }) que se guardan en el historial
// tal cual, salvo `imageFull`, el contenido de los adjuntos y los campos que empiezan por «_». Un módulo puede guardar
// datos pequeños propios en el mensaje y llamar a app.persist().
const listeners = new Map();

export function on(event, listener) {
  if (!listeners.has(event)) listeners.set(event, []);
  listeners.get(event).push(listener);
}

// Un fallo en un módulo no debe romper el chat.
export function emit(event, detail) {
  for (const listener of listeners.get(event) ?? []) {
    try {
      listener(detail);
    } catch (err) {
      console.error(`Fallo en un módulo al atender «${event}»:`, err);
    }
  }
}

// Accesos del panel lateral (centro de estudio, galería…). Devuelve el botón por si hay que actualizarlo.
export function addSideTool({ label, icon: iconName, onClick }) {
  const button = el('button', 'side-tool');
  button.type = 'button';
  button.append(icon(iconName, 16), el('span', '', label));
  button.addEventListener('click', onClick);
  $('side-tools').append(button);
  $('side-tools').hidden = false;
  return button;
}
