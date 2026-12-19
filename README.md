# Qlever

Qlever es un asistente de inteligencia artificial de uso general: responde preguntas, explica, escribe, programa, ayuda a estudiar y crea imágenes.

## Qué incluye

- **Cuatro modelos:** Tenti 1.0 (el más rápido), Kale 1.0 (equilibrado), Urel 1.0 (equilibrado-alto) y Orys (el más potente).
- **Cinco esfuerzos:** Bajo, Medio, Alto, Max y Ultra. Ultra prepara un borrador y lo revisa antes de responder.
- **Memoria:** recuerda lo que le cuentas de ti entre chats. Se puede ver, editar o apagar, y nunca guarda nada en incógnito.
- **Búsqueda en la web:** con el botón del globo, o sola cuando la pregunta es de actualidad. Cita las fuentes.
- **Respuestas visuales:** gráficos interactivos, líneas de tiempo, guías paso a paso (con ingredientes en las recetas) y tablas que se copian a Excel.
- **Programación:** código con colores, botón para ejecutar JavaScript, descargar y copiar.
- **Estudio:** modo tutor, tarjetas de repaso con repetición espaciada, tests y Centro de estudio.
- **Imágenes:** estudio con estilos, formatos y paletas. En alta definición cuando la clave tiene cupo de imágenes; si no, en forma de ilustración.
- **Cuentas e historial:** inicio de sesión con correo o con Google, carpetas, chats fijados, guardados, búsqueda en los chats, dictado por voz e incógnito.
- **Planes:** Gratis, Plus, Pro y Ultra, con límites diarios, semanales y por modelo que se muestran en porcentaje. Los pagos van por Stripe.

## Cómo ponerlo en marcha

Necesitas [Node.js](https://nodejs.org) 22 o más nuevo.

```bash
npm install
```

```bash
cp .env.example .env
```

Abre `.env` y pon al menos tu clave de la IA en `GEMINI_API_KEY`. El resto es opcional:

- `TAVILY_API_KEY` activa la búsqueda en la web.
- `GOOGLE_CLIENT_ID` activa «Continuar con Google».
- `STRIPE_SECRET_KEY` activa los pagos.

Después arráncalo:

```bash
npm start
```

y abre http://localhost:3000.

## Estructura

- `server.js`: servidor (Express). Hace las llamadas a la IA, con motores de reserva si uno se queda sin cupo o va lento. También gestiona la búsqueda, las imágenes, los límites de uso y los pagos.
- `auth.js`: cuentas, sesiones e inicio de sesión con Google.
- `search.js`: búsqueda en la web.
- `public/`: la aplicación web (HTML, CSS y JavaScript sin paso de compilación). Las instrucciones de la IA están en `public/prompts.js` y los planes y límites en `public/plans.js`.

Las cuentas y el uso se guardan en `data/`, que no se sube al repositorio.
