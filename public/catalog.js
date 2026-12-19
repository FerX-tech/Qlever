// Catálogo de modelos y esfuerzos de Qlever: nombres y explicaciones. Lo usan el servidor, la página y el selector.
// `speed` y `power` van de 1 a 5 y solo sirven para dibujar las barras del selector.

export const MODELS = [
  {
    id: 'tenti',
    label: 'Tenti 1.0',
    description: 'El más rápido',
    about: 'Responde al instante. Para dudas rápidas, resúmenes, traducciones y el día a día.',
    speed: 5,
    power: 2,
  },
  {
    id: 'kale',
    label: 'Kale 1.0',
    description: 'Equilibrado',
    about: 'Buen equilibrio entre rapidez y calidad. Para escribir, estudiar y programar.',
    speed: 4,
    power: 3,
  },
  {
    id: 'urel',
    label: 'Urel 1.0',
    description: 'Equilibrado-alto',
    about: 'Razona con más cuidado. Para explicaciones completas, análisis y trabajos largos.',
    speed: 3,
    power: 4,
  },
  {
    id: 'orys',
    label: 'Orys',
    description: 'El más poderoso',
    about: 'El máximo rigor. Para problemas difíciles, código complejo y decisiones importantes.',
    speed: 2,
    power: 5,
  },
];

// De menos a más: cada nivel piensa más, tarda más y (según el plan) gasta más mensajes.
export const EFFORTS = [
  { id: 'bajo', label: 'Bajo', hint: 'Respuesta al instante', about: 'Contesta sin pararse a pensar. Para preguntas sencillas.' },
  { id: 'medio', label: 'Medio', hint: 'Rápido y con buen criterio', about: 'El punto justo para casi todo.' },
  { id: 'alto', label: 'Alto', hint: 'Piensa más cada respuesta', about: 'Razona antes de responder. Para temas con matices.' },
  { id: 'max', label: 'Max', hint: 'Máxima profundidad', about: 'Analiza a fondo, compara alternativas y cuida los detalles.' },
  { id: 'ultra', label: 'Ultra', hint: 'Doble pasada: redacta y se revisa', about: 'Prepara la respuesta, la revisa de principio a fin y te entrega la versión corregida. La más cuidada y la más lenta.' },
];

export const getModel = (id) => MODELS.find((model) => model.id === id);
export const getEffort = (id) => EFFORTS.find((effort) => effort.id === id);
