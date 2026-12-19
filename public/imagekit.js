// Piezas comunes del estudio de imágenes: iconos, pintar un SVG a cualquier tamaño, descargas y avisos de plan.
// Una «imagen» aquí es { prompt, svg, src, meta }: sale igual de un mensaje del chat que de la galería.
import * as backend from './backend.js';
import * as billing from './billing.js';
import { featureMessage, getFormat, getStyle } from './imageprompt.js';
import { ICONS, dataUrlToBlob, notify, openMenu } from './ui.js';

Object.assign(ICONS, {
  sparkle: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1-5.1-1.9 5.1-1.9z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  gallery: '<rect x="3.5" y="3.5" width="7.5" height="9" rx="2"/><rect x="13" y="3.5" width="7.5" height="5.5" rx="2"/><rect x="3.5" y="14.5" width="7.5" height="6" rx="2"/><rect x="13" y="11" width="7.5" height="9.5" rx="2"/>',
  shuffle: '<path d="M4 7h3.5c4.5 0 4.5 10 9 10H20M4 17h3.5c1.6 0 2.6-1.3 3.4-3M13.6 10c.8-1.7 1.8-3 3.4-3H20M17.5 4.5L20 7l-2.5 2.5M17.5 14.5L20 17l-2.5 2.5"/>',
  play: '<circle cx="12" cy="12" r="8.5"/><path d="M10.2 8.8l5 3.2-5 3.2z"/>',
  zoomIn: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4M8.5 11h5M11 8.5v5"/>',
  zoomOut: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4M8.5 11h5"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  wand: '<path d="M4.5 19.5l10-10M13 6.5l1.5-3 1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5z"/>',
  vector: '<path d="M6 18L18 6"/><rect x="3.5" y="15.5" width="5" height="5" rx="1.2"/><rect x="15.5" y="3.5" width="5" height="5" rx="1.2"/><path d="M6 6h6M18 18v-6"/>',
  layers: '<path d="M12 4l8.5 4.5L12 13 3.5 8.5z"/><path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5"/>',
  send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
});

export const svgUrl = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(Object.assign(new Error('No se pudo pintar la imagen.'), { code: 'broken' }));
    img.src = src;
  });
}

// Medidas de una imagen: las de su formato (las antiguas eran cuadradas).
export function sizeOf(meta = {}) {
  const { w, h } = getFormat(meta.format);
  return { w, h };
}

// Pinta el SVG a `w`×`h` en un lienzo (con fondo blanco salvo que sea transparente).
export async function rasterize(svg, w, h, transparent = false) {
  const sized = svg.replace(/<svg\b([^>]*)>/i, (tag, attrs) => `<svg${attrs.replace(/\s(width|height)="[^"]*"/g, '')} width="${w}" height="${h}">`);
  const img = await loadImage(svgUrl(sized));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!transparent) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

const toBlob = (canvas) => new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('sin imagen'))), 'image/png'));

function slug(text) {
  const base = (text || 'imagen').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return base.slice(0, 40).replace(/-$/, '') || 'imagen';
}

async function save(blob, name) {
  try {
    await backend.saveFile(blob, name);
  } catch (err) {
    if (err?.code !== 'declined') notify(err?.message?.includes('descargas') ? err.message : 'No se pudo descargar la imagen.');
  }
}

// Lo que no incluye el plan: aviso corto y la ventana de planes.
export function lockedFeature(feature) {
  notify(featureMessage(billing.currentPlan().id, feature));
  billing.openPlans();
}

const fmtSize = (w, h) => `${w.toLocaleString('es-ES')} × ${h.toLocaleString('es-ES')}`;

// Menú de descarga de una imagen: PNG normal, PNG grande (hasta el lado que permite el plan) y SVG vectorial o animado.
export function openDownloads(anchor, item) {
  const { w, h } = sizeOf(item.meta);
  const name = slug(item.meta?.title || item.prompt);
  const transparent = Boolean(item.meta?.transparent);
  const png = (scale) => async () => {
    try {
      const canvas = await rasterize(item.svg, Math.round(w * scale), Math.round(h * scale), transparent);
      await save(await toBlob(canvas), `qlever-${name}-${canvas.width}x${canvas.height}.png`);
    } catch {
      notify('No se pudo preparar la imagen para descargarla.');
    }
  };
  // Imágenes antiguas: solo queda la miniatura guardada (o la imagen entera si el chat sigue abierto).
  if (!item.svg) {
    const ext = item.src?.startsWith('data:image/png') ? 'png' : 'jpg';
    return openMenu(anchor, [{ label: `Descargar ${ext.toUpperCase()}`, icon: 'download', onClick: () => save(dataUrlToBlob(item.src), `qlever-${name}.${ext}`) }]);
  }
  const side = billing.currentPlan().image.side;
  const big = Math.min(side, 4096) / Math.max(w, h);
  const svgItem = {
    label: item.meta?.animated ? 'SVG animado' : 'SVG vectorial',
    icon: 'vector',
    // Se vuelve a limpiar por si lo guardado se hubiera tocado: el archivo puede abrirse fuera de Qlever.
    onClick: () => save(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${backend.cleanSvg(item.svg, { animated: Boolean(item.meta?.animated) })}`], { type: 'image/svg+xml' }), `qlever-${name}.svg`),
  };
  const items = [
    { label: `PNG · ${fmtSize(w, h)}${item.meta?.animated ? ' · fotograma' : ''}`, icon: 'download', onClick: png(1) },
    big > 1
      ? { label: `PNG grande · ${fmtSize(Math.round(w * big), Math.round(h * big))}`, icon: 'expand', onClick: png(big) }
      : { label: 'PNG grande · desde Plus', icon: 'lock', onClick: () => { notify(`Tu plan ${billing.currentPlan().name} descarga hasta ${side.toLocaleString('es-ES')} px. Con Plus llegas a 2.048 px y con Pro a 4.096 px.`); billing.openPlans(); } },
  ];
  if (item.meta?.animated) items.unshift(svgItem);
  else items.push(svgItem);
  openMenu(anchor, items);
}

// Etiqueta breve de las opciones con las que se dibujó: «Acuarela · 16:9».
export function optionsLabel(meta = {}) {
  const parts = [getStyle(meta.style).label, getFormat(meta.format).id];
  if (meta.transparent) parts.push('Sin fondo');
  if (meta.animated) parts.push('Animada');
  if (meta.hd) parts.push('Alta definición');
  return parts.join(' · ');
}
