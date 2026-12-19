// Resaltado de sintaxis sencillo y sin dependencias: recorre el código con expresiones regulares por orden de prioridad
// (comentario, texto, número, palabra…) y envuelve cada trozo en un <span class="tok-…">. Solo usa textContent: el código
// de una respuesta nunca se interpreta como HTML.

const words = (text) => new Set(text.split(/\s+/).filter(Boolean));

const JS_KEYWORDS = words('async await break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return static super switch this throw try typeof var void while with yield get set as type interface enum implements namespace declare readonly public private protected abstract');
const PY_KEYWORDS = words('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self cls');
const C_KEYWORDS = words('auto break case catch char class const constexpr continue default delete do double else enum explicit extern final float for friend goto if inline int long namespace new operator override private protected public register return short signed sizeof static struct switch template this throw try typedef typename union unsigned using virtual void volatile while abstract boolean byte extends implements import instanceof interface native package super synchronized throws transient var fn let mut impl trait pub use mod match loop where func go defer chan select range map string bool string println foreach foreach as is in out ref params readonly sealed lock async await');
const SH_KEYWORDS = words('if then else elif fi for while until do done case esac in function select return exit break continue export local readonly declare source alias unset echo cd ls grep sed awk cat rm cp mv mkdir chmod sudo apt npm node git curl pip python');
const SQL_KEYWORDS = words('select from where and or not insert into values update set delete create table drop alter add column index primary key foreign references join inner left right outer full on group by order having limit offset distinct as union all case when then else end null is in like between exists count sum avg min max asc desc default unique check view');
const LITERALS = words('true false null undefined NaN Infinity None True False nil NULL');

const NUMBER = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/;
const WORD = /^[A-Za-z_$][\w$]*/;
const SPACE = /^\s+/;

// Cada lenguaje: patrones de comentario y de texto, y su conjunto de palabras clave.
const LANGS = {
  js: { comments: [/^\/\/[^\n]*/, /^\/\*[\s\S]*?(?:\*\/|$)/], strings: [/^`(?:\\[\s\S]|[^`\\])*(?:`|$)/, /^"(?:\\.|[^"\\\n])*(?:"|$)/, /^'(?:\\.|[^'\\\n])*(?:'|$)/], keywords: JS_KEYWORDS },
  py: { comments: [/^#[^\n]*/], strings: [/^[rRbBfFuU]{0,2}"""[\s\S]*?(?:"""|$)/, /^[rRbBfFuU]{0,2}'''[\s\S]*?(?:'''|$)/, /^[rRbBfFuU]{0,2}"(?:\\.|[^"\\\n])*(?:"|$)/, /^[rRbBfFuU]{0,2}'(?:\\.|[^'\\\n])*(?:'|$)/], keywords: PY_KEYWORDS },
  c: { comments: [/^\/\/[^\n]*/, /^\/\*[\s\S]*?(?:\*\/|$)/], strings: [/^"(?:\\.|[^"\\\n])*(?:"|$)/, /^'(?:\\.|[^'\\\n])*(?:'|$)/], keywords: C_KEYWORDS },
  sh: { comments: [/^#[^\n]*/], strings: [/^"(?:\\.|[^"\\])*(?:"|$)/, /^'[^']*(?:'|$)/], keywords: SH_KEYWORDS },
  sql: { comments: [/^--[^\n]*/, /^\/\*[\s\S]*?(?:\*\/|$)/], strings: [/^'(?:''|[^'])*(?:'|$)/, /^"[^"]*(?:"|$)/], keywords: SQL_KEYWORDS, ignoreCase: true },
  json: { comments: [], strings: [/^"(?:\\.|[^"\\\n])*(?:"|$)/], keywords: new Set() },
  css: { comments: [/^\/\*[\s\S]*?(?:\*\/|$)/], strings: [/^"(?:\\.|[^"\\\n])*(?:"|$)/, /^'(?:\\.|[^'\\\n])*(?:'|$)/], keywords: new Set(), css: true },
  html: { comments: [/^<!--[\s\S]*?(?:-->|$)/], strings: [/^"[^"]*(?:"|$)/, /^'[^']*(?:'|$)/], keywords: new Set(), markup: true },
};

const ALIASES = {
  js: 'js', javascript: 'js', jsx: 'js', mjs: 'js', ts: 'js', tsx: 'js', typescript: 'js', node: 'js',
  py: 'py', python: 'py',
  c: 'c', cpp: 'c', 'c++': 'c', cs: 'c', csharp: 'c', java: 'c', go: 'c', golang: 'c', rust: 'c', rs: 'c', kotlin: 'c', swift: 'c', php: 'c', dart: 'c', scala: 'c',
  sh: 'sh', bash: 'sh', shell: 'sh', zsh: 'sh', console: 'sh',
  sql: 'sql', mysql: 'sql', postgres: 'sql', sqlite: 'sql',
  json: 'json', jsonc: 'json',
  css: 'css', scss: 'css',
  html: 'html', xml: 'html', svg: 'html', vue: 'html',
};

// Nombre del lenguaje normalizado, o null si no se sabe resaltar.
export const languageOf = (lang) => ALIASES[String(lang ?? '').toLowerCase()] ?? null;

function token(type, text) {
  const span = document.createElement('span');
  span.className = `tok-${type}`;
  span.textContent = text;
  return span;
}

// Trocea `source` en [tipo, texto]. «tipo» vacío significa texto normal.
export function tokenize(source, lang) {
  const spec = LANGS[languageOf(lang)];
  if (!spec) return [['', source]];
  const out = [];
  const push = (type, text) => {
    const last = out.at(-1);
    if (last && last[0] === type) last[1] += text;
    else out.push([type, text]);
  };
  let rest = source;
  while (rest) {
    let match;
    const take = (type, regex) => {
      match = rest.match(regex);
      if (!match) return false;
      push(type, match[0]);
      rest = rest.slice(match[0].length);
      return true;
    };
    if (take('', SPACE)) continue;
    if (spec.comments.some((regex) => take('com', regex))) continue;
    if (spec.markup) {
      if (take('str', spec.strings[0]) || take('str', spec.strings[1])) continue;
      if (take('tag', /^<\/?[A-Za-z][\w:-]*/) || take('tag', /^\/?>/) || take('attr', /^[\w:@.-]+(?=\s*=)/)) continue;
      push('', rest[0]);
      rest = rest.slice(1);
      continue;
    }
    if (spec.strings.some((regex) => take('str', regex))) {
      // En JSON, un texto seguido de «:» es una clave.
      if (languageOf(lang) === 'json' && /^\s*:/.test(rest)) out[out.length - 1][0] = 'attr';
      continue;
    }
    if (spec.css && (take('num', /^#[0-9a-fA-F]{3,8}\b/) || take('kw', /^@[\w-]+/) || take('attr', /^-{0,2}[A-Za-z][\w-]*(?=\s*:)/))) continue;
    if (take('num', NUMBER) || (spec.css && take('num', /^-?\d*\.?\d+(?:px|em|rem|%|vh|vw|s|ms|deg|fr)?/))) continue;
    if (take('', WORD)) {
      const word = match[0];
      const last = out.at(-1);
      const key = spec.ignoreCase ? word.toLowerCase() : word;
      let type = '';
      if (LITERALS.has(word)) type = 'lit';
      else if (spec.keywords.has(key)) type = 'kw';
      else if (/^\s*\(/.test(rest)) type = 'fn';
      else if (/^[A-Z][A-Za-z0-9]*$/.test(word) && word.length > 1 && !spec.css) type = 'type';
      last[1] = last[1].slice(0, last[1].length - word.length);
      if (!last[1]) out.pop();
      push(type, word);
      continue;
    }
    push(rest[0] === '=' || /[+\-*/%<>!&|^~?:]/.test(rest[0]) ? 'op' : '', rest[0]);
    rest = rest.slice(1);
  }
  return out;
}

// Sustituye el contenido de un <code> por su versión coloreada. Devuelve true si el lenguaje se conoce.
export function highlight(code, lang) {
  const known = languageOf(lang);
  if (!known) return false;
  const text = code.textContent;
  if (text.length > 60000) return false; // un archivo enorme se deja sin colorear
  const fragment = document.createDocumentFragment();
  for (const [type, part] of tokenize(text, lang)) fragment.append(type ? token(type, part) : document.createTextNode(part));
  code.replaceChildren(fragment);
  code.dataset.highlighted = known;
  return true;
}
