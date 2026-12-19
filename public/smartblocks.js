// Bloques que la IA puede usar dentro de una respuesta cuando ayudan a entender algo:
//   ```qlever-grafico   gráfico de barras, líneas o circular a partir de datos
//   ```qlever-linea     línea de tiempo con fechas
//   ```qlever-pasos     guía paso a paso con casillas que se marcan (y se recuerdan)
// Además, cada tabla de una respuesta gana «Copiar» (se pega bien en Excel o Sheets) y «Descargar CSV».
// Todo se construye con nodos del DOM y textContent: nada de lo que escribe la IA se interpreta como HTML.
import * as backend from './backend.js';
import { registerBlock } from './blocks.js';
import { app, on } from './hooks.js';
import { el, icon, notify } from './ui.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const COLORS = ['var(--sb-c1)', 'var(--sb-c2)', 'var(--sb-c3)', 'var(--sb-c4)', 'var(--sb-c5)', 'var(--sb-c6)'];
const MAX_POINTS = 40;
const MAX_SERIES = 6;

const svg = (tag, attrs = {}) => {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
};
const text = (value, max = 120) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const number = (value) => {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const fmt = (n, unit = '') => `${n.toLocaleString('es-ES', { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 1 })}${unit ? ` ${unit}` : ''}`;

// El modelo a veces envuelve el JSON en texto o deja una coma de más: se busca el objeto y se tolera lo habitual.
export function parseJson(raw) {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const body = raw.slice(start, end + 1);
  for (const attempt of [body, body.replace(/,\s*([}\]])/g, '$1')]) {
    try {
      return JSON.parse(attempt);
    } catch {
      // siguiente intento
    }
  }
  return null;
}

function toolButton(iconName, label, onClick) {
  const button = el('button', 'sb-btn');
  button.type = 'button';
  button.append(icon(iconName, 14), el('span', '', label));
  button.addEventListener('click', onClick);
  return button;
}

const slug = (title, fallback) => text(title, 60).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || fallback;

async function save(blob, name) {
  try {
    await backend.saveFile(blob, name);
  } catch (err) {
    if (err?.code !== 'declined') notify('No se pudo guardar el archivo.');
  }
}

const csvCell = (value) => (/[",;\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value);
const toCsv = (rows) => `﻿${rows.map((row) => row.map((cell) => csvCell(String(cell))).join(';')).join('\r\n')}`;

function card(kind, title, subtitle) {
  const box = el('figure', `sb sb-k-${kind}`);
  const head = el('figcaption', 'sb-head');
  const titles = el('div', 'sb-titles');
  titles.append(el('strong', 'sb-title', title));
  if (subtitle) titles.append(el('span', 'sb-sub', subtitle));
  const tools = el('div', 'sb-tools');
  head.append(titles, tools);
  box.append(head);
  return { box, tools };
}

/* ---------- Gráficos ---------- */

const KINDS = { barras: 'bar', barra: 'bar', columnas: 'bar', bar: 'bar', lineas: 'line', líneas: 'line', linea: 'line', línea: 'line', line: 'line', circular: 'pie', tarta: 'pie', quesito: 'pie', pie: 'pie', donut: 'pie' };

export function parseChart(raw) {
  const data = parseJson(raw);
  if (!data || typeof data !== 'object') return null;
  const labels = (Array.isArray(data.etiquetas) ? data.etiquetas : []).slice(0, MAX_POINTS).map((l) => text(l, 40));
  let series = Array.isArray(data.series) ? data.series : Array.isArray(data.datos) ? [{ nombre: data.titulo, datos: data.datos }] : [];
  series = series.slice(0, MAX_SERIES).map((s, i) => ({
    name: text(s?.nombre ?? `Serie ${i + 1}`, 40),
    values: labels.map((_, j) => number(s?.datos?.[j])),
  })).filter((s) => s.values.some((v) => v !== null));
  if (!labels.length || !series.length) return null;
  let kind = KINDS[String(data.tipo ?? '').toLowerCase().trim()] ?? 'bar';
  if (kind === 'pie') series = series.slice(0, 1);
  if (kind === 'pie' && series[0].values.some((v) => v !== null && v < 0)) kind = 'bar';
  return { kind, title: text(data.titulo, 90) || 'Gráfico', unit: text(data.unidad, 16), source: text(data.fuente, 120), labels, series };
}

// Divisiones «bonitas» del eje (0, 25, 50…).
function ticks(min, max) {
  const span = max - min || Math.abs(max) || 1;
  const raw = span / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw);
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step;
  const out = [];
  for (let v = low; v <= high + step / 2; v += step) out.push(Number(v.toPrecision(12)));
  return out;
}

function tooltip(box) {
  const tip = el('div', 'sb-tip');
  tip.hidden = true;
  box.append(tip);
  return {
    show(target, lines) {
      tip.replaceChildren(...lines.map((line, i) => el(i ? 'span' : 'b', '', line)));
      tip.hidden = false;
      const area = box.getBoundingClientRect();
      const spot = target.getBoundingClientRect();
      const x = Math.min(Math.max(spot.left + spot.width / 2 - area.left, 70), area.width - 70);
      tip.style.left = `${x}px`;
      tip.style.top = `${spot.top - area.top}px`;
    },
    hide() {
      tip.hidden = true;
    },
  };
}

function hoverable(node, tip, lines) {
  node.setAttribute('tabindex', '0');
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', lines.join(': '));
  node.addEventListener('pointerenter', () => tip.show(node, lines));
  node.addEventListener('pointerleave', tip.hide);
  node.addEventListener('focus', () => tip.show(node, lines));
  node.addEventListener('blur', tip.hide);
}

const W = 640;
const H = 300;
const PAD = { top: 16, right: 16, bottom: 48, left: 56 };

function axes(root, chart, scaleY, marks) {
  const grid = svg('g', { class: 'sb-grid' });
  for (const v of marks) {
    const y = scaleY(v);
    grid.append(svg('line', { x1: PAD.left, x2: W - PAD.right, y1: y, y2: y, class: v === 0 ? 'zero' : '' }));
    const label = svg('text', { x: PAD.left - 8, y: y + 4, 'text-anchor': 'end' });
    label.textContent = Math.abs(v) >= 10000 ? `${(v / 1000).toLocaleString('es-ES')} mil` : v.toLocaleString('es-ES');
    grid.append(label);
  }
  root.append(grid);
}

function xLabels(root, labels, xOf) {
  const group = svg('g', { class: 'sb-xlabels' });
  const every = Math.ceil(labels.length / 12);
  labels.forEach((label, i) => {
    if (i % every) return;
    const node = svg('text', { x: xOf(i), y: H - PAD.bottom + 18, 'text-anchor': 'middle' });
    node.textContent = label.length > 12 ? `${label.slice(0, 11)}…` : label;
    group.append(node);
  });
  root.append(group);
}

function barChart(root, chart, tip) {
  const values = chart.series.flatMap((s) => s.values.filter((v) => v !== null));
  const marks = ticks(Math.min(0, ...values), Math.max(0, ...values));
  const [low, high] = [marks[0], marks.at(-1)];
  const scaleY = (v) => PAD.top + (H - PAD.top - PAD.bottom) * (1 - (v - low) / (high - low || 1));
  axes(root, chart, scaleY, marks);
  const band = (W - PAD.left - PAD.right) / chart.labels.length;
  const inner = band * 0.72;
  const width = inner / chart.series.length;
  const bars = svg('g', { class: 'sb-bars' });
  chart.labels.forEach((label, i) => {
    chart.series.forEach((s, k) => {
      const v = s.values[i];
      if (v === null) return;
      const y0 = scaleY(0);
      const y = scaleY(v);
      const rect = svg('rect', {
        x: PAD.left + band * i + (band - inner) / 2 + width * k + 1,
        y: Math.min(y, y0),
        width: Math.max(width - 2, 1),
        height: Math.max(Math.abs(y0 - y), 1),
        rx: Math.min(5, width / 3),
        style: `fill:${COLORS[k % COLORS.length]};--d:${(i * chart.series.length + k) * 28}ms`,
      });
      hoverable(rect, tip, [label, `${chart.series.length > 1 ? `${s.name}: ` : ''}${fmt(v, chart.unit)}`]);
      bars.append(rect);
    });
  });
  root.append(bars);
  xLabels(root, chart.labels, (i) => PAD.left + band * i + band / 2);
}

function lineChart(root, chart, tip) {
  const values = chart.series.flatMap((s) => s.values.filter((v) => v !== null));
  const marks = ticks(Math.min(...values), Math.max(...values));
  const [low, high] = [marks[0], marks.at(-1)];
  const scaleY = (v) => PAD.top + (H - PAD.top - PAD.bottom) * (1 - (v - low) / (high - low || 1));
  axes(root, chart, scaleY, marks);
  const step = chart.labels.length > 1 ? (W - PAD.left - PAD.right - 20) / (chart.labels.length - 1) : 0;
  const xOf = (i) => PAD.left + 10 + step * i + (chart.labels.length > 1 ? 0 : (W - PAD.left - PAD.right) / 2 - 10);
  chart.series.forEach((s, k) => {
    const color = COLORS[k % COLORS.length];
    const points = s.values.map((v, i) => (v === null ? null : [xOf(i), scaleY(v)])).filter(Boolean);
    const path = svg('path', { d: points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' '), class: 'sb-line', style: `stroke:${color}` });
    path.setAttribute('pathLength', '1');
    root.append(path);
    if (chart.series.length === 1 && points.length > 1) {
      const area = svg('path', { d: `${path.getAttribute('d')} L${points.at(-1)[0]},${scaleY(Math.max(low, 0))} L${points[0][0]},${scaleY(Math.max(low, 0))} Z`, class: 'sb-area', style: `fill:${color}` });
      root.insertBefore(area, path);
    }
    s.values.forEach((v, i) => {
      if (v === null) return;
      const dot = svg('circle', { cx: xOf(i), cy: scaleY(v), r: 4.5, class: 'sb-dot', style: `stroke:${color};--d:${i * 40}ms` });
      hoverable(dot, tip, [chart.labels[i], `${chart.series.length > 1 ? `${s.name}: ` : ''}${fmt(v, chart.unit)}`]);
      root.append(dot);
    });
  });
  xLabels(root, chart.labels, xOf);
}

function pieChart(root, chart, tip) {
  const values = chart.series[0].values.map((v) => Math.max(v ?? 0, 0));
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const [cx, cy, r, hole] = [W / 2, H / 2 - 4, 118, 64];
  let angle = -Math.PI / 2;
  const point = (a, radius) => [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
  values.forEach((v, i) => {
    if (!v) return;
    const share = v / total;
    const end = angle + share * Math.PI * 2 - (share === 1 ? 0.0001 : 0);
    const large = end - angle > Math.PI ? 1 : 0;
    const [x1, y1] = point(angle, r);
    const [x2, y2] = point(end, r);
    const [x3, y3] = point(end, hole);
    const [x4, y4] = point(angle, hole);
    const slice = svg('path', {
      d: `M${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} L${x3},${y3} A${hole},${hole} 0 ${large} 0 ${x4},${y4} Z`,
      class: 'sb-slice',
      style: `fill:${COLORS[i % COLORS.length]};--d:${i * 60}ms`,
    });
    hoverable(slice, tip, [chart.labels[i], `${fmt(v, chart.unit)} · ${Math.round(share * 1000) / 10} %`]);
    root.append(slice);
    angle = end;
  });
  const sum = svg('text', { x: cx, y: cy + 6, 'text-anchor': 'middle', class: 'sb-total' });
  sum.textContent = fmt(total === 1 && !values.some(Boolean) ? 0 : total, chart.unit);
  const caption = svg('text', { x: cx, y: cy + 24, 'text-anchor': 'middle', class: 'sb-total-label' });
  caption.textContent = 'total';
  root.append(sum, caption);
}

function legend(chart) {
  const list = el('ul', 'sb-legend');
  const entries = chart.kind === 'pie' ? chart.labels.map((label, i) => [label, i]) : chart.series.length > 1 ? chart.series.map((s, i) => [s.name, i]) : [];
  for (const [label, i] of entries) {
    const item = el('li');
    const swatch = el('i');
    swatch.style.background = COLORS[i % COLORS.length];
    item.append(swatch, el('span', '', label));
    if (chart.kind === 'pie') {
      const total = chart.series[0].values.reduce((a, b) => a + Math.max(b ?? 0, 0), 0) || 1;
      item.append(el('em', '', `${Math.round(((chart.series[0].values[i] ?? 0) / total) * 1000) / 10} %`));
    }
    list.append(item);
  }
  return entries.length ? list : null;
}

function dataTable(chart) {
  const table = el('table', 'sb-table');
  const head = el('tr');
  head.append(el('th', '', ''), ...chart.series.map((s) => el('th', '', s.name)));
  table.append(head);
  chart.labels.forEach((label, i) => {
    const row = el('tr');
    row.append(el('td', '', label), ...chart.series.map((s) => el('td', '', s.values[i] === null ? '—' : fmt(s.values[i], chart.unit))));
    table.append(row);
  });
  const wrap = el('div', 'sb-data');
  wrap.append(table);
  wrap.hidden = true;
  return wrap;
}

// El SVG descargado lleva los colores ya resueltos (fuera de Qlever no existen sus variables de CSS).
function standalone(root) {
  const copy = root.cloneNode(true);
  const originals = root.querySelectorAll('*');
  copy.querySelectorAll('*').forEach((node, i) => {
    const style = getComputedStyle(originals[i]);
    for (const prop of ['fill', 'stroke', 'stroke-width', 'opacity', 'font-size', 'font-family', 'font-weight']) node.style.setProperty(prop, style.getPropertyValue(prop));
    node.style.removeProperty('--d');
    node.removeAttribute('tabindex');
  });
  copy.setAttribute('xmlns', SVG_NS);
  const bg = svg('rect', { width: '100%', height: '100%', fill: getComputedStyle(root.closest('.sb')).backgroundColor || '#fff' });
  copy.prepend(bg);
  return new XMLSerializer().serializeToString(copy);
}

function renderChart(raw) {
  const chart = parseChart(raw);
  if (!chart) return el('p', 'sb-broken', 'No se pudo dibujar el gráfico. Pídelo otra vez.');
  const sub = [chart.unit && `En ${chart.unit}`, chart.source && `Fuente: ${chart.source}`].filter(Boolean).join(' · ');
  const { box, tools } = card('chart', chart.title, sub);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: `sb-svg sb-${chart.kind}`, role: 'group', 'aria-label': chart.title });
  const tip = tooltip(box);
  ({ bar: barChart, line: lineChart, pie: pieChart })[chart.kind](root, chart, tip);
  const plot = el('div', 'sb-plot');
  plot.append(root);
  box.append(plot);
  const key = legend(chart);
  if (key) box.append(key);
  const table = dataTable(chart);
  box.append(table);
  const toggle = toolButton('list', 'Ver datos', () => {
    table.hidden = !table.hidden;
    toggle.querySelector('span:last-child').textContent = table.hidden ? 'Ver datos' : 'Ocultar datos';
  });
  const rows = [['', ...chart.series.map((s) => s.name)], ...chart.labels.map((label, i) => [label, ...chart.series.map((s) => s.values[i] ?? '')])];
  tools.append(
    toggle,
    toolButton('download', 'CSV', () => save(new Blob([toCsv(rows)], { type: 'text/csv' }), `${slug(chart.title, 'datos')}.csv`)),
    toolButton('image', 'Imagen', () => save(new Blob([standalone(root)], { type: 'image/svg+xml' }), `${slug(chart.title, 'grafico')}.svg`)),
  );
  // Se anima al aparecer en pantalla.
  requestAnimationFrame(() => box.classList.add('sb-in'));
  return box;
}

registerBlock({ lang: 'qlever-grafico', building: 'Dibujando el gráfico…', render: renderChart });

/* ---------- Línea de tiempo ---------- */

export function parseTimeline(raw) {
  const data = parseJson(raw);
  const events = (Array.isArray(data?.eventos) ? data.eventos : [])
    .map((e) => ({ when: text(e?.fecha, 40), title: text(e?.titulo, 100), body: text(e?.texto, 320) }))
    .filter((e) => e.when && (e.title || e.body))
    .slice(0, 30);
  return events.length ? { title: text(data.titulo, 90) || 'Línea de tiempo', events } : null;
}

function renderTimeline(raw) {
  const timeline = parseTimeline(raw);
  if (!timeline) return el('p', 'sb-broken', 'No se pudo montar la línea de tiempo. Pídela otra vez.');
  const { box, tools } = card('timeline', timeline.title, `${timeline.events.length} momentos`);
  const list = el('ol', 'sb-events');
  timeline.events.forEach((event, i) => {
    const item = el('li');
    item.style.setProperty('--d', `${i * 70}ms`);
    item.append(el('time', '', event.when));
    const body = el('div');
    if (event.title) body.append(el('strong', '', event.title));
    if (event.body) body.append(el('p', '', event.body));
    item.append(body);
    list.append(item);
  });
  box.append(list);
  const rows = [['Fecha', 'Hecho', 'Detalle'], ...timeline.events.map((e) => [e.when, e.title, e.body])];
  tools.append(toolButton('download', 'CSV', () => save(new Blob([toCsv(rows)], { type: 'text/csv' }), `${slug(timeline.title, 'linea-de-tiempo')}.csv`)));
  requestAnimationFrame(() => box.classList.add('sb-in'));
  return box;
}

registerBlock({ lang: 'qlever-linea', building: 'Ordenando la línea de tiempo…', render: renderTimeline });

/* ---------- Guía paso a paso con casillas ---------- */

export function parseSteps(raw) {
  const data = parseJson(raw);
  const steps = (Array.isArray(data?.pasos) ? data.pasos : [])
    .map((s) => (typeof s === 'string' ? { title: text(s, 140), body: '' } : { title: text(s?.titulo, 140), body: text(s?.texto, 500) }))
    // La app numera los pasos: si la IA ya puso «1.» o «Paso 1:» delante, se quita.
    .map((s) => ({ ...s, title: s.title.replace(/^(?:paso\s*)?\d+\s*[.):-]\s*/i, '') }))
    .filter((s) => s.title)
    .slice(0, 25);
  const ingredients = (Array.isArray(data?.ingredientes) ? data.ingredientes : Array.isArray(data?.materiales) ? data.materiales : [])
    .map((item) => text(item, 120)).filter(Boolean).slice(0, 30);
  return steps.length ? { title: text(data.titulo, 90) || 'Paso a paso', time: text(data.tiempo, 40), servings: text(data.raciones, 40), ingredients, steps } : null;
}

function renderSteps(raw, { message } = {}) {
  const guide = parseSteps(raw);
  if (!guide) return el('p', 'sb-broken', 'No se pudo montar la guía. Pídela otra vez.');
  const key = slug(guide.title, 'pasos');
  const done = new Set(message?.checks?.[key] ?? []);
  const sub = [guide.time && `Tiempo aproximado: ${guide.time}`, guide.servings && `Para ${guide.servings.replace(/^para\s+/i, '')}`].filter(Boolean).join(' · ');
  const { box, tools } = card('steps', guide.title, sub || `${guide.steps.length} pasos`);
  const bar = el('div', 'sb-progress');
  const fill = el('i');
  const count = el('span');
  bar.append(fill, count);
  const list = el('ol', 'sb-steps');
  const update = () => {
    const share = done.size / guide.steps.length;
    fill.style.width = `${share * 100}%`;
    count.textContent = done.size === guide.steps.length ? '¡Hecho! Todos los pasos completados' : `${done.size} de ${guide.steps.length} hechos`;
    box.classList.toggle('sb-complete', done.size === guide.steps.length);
  };
  guide.steps.forEach((step, i) => {
    const item = el('li');
    item.style.setProperty('--d', `${i * 50}ms`);
    const label = el('label');
    const check = el('input');
    check.type = 'checkbox';
    check.checked = done.has(i);
    item.classList.toggle('done', check.checked);
    check.addEventListener('change', () => {
      if (check.checked) done.add(i);
      else done.delete(i);
      item.classList.toggle('done', check.checked);
      update();
      if (message) {
        message.checks = { ...(message.checks ?? {}), [key]: [...done] };
        app.persist?.();
      }
    });
    const body = el('div');
    body.append(el('strong', '', `${i + 1}. ${step.title}`));
    if (step.body) body.append(el('p', '', step.body));
    label.append(check, body);
    item.append(label);
    list.append(item);
  });
  // Ingredientes (o materiales): una lista que también se puede ir tachando.
  if (guide.ingredients.length) {
    const wrap = el('div', 'sb-ingredients');
    wrap.append(el('h4', '', 'Ingredientes'));
    const ul = el('ul');
    const have = new Set(message?.checks?.[`${key}-ing`] ?? []);
    guide.ingredients.forEach((name, i) => {
      const li = el('li');
      li.style.setProperty('--d', `${i * 30}ms`);
      const label = el('label');
      const check = el('input');
      check.type = 'checkbox';
      check.checked = have.has(i);
      li.classList.toggle('done', check.checked);
      check.addEventListener('change', () => {
        if (check.checked) have.add(i);
        else have.delete(i);
        li.classList.toggle('done', check.checked);
        if (message) {
          message.checks = { ...(message.checks ?? {}), [`${key}-ing`]: [...have] };
          app.persist?.();
        }
      });
      label.append(check, el('span', '', name));
      li.append(label);
      ul.append(li);
    });
    wrap.append(ul);
    box.append(wrap);
  }
  box.append(bar, list);
  tools.append(toolButton('copy', 'Copiar', async () => {
    const shopping = guide.ingredients.length ? `Ingredientes:\n${guide.ingredients.map((x) => `- ${x}`).join('\n')}\n\n` : '';
    const plain = `${guide.title}\n\n${shopping}${guide.steps.map((s, i) => `${i + 1}. ${s.title}${s.body ? `\n   ${s.body}` : ''}`).join('\n')}`;
    try {
      await navigator.clipboard.writeText(plain);
      notify('Guía copiada.');
    } catch {
      notify('No se pudo copiar.');
    }
  }));
  update();
  requestAnimationFrame(() => box.classList.add('sb-in'));
  return box;
}

registerBlock({ lang: 'qlever-pasos', building: 'Preparando la guía paso a paso…', render: renderSteps });

/* ---------- Tablas: copiar y descargar ---------- */

function tableRows(table) {
  return [...table.rows].map((row) => [...row.cells].map((cell) => cell.textContent.trim()));
}

function decorateTables(md) {
  for (const wrap of md.querySelectorAll('.table-wrap')) {
    if (wrap.dataset.tools || wrap.closest('.sb')) continue;
    wrap.dataset.tools = '1';
    const table = wrap.querySelector('table');
    if (!table || table.rows.length < 2) continue;
    const bar = el('div', 'sb-table-tools');
    bar.append(
      toolButton('copy', 'Copiar tabla', async () => {
        try {
          await navigator.clipboard.writeText(tableRows(table).map((r) => r.join('\t')).join('\n'));
          notify('Tabla copiada: pégala en Excel, Sheets o Docs.');
        } catch {
          notify('No se pudo copiar.');
        }
      }),
      toolButton('download', 'CSV', () => save(new Blob([toCsv(tableRows(table))], { type: 'text/csv' }), 'tabla.csv')),
    );
    wrap.after(bar);
  }
}

on('reply', ({ reply }) => decorateTables(reply.md));
