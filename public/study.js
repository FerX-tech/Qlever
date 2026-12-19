// Herramientas para estudiar: cada una convierte lo que escribe la persona en un encargo concreto para la IA.
// Las actividades (tarjetas, test, verdadero o falso, parejas, huecos y mapa mental) vuelven como datos (JSON) que
// studyblocks.js convierte en algo interactivo.

const BASE = (text) => text || 'Usa los archivos adjuntos y lo que hemos hablado.';

export const TOOLS = [
  {
    id: 'cards',
    label: 'Tarjetas de repaso',
    icon: 'cards',
    placeholder: '¿De qué tema hago las tarjetas? También puedes adjuntar tus apuntes…',
    wire: (text, max) => `${BASE(text)}\n\n[Herramienta de estudio de Qlever: TARJETAS DE REPASO. Crea tarjetas de repaso sobre lo anterior (si hay archivos adjuntos, básate en ellos). Si la persona no dice cuántas, crea ${Math.min(max, 10)}; nunca más de ${max}. Responde con una sola frase de presentación y después un único bloque de código con la etiqueta qlever-tarjetas que contenga solo JSON válido con esta forma exacta: {"titulo":"…","tarjetas":[{"pregunta":"…","respuesta":"…"}]}. Preguntas concretas; respuestas de una a tres frases, en texto plano sin Markdown. No escribas nada después del bloque.]`,
  },
  {
    id: 'quiz',
    label: 'Test de práctica',
    icon: 'quiz',
    placeholder: '¿Sobre qué tema te pongo a prueba? También puedes adjuntar tus apuntes…',
    wire: (text, max) => `${BASE(text)}\n\n[Herramienta de estudio de Qlever: TEST DE PRÁCTICA. Crea un test tipo examen sobre lo anterior (si hay archivos adjuntos, básate en ellos). Si la persona no dice cuántas preguntas, crea ${Math.min(max, 8)}; nunca más de ${max}. Responde con una sola frase de presentación y después un único bloque de código con la etiqueta qlever-test que contenga solo JSON válido con esta forma exacta: {"titulo":"…","preguntas":[{"pregunta":"…","opciones":["…","…","…","…"],"correcta":0,"explicacion":"…"}]}. Cuatro opciones por pregunta, una sola correcta; "correcta" es la posición de la opción correcta empezando en 0 y debe variar entre preguntas; "explicacion" dice en una o dos frases por qué. Texto plano sin Markdown. No escribas nada después del bloque.]`,
  },
  {
    id: 'tf',
    label: 'Verdadero o falso',
    icon: 'tf',
    placeholder: '¿Sobre qué tema juegas a verdadero o falso?',
    wire: (text, max) => `${BASE(text)}\n\n[Herramienta de estudio de Qlever: VERDADERO O FALSO. Crea afirmaciones cortas sobre lo anterior (si hay archivos adjuntos, básate en ellos). Si la persona no dice cuántas, crea ${Math.min(max, 10)}; nunca más de ${max}. Más o menos la mitad verdaderas y la mitad falsas, mezcladas; las falsas deben sonar creíbles. Responde con una sola frase de presentación y después un único bloque de código con la etiqueta qlever-vf que contenga solo JSON válido con esta forma exacta: {"titulo":"…","afirmaciones":[{"texto":"…","verdadera":true,"explicacion":"…"}]}. "verdadera" es true o false; "explicacion" dice en una frase por qué. Texto plano sin Markdown. No escribas nada después del bloque.]`,
  },
  {
    id: 'pairs',
    label: 'Unir parejas',
    icon: 'pairs',
    placeholder: '¿De qué tema hago las parejas de términos y definiciones?',
    wire: (text, max) => `${BASE(text)}\n\n[Herramienta de estudio de Qlever: UNIR PAREJAS. Crea parejas de término y definición sobre lo anterior (si hay archivos adjuntos, básate en ellos). Si la persona no dice cuántas, crea ${Math.min(max, 8)}; nunca más de ${max}. Términos de una a cuatro palabras, todos distintos; definiciones de menos de 15 palabras que no repitan el término. Responde con una sola frase de presentación y después un único bloque de código con la etiqueta qlever-parejas que contenga solo JSON válido con esta forma exacta: {"titulo":"…","parejas":[{"termino":"…","definicion":"…"}]}. Texto plano sin Markdown. No escribas nada después del bloque.]`,
  },
  {
    id: 'gaps',
    label: 'Rellenar huecos',
    icon: 'gaps',
    placeholder: '¿De qué tema hago las frases con huecos?',
    wire: (text, max) => `${BASE(text)}\n\n[Herramienta de estudio de Qlever: RELLENAR HUECOS. Crea frases sobre lo anterior a las que les falta una palabra clave (si hay archivos adjuntos, básate en ellos). Si la persona no dice cuántas, crea ${Math.min(max, 8)}; nunca más de ${max}. Cada frase tiene exactamente un hueco escrito como ___ (tres guiones bajos) en lugar de la palabra que falta; la respuesta es una o dos palabras; la pista ayuda sin decir la respuesta. Responde con una sola frase de presentación y después un único bloque de código con la etiqueta qlever-huecos que contenga solo JSON válido con esta forma exacta: {"titulo":"…","frases":[{"frase":"… ___ …","respuesta":"…","pista":"…"}]}. Texto plano sin Markdown. No escribas nada después del bloque.]`,
  },
  {
    id: 'map',
    label: 'Mapa mental',
    icon: 'map',
    placeholder: '¿De qué tema hago el mapa mental?',
    wire: (text, max) => `${BASE(text)}\n\n[Herramienta de estudio de Qlever: MAPA MENTAL. Organiza lo anterior en un mapa mental (si hay archivos adjuntos, básate en ellos): una idea central, entre 3 y ${Math.min(max, 8)} ramas principales y de 2 a 4 ideas por rama. Nombres de rama de una a cuatro palabras; ideas de menos de 12 palabras. Responde con una sola frase de presentación y después un único bloque de código con la etiqueta qlever-mapa que contenga solo JSON válido con esta forma exacta: {"titulo":"…","centro":"…","ramas":[{"nombre":"…","ideas":["…","…"]}]}. Texto plano sin Markdown. No escribas nada después del bloque.]`,
  },
  {
    id: 'summary',
    label: 'Resumen para estudiar',
    icon: 'notes',
    placeholder: '¿Qué tema o qué apuntes te resumo?',
    wire: (text) => `${BASE(text)}\n\n[Herramienta de estudio de Qlever: RESUMEN PARA ESTUDIAR. Haz un resumen de estudio de lo anterior: primero la idea central en dos frases, después los puntos clave en una lista ordenada, los términos importantes en negrita con su definición, y al final «Para recordar» con tres ideas y dos preguntas de autoevaluación.]`,
  },
  {
    id: 'easy',
    label: 'Explícamelo fácil',
    icon: 'bulb',
    placeholder: '¿Qué quieres entender?',
    wire: (text) => `${BASE(text)}\n\n[Herramienta de estudio de Qlever: EXPLÍCAMELO FÁCIL. Explica lo anterior como a alguien que lo ve por primera vez: lenguaje sencillo, una comparación con algo cotidiano, un ejemplo concreto paso a paso y, al final, una pregunta corta para comprobar que se ha entendido.]`,
  },
  {
    id: 'plan',
    label: 'Plan de estudio',
    icon: 'calendar',
    placeholder: '¿Qué tienes que estudiar y para cuándo?',
    wire: (text) => `${BASE(text)}\n\n[Herramienta de estudio de Qlever: PLAN DE ESTUDIO. Prepara un plan de estudio realista para lo anterior: una tabla por días o sesiones con qué estudiar, cuánto tiempo y cómo repasarlo, con descansos y repasos espaciados. Si falta la fecha del examen o el tiempo disponible, propón un plan razonable y di qué has supuesto.]`,
  },
];

export const getTool = (id) => TOOLS.find((tool) => tool.id === id);
