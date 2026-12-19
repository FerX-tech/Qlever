// «Novedades y guía»: lo nuevo de cada versión, primeros pasos con recorrido guiado, qué modelo usar, ideas para
// empezar, atajos y apariencia.
import { EFFORTS, MODELS, getEffort, getModel } from './catalog.js';
import { app, emit } from './hooks.js';
import * as picker from './picker.js';
import { startTour } from './tour.js';
import { $, createModal, el, icon, notify, store } from './ui.js';

export const VERSION = '2.1';

// Historial de versiones: la actual primero. Cada novedad lleva un icono de ui.js.
const VERSIONS = [
  {
    id: 'actual',
    title: 'Lo más nuevo',
    when: 'Diciembre de 2026',
    items: [
      { icon: 'brain', title: 'Memoria', text: 'Qlever recuerda lo que le cuentas de ti («me llamo Lucía», «soy vegetariana», «estudio 2.º de Bachillerato») y lo tiene en cuenta en cualquier chat. Bajo la respuesta verás «Recordado», con «Deshacer». En «Memoria», en el panel lateral, puedes ver, añadir o borrar lo que recuerda, o apagarla. Nunca recuerda nada en incógnito.' },
      { icon: 'search', title: 'Busca sola cuando hace falta', text: 'Si preguntas por algo de actualidad (resultados, precios, noticias, «lo último»…), Qlever busca en la web por su cuenta, aunque no hayas activado el globo, y te deja las fuentes.' },
      { icon: 'bolt', title: 'Siempre responde', text: 'Si un modelo está saturado o sin cupo, Qlever pasa al instante a otro y te responde igualmente, sin esperas ni errores.' },
      { icon: 'list', title: 'Recetas con ingredientes', text: 'Las recetas y manualidades traen la lista de ingredientes o materiales con cantidades, que puedes ir tachando mientras compras o cocinas.' },
    ],
  },
  {
    id: 'semana',
    title: 'La semana pasada',
    when: 'Diciembre de 2026',
    items: [
      { icon: 'image', title: 'Imágenes en alta definición', text: 'En la app, Qlever ya no solo dibuja: pinta imágenes de verdad, con luz, texturas y detalle. Las puedes editar con una frase y descargar en grande. Cuanto mejor es tu plan, mejor es el modelo que las pinta.' },
      { icon: 'image', title: 'Estilo «Foto realista»', text: 'Un estilo nuevo en el estudio de imagen para resultados que parecen fotografías.' },
      { icon: 'bookmark', title: 'Guardados', text: 'Pulsa el marcador bajo una respuesta y la tendrás siempre a mano en «Guardados», en el panel lateral, para copiarla o volver a su chat.' },
      { icon: 'shuffle', title: 'Otras ideas', text: 'En la bienvenida, «Otras ideas» cambia las propuestas con una animación: gráficos, viajes, programación, tests, imágenes y más.' },
      { icon: 'sparkle', title: 'Más animaciones', text: 'Tarjetas que se inclinan en 3D al pasar el ratón, barra de lectura en la cabecera, botón de enviar que despega y avisos con muelle.' },
    ],
  },
  {
    id: 'reciente',
    title: 'Hace poco',
    when: 'Diciembre de 2026',
    items: [
      { icon: 'gauge', title: 'Límites en porcentaje', text: 'Ya no cuentas mensajes: ves cuánto llevas, del 0 al 100 %, de tu límite diario, tu límite semanal y el de cada modelo. Los modelos más potentes y los esfuerzos altos gastan más; Tenti es el que menos.' },
      { icon: 'user', title: 'Entra con tu cuenta', text: 'Inicia sesión con un clic: «Continuar con Google» en la app y «Continuar con tu cuenta de Claude» en la página publicada. Tu foto y tu nombre aparecen arriba.' },
      { icon: 'sparkle', title: 'Dicta por voz', text: 'Pulsa el micrófono del mensaje y habla: Qlever escribe lo que dices. Vuelve a pulsarlo para parar.' },
      { icon: 'chart', title: 'Gráficos interactivos', text: 'Pide datos («población de las ciudades de España», «evolución del precio del oro») y Qlever los dibuja en barras, líneas o circular. Pasa el ratón para ver cada valor y descárgalos como imagen o CSV.' },
      { icon: 'calendar', title: 'Líneas de tiempo', text: 'Historia, biografías o procesos con fechas aparecen ordenados en una línea de tiempo clara.' },
      { icon: 'list', title: 'Guías paso a paso', text: 'Recetas, instalaciones o trámites llegan como una lista de pasos que vas marcando; Qlever recuerda por dónde ibas.' },
      { icon: 'download', title: 'Tablas a Excel', text: 'Cada tabla tiene «Copiar tabla» (se pega bien en Excel, Sheets o Docs) y «CSV».' },
      { icon: 'retry', title: 'Continuar respuestas cortadas', text: 'Si una respuesta se corta, un botón la continúa justo donde se quedó.' },
      { icon: 'sparkle', title: 'Una IA más lista', text: 'Entiende mejor el contexto («¿y su población?»), ajusta la longitud a lo que preguntas, comprueba los cálculos, compara con tablas y recuerda conversaciones largas sin cortarse.' },
      { icon: 'bolt', title: 'Programación de verdad', text: 'El código sale con colores, se puede descargar y, si es JavaScript, ejecutarlo con un botón y ver el resultado al momento.' },
      { icon: 'search', title: 'Búsqueda web con contexto', text: 'Con «Buscar en la web», Qlever entiende tus preguntas de seguimiento y busca lo que de verdad quieres saber.' },
      { icon: 'retry', title: 'Sigue pensando aunque cambies de chat', text: 'Abre otro chat o empieza uno nuevo mientras responde: la respuesta sigue escribiéndose, el chat lleva un punto animado en el historial y te avisamos al terminar.' },
      { icon: 'image', title: 'Imágenes a partir de tu foto', text: 'Adjunta una foto y pulsa «Crear imagen»: ya no se pierde, Qlever la usa como referencia y la redibuja en el estilo que elijas.' },
      { icon: 'sparkle', title: 'Diseño y animaciones renovados', text: 'Cuadro de mensaje con halo, respuestas más legibles (tablas, citas, código), orbe que reacciona, panel lateral y ventanas con más profundidad.' },
      { icon: 'search', title: 'Buscar en la web', text: 'Activa el botón de búsqueda del mensaje y Qlever busca en internet antes de responder. Cita sus fuentes con enlaces al final.' },
      { icon: 'sparkle', title: 'Ventanas más limpias', text: 'La × de cada ventana vuelve a su esquina, las pestañas de la guía caben enteras y Qlever ya no incluye plugins: todo se queda dentro de la app.' },
      { icon: 'sparkle', title: 'Guía renovada', text: 'Recorrido guiado, recomendador de modelo, ideas para empezar y más opciones de apariencia: color, tamaño del texto y animaciones.' },
    ],
  },
  {
    id: 'antes',
    title: 'Antes',
    when: 'Diciembre de 2026',
    items: [
      { icon: 'cap', title: 'Centro de estudio', text: 'Repetición espaciada, racha diaria, niveles, objetivo del día y logros. Cuatro actividades nuevas y modo Examen.' },
      { icon: 'image', title: 'Estudio de imagen', text: '12 estilos, formatos, paletas, fondo transparente, animadas, visor, variaciones, edición y galería.' },
      { icon: 'sliders', title: 'Selector de modelo y esfuerzo', text: 'Un panel con la explicación y el gasto de cada opción, y el nuevo esfuerzo Ultra, que se revisa antes de responder.' },
      { icon: 'pin', title: 'Planes más baratos e historial ordenado', text: 'Plus desde 2,99 €, pago anual con dos meses gratis, chats fijados y agrupados por días, y «Reintentar» si se corta la conexión.' },
    ],
  },
  {
    id: 'inicio',
    title: 'Los comienzos',
    when: 'Noviembre de 2026',
    items: [
      { icon: 'chat', title: 'Cuatro modelos', text: 'Tenti, Kale, Urel y Orys, con cinco niveles de esfuerzo.' },
      { icon: 'file', title: 'Archivos', text: 'Lee imágenes, PDF y textos que adjuntas.' },
      { icon: 'folder', title: 'Historial con carpetas e incógnito', text: 'Ordena tus chats o habla sin dejar rastro.' },
      { icon: 'expand', title: 'Páginas con vista previa', text: 'Pide una web y la ves animada, con su código y botón de descarga.' },
      { icon: 'speak', title: 'Leer en voz alta', text: 'Escucha cualquier respuesta.' },
    ],
  },
];

// Otros módulos pueden añadir novedades a la versión actual.
export function addNews(...items) {
  VERSIONS[0].items.push(...items);
}

// Qué modelo y esfuerzo conviene según lo que se vaya a hacer.
const NEEDS = [
  { id: 'rapido', label: 'Una duda rápida', model: 'tenti', effort: 'bajo', why: 'Contesta al instante y casi no gasta.' },
  { id: 'dia', label: 'Escribir, estudiar o programar', model: 'kale', effort: 'medio', why: 'El equilibrio justo para el día a día.' },
  { id: 'largo', label: 'Un trabajo largo o un análisis', model: 'urel', effort: 'alto', why: 'Razona con calma y cuida la estructura.' },
  { id: 'dificil', label: 'Un problema difícil', model: 'orys', effort: 'max', why: 'El máximo rigor para lo que más importa.' },
  { id: 'perfecto', label: 'Que quede perfecto', model: 'orys', effort: 'ultra', why: 'Prepara la respuesta, la revisa entera y te da la versión corregida.' },
];

// Ideas para empezar. `image`: se abre el modo imagen con la descripción.
const IDEAS = [
  { group: 'Estudiar', icon: 'cap', items: ['Hazme tarjetas de repaso sobre la Revolución francesa', 'Ponme un test de 10 preguntas de ecuaciones de segundo grado', 'Explícame la fotosíntesis como si tuviera 10 años', 'Hazme un plan de estudio de 2 semanas para el examen de Biología'] },
  { group: 'Datos y gráficos', icon: 'chart', items: ['Compara en un gráfico la población de las 5 ciudades más grandes de España', 'Haz una línea de tiempo de la carrera espacial', 'Muéstrame en un gráfico circular cómo repartir un sueldo de 1.500 € al mes', 'Guía paso a paso para hacer pan casero', 'Tabla comparativa de iPhone, Pixel y Galaxy de gama alta'] },
  { group: 'Escribir', icon: 'edit', items: ['Escribe un correo formal pidiendo una reunión para el lunes', 'Mejora este texto para que suene más natural: ', 'Dame 5 títulos atractivos para un artículo sobre viajar barato', 'Escribe un discurso corto y emotivo para un cumpleaños'] },
  { group: 'Crear', icon: 'image', image: true, items: ['Un zorro con bufanda roja en un bosque nevado', 'Logotipo minimalista para una cafetería llamada Brote', 'Ciudad futurista al atardecer en estilo neón', 'Pegatina de un gato astronauta'] },
  { group: 'Programar', icon: 'expand', items: ['Hazme una página web de una cuenta atrás para Año Nuevo con animaciones', 'Explícame qué hace este código: ', 'Crea un juego sencillo de memoria en HTML', 'Convierte esta lista en una tabla: '] },
  { group: 'Día a día', icon: 'bulb', items: ['Planifica una semana de cenas sanas y baratas', 'Ideas para un fin de semana en Valencia con poco presupuesto', 'Ayúdame a organizar mi día: tengo estas tareas ', 'Recomiéndame 5 películas parecidas a Interstellar'] },
];

/* ---------- Pestañas ---------- */

function tabs(sections, start) {
  const box = el('div', 'guide');
  const list = el('div', 'guide-tabs');
  list.setAttribute('role', 'tablist');
  const glow = el('span', 'guide-tabs-glow');
  const panels = [];
  const built = new Set();
  const buttons = sections.map(({ id, label, icon: iconName }, i) => {
    const tab = el('button', 'guide-tab');
    tab.type = 'button';
    tab.id = `guide-tab-${id}`;
    tab.setAttribute('role', 'tab');
    tab.append(icon(iconName, 15), el('span', '', label));
    const panel = el('div', 'guide-panel');
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.tabIndex = 0;
    panels.push(panel);
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (step) {
        event.preventDefault();
        select((i + step + sections.length) % sections.length, true);
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        select(event.key === 'Home' ? 0 : sections.length - 1, true);
      }
    });
    return tab;
  });
  function select(index, focus = false) {
    // Cada panel se monta la primera vez que se abre.
    if (!built.has(index)) {
      panels[index].append(...sections[index].build());
      built.add(index);
    }
    buttons.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    const tab = buttons[index];
    glow.style.width = `${tab.offsetWidth}px`;
    glow.style.transform = `translateX(${tab.offsetLeft - 4}px)`;
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (focus) tab.focus();
  }
  list.append(glow, ...buttons);
  box.append(list, ...panels);
  const first = Math.max(0, sections.findIndex((s) => s.id === start));
  requestAnimationFrame(() => select(first));
  // Mientras se mide la primera vez, se monta ya el primer panel para que no haya salto.
  panels[first].append(...sections[first].build());
  built.add(first);
  buttons.forEach((tab, i) => { panels[i].hidden = i !== first; tab.setAttribute('aria-selected', String(i === first)); tab.tabIndex = i === first ? 0 : -1; });
  return box;
}

/* ---------- Novedades ---------- */

function newsPanel() {
  const timeline = el('div', 'versions');
  VERSIONS.forEach((version, v) => {
    const block = el('details', `version${v === 0 ? ' current' : ''}`);
    block.open = v === 0;
    const summary = el('summary', 'version-head');
    const badge = v === 0 ? el('span', 'version-badge', 'Nuevo') : null;
    summary.append(...(badge ? [badge] : []), el('b', '', version.title), el('small', '', version.when), icon('chevron', 16));
    const list = el('ol', 'news');
    version.items.forEach((item, i) => {
      const row = el('li', 'news-item');
      row.style.setProperty('--d', `${i * 55}ms`);
      const glyph = el('span', 'news-icon');
      glyph.append(icon(item.icon, 18));
      const text = el('div', '');
      text.append(el('b', '', item.title), el('p', '', item.text));
      row.append(glyph, text);
      list.append(row);
    });
    block.append(summary, list);
    timeline.append(block);
  });
  return [timeline];
}

/* ---------- Primeros pasos ---------- */

const sideTool = (text) => [...document.querySelectorAll('.side-tool')].find((b) => b.textContent.includes(text));

function startPanel() {
  const hero = el('div', 'start-hero');
  const orb = el('span', 'start-orb');
  orb.setAttribute('aria-hidden', 'true');
  const text = el('div', '');
  text.append(el('b', '', 'Conoce Qlever en 30 segundos'), el('p', '', 'Un recorrido por lo esencial: dónde escribir, cómo elegir modelo, crear imágenes, estudiar y más.'));
  const go = el('button', 'primary-btn start-go');
  go.type = 'button';
  go.append(icon('sparkle', 16), el('span', '', 'Empezar el recorrido'));
  go.addEventListener('click', () => {
    close();
    setTimeout(startTour, 260);
  });
  hero.append(orb, text, go);

  const steps = [
    { icon: 'chat', title: 'Pregunta lo que quieras', text: 'Escribe abajo y pulsa Intro. Mayús + Intro hace un salto de línea.', label: 'Escribir', run: () => $('input')?.focus() },
    { icon: 'sliders', title: 'Elige modelo y esfuerzo', text: 'Más esfuerzo, respuestas más pensadas (y más gasto).', label: 'Abrir selector', run: () => picker.open() },
    { icon: 'file', title: 'Adjunta archivos', text: 'Fotos, PDF o textos: Qlever los lee y responde sobre ellos.', label: 'Adjuntar', run: () => $('attach')?.click() },
    { icon: 'image', title: 'Crea imágenes', text: 'Describe lo que quieres o adjunta una foto de referencia.', label: 'Crear imagen', run: () => app.setImageMode?.(true) },
    { icon: 'cap', title: 'Estudia con Qlever', text: 'Tarjetas, tests, juegos y un centro de estudio con racha.', label: 'Ir al estudio', run: () => sideTool('estudio')?.click() },
    { icon: 'folder', title: 'Tu historial', text: 'Busca, fija y ordena tus chats en carpetas. Incógnito no guarda nada.', label: 'Ver historial', run: () => { if (!document.body.classList.contains('side-open')) $('side-toggle')?.click(); $('chat-search')?.focus(); } },
  ];
  const grid = el('div', 'start-grid');
  steps.forEach((step, i) => {
    const card = el('div', 'start-card');
    card.style.setProperty('--d', `${i * 50}ms`);
    const n = el('span', 'start-n', String(i + 1));
    const glyph = el('span', 'news-icon');
    glyph.append(icon(step.icon, 17));
    const button = el('button', 'link-btn start-try', `${step.label} →`);
    button.type = 'button';
    button.addEventListener('click', () => {
      close();
      setTimeout(step.run, 200);
    });
    card.append(n, glyph, el('b', '', step.title), el('p', '', step.text), button);
    grid.append(card);
  });
  return [hero, grid];
}

/* ---------- Modelos: guía y recomendador ---------- */

function bars(value) {
  const box = el('span', 'pips');
  for (let i = 0; i < 5; i++) box.append(el('i', i < value ? 'on' : ''));
  return box;
}

function modelsPanel() {
  const finder = el('section', 'finder');
  finder.append(el('h3', '', '¿Qué uso?'), el('p', 'guide-lead', 'Dime qué vas a hacer y te digo el modelo y el esfuerzo.'));
  const chips = el('div', 'finder-chips');
  chips.setAttribute('role', 'radiogroup');
  chips.setAttribute('aria-label', 'Qué vas a hacer');
  const answer = el('div', 'finder-answer');
  answer.setAttribute('aria-live', 'polite');
  const show = (need) => {
    for (const chip of chips.children) chip.setAttribute('aria-checked', String(chip.dataset.id === need.id));
    const model = getModel(need.model);
    const effort = getEffort(need.effort);
    const use = el('button', 'primary-btn');
    use.type = 'button';
    use.append(icon('check', 15), el('span', '', 'Usar esta combinación'));
    use.addEventListener('click', () => {
      if (picker.choose(need.model, need.effort)) {
        notify(`Listo: ${model.label} con esfuerzo ${effort.label}.`);
        close();
      }
    });
    const pick = el('div', 'finder-pick');
    pick.append(el('span', 'finder-model', model.label), el('span', 'finder-plus', '+'), el('span', 'finder-effort', `Esfuerzo ${effort.label}`));
    answer.replaceChildren(pick, el('p', '', need.why), use);
    answer.classList.remove('pop');
    void answer.offsetWidth;
    answer.classList.add('pop');
  };
  for (const need of NEEDS) {
    const chip = el('button', 'finder-chip', need.label);
    chip.type = 'button';
    chip.dataset.id = need.id;
    chip.setAttribute('role', 'radio');
    chip.setAttribute('aria-checked', 'false');
    chip.addEventListener('click', () => show(need));
    chips.append(chip);
  }
  finder.append(chips, answer);

  const models = el('div', 'guide-grid');
  for (const model of MODELS) {
    const card = el('div', 'guide-card');
    const stats = el('div', 'guide-stats');
    stats.append(el('span', '', 'Rapidez'), bars(model.speed), el('span', '', 'Potencia'), bars(model.power));
    card.append(el('b', '', model.label), el('span', 'guide-sub', model.description), el('p', '', model.about), stats);
    models.append(card);
  }
  const efforts = el('ul', 'guide-efforts');
  EFFORTS.forEach((effort, i) => {
    const row = el('li', '');
    const meter = el('span', 'effort-meter');
    meter.style.setProperty('--v', (i + 1) / EFFORTS.length);
    row.append(el('b', '', effort.label), meter, el('span', '', effort.about));
    efforts.append(row);
  });
  const tips = el('ul', 'guide-tips');
  for (const tip of [
    'Pide «hazme una página web de…» y verás la vista previa animada, con su código y botón de descarga.',
    'Mientras Qlever responde puedes abrir otro chat: la respuesta sigue y te avisamos al terminar.',
    'El modo incógnito no guarda nada en el historial.',
    'Las respuestas son de una IA: para datos recientes, precios o temas importantes, compruébalos.',
  ]) tips.append(el('li', '', tip));
  return [finder, el('h3', '', 'Los modelos'), models, el('h3', '', 'El esfuerzo'), efforts, el('h3', '', 'Consejos'), tips];
}

/* ---------- Ideas ---------- */

function ideasPanel() {
  const box = el('div', 'ideas');
  const filter = el('div', 'ideas-filter');
  filter.setAttribute('role', 'tablist');
  filter.setAttribute('aria-label', 'Tipo de idea');
  const grid = el('div', 'ideas-grid');
  grid.setAttribute('aria-live', 'polite');
  const render = (group) => {
    for (const chip of filter.children) chip.setAttribute('aria-selected', String(chip.dataset.group === group.group));
    grid.replaceChildren(...group.items.map((text, i) => {
      const idea = el('button', 'idea');
      idea.type = 'button';
      idea.style.setProperty('--d', `${i * 45}ms`);
      idea.append(icon(group.icon, 16), el('span', '', text));
      idea.addEventListener('click', () => {
        close();
        if (group.image) app.setImageMode?.(true);
        else app.setImageMode?.(false);
        app.fill?.(text);
      });
      return idea;
    }));
  };
  for (const group of IDEAS) {
    const chip = el('button', 'ideas-chip', group.group);
    chip.type = 'button';
    chip.dataset.group = group.group;
    chip.setAttribute('role', 'tab');
    chip.addEventListener('click', () => render(group));
    filter.append(chip);
  }
  render(IDEAS[0]);
  box.append(el('p', 'guide-lead', 'Toca una idea y se escribe sola en el cuadro de mensaje, lista para enviar o retocar.'), filter, grid);
  return [box];
}

/* ---------- Atajos ---------- */

function keysPanel() {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = mac ? '⌘' : 'Ctrl';
  const list = el('dl', 'guide-keys');
  for (const [keys, what] of [
    [['Intro'], 'Enviar'],
    [['Mayús', 'Intro'], 'Nueva línea'],
    [['/'], 'Escribir un mensaje'],
    [[mod, 'K'], 'Buscar en el historial'],
    [[mod, 'Mayús', 'O'], 'Chat nuevo'],
    [[mod, '/'], 'Ver estos atajos'],
    [['Esc'], 'Cerrar ventanas y menús; cancelar una edición'],
    [['Espacio'], 'Girar una tarjeta de estudio (1, 2 y 3 la califican)'],
  ]) {
    const dt = el('dt', '');
    keys.forEach((key, i) => {
      if (i) dt.append(' + ');
      dt.append(el('kbd', '', key));
    });
    list.append(dt, el('dd', '', what));
  }
  return [list];
}

/* ---------- Apariencia ---------- */

const CHOICES = {
  tema: [
    { id: 'auto', label: 'Automático', hint: 'Como tu dispositivo' },
    { id: 'light', label: 'Claro' },
    { id: 'dark', label: 'Oscuro' },
  ],
  acento: [
    { id: 'qlever', label: 'Qlever' },
    { id: 'oceano', label: 'Océano' },
    { id: 'bosque', label: 'Bosque' },
    { id: 'atardecer', label: 'Atardecer' },
    { id: 'rosa', label: 'Rosa' },
    { id: 'menta', label: 'Menta' },
    { id: 'medianoche', label: 'Medianoche' },
    { id: 'uva', label: 'Uva' },
    { id: 'arena', label: 'Arena' },
    { id: 'cereza', label: 'Cereza' },
    { id: 'grafito', label: 'Grafito' },
  ],
  texto: [
    { id: 'normal', label: 'Normal' },
    { id: 'grande', label: 'Grande' },
    { id: 'enorme', label: 'Muy grande' },
  ],
  movimiento: [
    { id: 'full', label: 'Completas' },
    { id: 'calm', label: 'Mínimas' },
  ],
};

let prefs = null; // { getPref, setPref } de extras.js (se pasa al abrir, para no importarse en círculo)

function radioGroup(key, label, render) {
  const group = el('div', `pref-group pref-${key}`);
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  const paint = () => {
    group.replaceChildren(...CHOICES[key].map((item) => {
      const button = render(item);
      button.type = 'button';
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(prefs.getPref(key) === item.id));
      button.addEventListener('click', () => {
        if (!prefs.setPref(key, item.id)) notify('No se pudo guardar en este dispositivo: se aplica solo ahora.');
        paint();
        group.querySelector('[aria-checked="true"]')?.focus();
      });
      return button;
    }));
  };
  paint();
  return group;
}

function appearancePanel() {
  const theme = radioGroup('tema', 'Tema', (item) => {
    const button = el('button', `theme-opt theme-${item.id}`);
    const preview = el('span', 'theme-preview');
    preview.setAttribute('aria-hidden', 'true');
    preview.append(el('i', ''), el('i', ''), el('i', ''));
    button.append(preview, el('b', '', item.label));
    if (item.hint) button.append(el('small', '', item.hint));
    return button;
  });
  const accent = radioGroup('acento', 'Color', (item) => {
    const button = el('button', `accent-opt accent-${item.id}`);
    button.append(el('span', 'accent-dot'), el('span', '', item.label));
    return button;
  });
  const simple = (key, label) => radioGroup(key, label, (item) => el('button', 'seg-opt', item.label));
  return [
    el('h3', '', 'Tema'), theme,
    el('h3', '', 'Color'), accent,
    el('h3', '', 'Tamaño del texto'), simple('texto', 'Tamaño del texto'),
    el('h3', '', 'Animaciones'), simple('movimiento', 'Animaciones'),
    el('p', 'guide-lead pref-note', 'Se guarda en este dispositivo. «Mínimas» quita casi todo el movimiento de la interfaz.'),
  ];
}

/* ---------- Ventana ---------- */

let dialog = null;
const close = () => dialog?.close();

// `start`: pestaña con la que se abre (news, start, models, ideas, keys o look).
export async function openGuide(start = 'news') {
  prefs ??= await import('./extras.js');
  dialog?.modal.remove();
  dialog = createModal({ id: 'guide-modal', title: 'Qlever', lead: 'Lo nuevo, cómo sacarle partido y tus preferencias.', className: 'guide-card-modal' });
  const orb = el('span', 'guide-orb');
  orb.setAttribute('aria-hidden', 'true');
  dialog.heading.before(orb);
  dialog.body.append(tabs([
    { id: 'news', label: 'Novedades', icon: 'sparkle', build: newsPanel },
    { id: 'start', label: 'Empezar', icon: 'bolt', build: startPanel },
    { id: 'models', label: 'Modelos', icon: 'sliders', build: modelsPanel },
    { id: 'ideas', label: 'Ideas', icon: 'bulb', build: ideasPanel },
    { id: 'keys', label: 'Atajos', icon: 'edit', build: keysPanel },
    { id: 'look', label: 'Estilo', icon: 'image', build: appearancePanel },
  ], start));
  dialog.open(dialog.card.querySelector('[role="tab"][aria-selected="true"]'));
  store.set('novedades', VERSION);
  emit('guideseen', {});
}
