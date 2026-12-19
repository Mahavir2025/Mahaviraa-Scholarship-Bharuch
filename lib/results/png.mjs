// Canvas architecture adapted from Genius 360. Fixed marketing pixels are never edited.
import { resultArtwork } from './artwork.mjs';
import { pendingLabel } from './contracts.mjs';

const font = '"Mahaviraa Gujarati", "Nirmala UI", "Gujarati Sangam MN", Arial, "Noto Sans Gujarati", Shruti, sans-serif';
const navy = '#111c54';
const graphemes = new Intl.Segmenter('gu', { granularity: 'grapheme' });

function measureName(context, text) {
  const metrics = context.measureText(text);
  const left = Math.max(0, metrics.actualBoundingBoxLeft);
  return { text, left, width: left + Math.max(metrics.width, metrics.actualBoundingBoxRight),
    ascent: metrics.actualBoundingBoxAscent, descent: metrics.actualBoundingBoxDescent };
}

function drawName(context, name) {
  const { x, y, width, height } = resultArtwork.name;
  const units = Array.from(graphemes.segment(name), ({ segment }) => segment);
  const middle = Math.ceil(units.length / 2);
  const spaces = units.flatMap((unit, index) => unit === ' ' ? [index] : [])
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
  const splits = spaces.length ? spaces : [middle];
  function draw(lines) {
    const total = lines.reduce((sum, line) => sum + line.ascent + line.descent, 0) + 7 * (lines.length - 1);
    if (total > height || lines.some(line => line.width > width)) return false;
    let top = y + (height - total) / 2;
    for (const line of lines) {
      context.fillText(line.text, x + line.left, top + line.ascent);
      top += line.ascent + line.descent + 7;
    }
    return true;
  }
  context.textAlign = 'left';
  for (let size = 72; size >= 48; size--) {
    context.font = `800 ${size}px ${font}`;
    if (draw([measureName(context, name)])) return;
  }
  for (let size = 50; size >= 4; size--) {
    context.font = `800 ${size}px ${font}`;
    if (draw([measureName(context, name)])) return;
    for (const split of splits) {
      if (draw([measureName(context, units.slice(0, split).join('').trimEnd()),
        measureName(context, units.slice(split).join('').trimStart())])) return;
    }
  }
  throw new Error('Student name cannot fit');
}

function fit(context, value, size, width, weight) {
  context.font = `${weight} ${size}px ${font}`;
  const measured = context.measureText(value).width;
  if (measured > width) context.font = `${weight} ${Math.max(4, Math.floor(size * width / measured))}px ${font}`;
}

function drawFitted(context, value, x, baseline, size, width, weight = 800) {
  fit(context, value, size, width, weight);
  context.fillText(value, x, baseline, width);
}

function drawCenteredRowText(context, value, x, centerY, size, width, weight = 800) {
  fit(context, value, size, width, weight);
  const { actualBoundingBoxAscent, actualBoundingBoxDescent } = context.measureText(value);
  context.fillText(value, x, centerY + (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2, width);
}

export function paintResult(context, result, artwork) {
  if (result.status !== 'declared' || artwork.status !== 'available' || result.publication !== artwork.publication ||
      typeof artwork.sample !== 'boolean') throw new Error('Declared result and matching artwork required');
  const { panel, name, identity, cards } = resultArtwork;
  context.save();
  context.beginPath(); context.rect(panel.x, panel.y, panel.width, panel.height); context.clip();
  context.textBaseline = 'alphabetic';
  context.textAlign = 'left';
  context.fillStyle = '#576586';
  context.fillRect(name.dividerX - 1, name.y + 8, 2, name.height - 16);
  context.fillStyle = navy;
  drawCenteredRowText(context, 'Student Name', name.labelX, name.y + name.height / 2, 31, name.dividerX - name.labelX - 26, 700);
  drawName(context, result.name);

  context.fillStyle = '#ddebfd';
  context.beginPath(); context.roundRect(identity.x, identity.y, identity.width, identity.height, 21); context.fill();
  context.fillStyle = '#63769b';
  context.fillRect(identity.dividerX - 1, identity.y + 14, 2, identity.height - 28);
  context.fillStyle = navy;
  const centerY = identity.y + identity.height / 2;
  drawCenteredRowText(context, 'Seat Number', 127, centerY, 30, 205, 700);
  drawCenteredRowText(context, result.seat, 350, centerY, 51, identity.dividerX - 374);
  drawCenteredRowText(context, 'Standard', 831, centerY, 30, 156, 700);
  drawCenteredRowText(context, result.admissionStandard, 1008, centerY, 51, identity.x + identity.width - 1031);

  const final = result.publication === 'final';
  const values = [
    { label: 'Marks Obtained', value: String(result.marks), bg: '#0f2f63', fg: '#ffffff', size: 142, detail: 'out of 100' },
    { label: 'Scholarship Percentage', value: final ? result.scholarship ?? pendingLabel : pendingLabel, bg: '#fdf0e4', fg: '#7a2b13', size: 64 },
    { label: 'Rank', value: final && result.rank !== null ? String(result.rank) : pendingLabel, bg: '#e1f5eb', fg: '#0c503c', size: 64 },
  ];
  const width = (cards.width - cards.gap * 2) / 3;
  context.textAlign = 'center';
  values.forEach(({ label, value, bg, fg, size, detail }, index) => {
    const x = cards.x + (width + cards.gap) * index, center = x + width / 2;
    context.fillStyle = bg;
    context.beginPath(); context.roundRect(x, cards.y, width, cards.height, 21); context.fill();
    context.fillStyle = fg;
    drawFitted(context, label, center, cards.y + (detail ? 43 : 51), 34, width - 34, 700);
    drawFitted(context, value, center, cards.y + (detail ? 166 : 149), value === pendingLabel ? 50 : size, width - 42);
    if (detail) drawFitted(context, detail, center, cards.y + 211, 40, width - 38, 700);
  });
  if (artwork.sample || artwork.localPreview) {
    context.save();
    context.translate(707, 1030); context.rotate(-0.16);
    context.globalAlpha = 0.12; context.fillStyle = '#bc1426'; context.font = `700 156px ${font}`;
    context.fillText(artwork.sample ? 'SAMPLE' : 'NON-OFFICIAL', 0, 0, panel.width - 40); context.restore();
    context.fillStyle = '#a31b2d'; context.textAlign = 'right';
    drawFitted(context, artwork.sample ? 'SAMPLE · FICTIONAL RESULT' : 'LOCAL TEST · NON-OFFICIAL RESULT', panel.x + panel.width - 10, panel.y + panel.height - 3, 18, panel.width - 20);
  }
  context.restore();
}

export async function createResultPng(result, artwork, template) {
  if (artwork.status !== 'available' || artwork.width !== resultArtwork.width || artwork.height !== resultArtwork.height) {
    throw new Error('Artwork unavailable');
  }
  const revision = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await template.arrayBuffer()))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
  if (revision !== artwork.revision) throw new Error('Artwork changed');
  const url = URL.createObjectURL(template);
  try {
    const image = new Image(); image.src = url;
    await Promise.all([image.decode(), document.fonts.load(`800 72px ${font}`, result.name), document.fonts.ready]);
    if (image.naturalWidth !== resultArtwork.width || image.naturalHeight !== resultArtwork.height) throw new Error('Artwork dimensions');
    const canvas = document.createElement('canvas');
    canvas.width = resultArtwork.width; canvas.height = resultArtwork.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.drawImage(image, 0, 0);
    paintResult(context, result, artwork);
    return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG generation failed')), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

export function resultFilename(result, sample, localPreview = false) {
  return `Mahaviraa-Result-${result.seat.replace(/[^a-zA-Z0-9-]/g, '_')}${sample ? '-SAMPLE' : localPreview ? '-NON-OFFICIAL' : ''}.png`;
}
