// Búsqueda en la web con Tavily. La IA recibe unos pocos resultados, los usa y cita sus fuentes con [n].
// La clave va en TAVILY_API_KEY (en el servidor). Sin ella, la búsqueda está desactivada y no se llama a nadie.

const TAVILY_URL = 'https://api.tavily.com/search';
const MAX_RESULTS = 5;
const SNIPPET_CHARS = 600;
const TIMEOUT_MS = 15000;

export const searchEnabled = () => Boolean(process.env.TAVILY_API_KEY);

// Devuelve [{ title, url, content }] o null si la búsqueda falla (la respuesta sigue, sin fuentes).
export async function webSearch(query, { signal } = {}) {
  const text = String(query ?? '').trim().slice(0, 400);
  if (!text || !searchEnabled()) return null;
  try {
    const response = await fetch(TAVILY_URL, {
      method: 'POST',
      signal: AbortSignal.any([signal ?? new AbortController().signal, AbortSignal.timeout(TIMEOUT_MS)]),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.TAVILY_API_KEY}` },
      body: JSON.stringify({ query: text, max_results: MAX_RESULTS, search_depth: 'basic', include_answer: false }),
    });
    if (!response.ok) {
      console.error(`Tavily ${response.status}:`, (await response.text()).slice(0, 300));
      return null;
    }
    const data = await response.json();
    const results = (data.results ?? [])
      .filter((r) => typeof r.url === 'string' && /^https?:\/\//.test(r.url))
      .slice(0, MAX_RESULTS)
      .map((r) => ({
        title: String(r.title || r.url).replace(/[\[\]\n]/g, ' ').trim().slice(0, 140),
        url: r.url,
        content: String(r.content ?? '').replace(/\s+/g, ' ').trim().slice(0, SNIPPET_CHARS),
      }));
    return results;
  } catch (err) {
    if (signal?.aborted) throw err;
    console.error('Búsqueda web fallida:', err.message);
    return null;
  }
}

// Instrucciones para la IA con los resultados (o con el aviso de que no hubo búsqueda).
export function searchContext(results) {
  if (results === null) {
    return 'BÚSQUEDA WEB: no se pudo consultar la web en este momento. Responde con lo que sabes y dilo claramente; no inventes fuentes ni enlaces.';
  }
  if (!results.length) {
    return 'BÚSQUEDA WEB: se buscó en la web y no hubo resultados útiles. Dilo y responde con cautela, sin inventar fuentes.';
  }
  const list = results.map((r, i) => `[${i + 1}] ${r.title} (${r.url})\n${r.content}`).join('\n\n');
  return [
    'BÚSQUEDA WEB: se ha buscado en internet para esta pregunta. Usa estos resultados. Cuando un dato venga de una fuente, cítala con su número entre corchetes, por ejemplo [1]. No inventes datos ni fuentes que no estén aquí.',
    list,
  ].join('\n\n');
}

// Lista de fuentes que se añade al final de la respuesta (Markdown, con enlaces).
export function sourcesFooter(results) {
  if (!results?.length) return '';
  const lines = results.map((r, i) => `${i + 1}. [${r.title}](${r.url})`);
  return `\n\n---\n**Fuentes**\n${lines.join('\n')}\n`;
}
