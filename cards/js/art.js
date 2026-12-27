// Card faces, drawn as SVG. Every color also has its own shape, so nobody has to
// tell red from green to play.

export const PAINT = { red: '#f4483c', yellow: '#ffc01f', green: '#2fb55d', blue: '#4189f7' };
const INK = '#1d1730', STOCK = '#fffdf8';

const burst = Array.from({ length: 24 }, (_, i) => {
  const r = i % 2 ? 41 : 34, a = (i * Math.PI) / 12;
  return `${(r * Math.sin(a)).toFixed(1)},${(r * Math.cos(a)).toFixed(1)}`;
}).join(' ');
// Each is centered on 0,0 and about 80 across.
const SHAPES = {
  red: '<circle r="37"/>',
  yellow: `<polygon points="${burst}" stroke-linejoin="round"/>`,
  green: '<rect x="-33" y="-33" width="66" height="66" rx="7"/>',
  blue: '<rect x="-31" y="-31" width="62" height="62" rx="6" transform="rotate(45)"/>',
};
export const shape = (color, fill = INK) => `<svg viewBox="-46 -46 92 92" aria-hidden="true"><g fill="${fill}">${SHAPES[color]}</g></svg>`;

const line = `fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"`;
const GLYPHS = {
  // A hop over the next player, and two arrows passing each other.
  skip: `<path ${line} d="M-21 9C-19-23 17-23 20 5M8-3 20 7 27-8"/><circle cy="13" r="6.5" fill="${INK}"/>`,
  reverse: `<path ${line} d="M-20-9H19M8-20 20-9 8 2M20 12H-19M-8 1-20 12-8 23"/>`,
};
const text = (label, size, extra = '') => `<text text-anchor="middle" font-size="${size}" y="${size * 0.355}" fill="${INK}" ${extra}>${label}</text>`;

function glyph(kind, size) {
  if (GLYPHS[kind]) return `<g transform="scale(${size / 58})">${GLYPHS[kind]}</g>`;
  const label = kind === 'draw2' ? '+2' : kind === 'wild4' ? '+4' : String(kind);
  // A line under 6 and 9 tells them apart upside down.
  const under = kind === 6 || kind === 9 ? `<rect x="${-size * 0.22}" y="${size * 0.43}" width="${size * 0.44}" height="${size * 0.09}" rx="${size * 0.04}" fill="${INK}"/>` : '';
  return text(label, size) + under;
}

const four = (scale, gap) => Object.keys(PAINT).map((color, i) => (
  `<g transform="translate(${i % 2 ? gap : -gap} ${i < 2 ? -gap : gap}) scale(${scale})" fill="${PAINT[color]}">${SHAPES[color]}</g>`)).join('');

// `chosen` is the color picked for a wild that has been played.
export function cardFace(card, chosen) {
  const wild = card.color === null;
  const color = card.color || chosen;
  let middle, corner;
  if (!wild) {
    middle = `<g fill="${STOCK}">${SHAPES[color]}</g>${glyph(card.kind, card.kind === 'draw2' ? 44 : 56)}`;
    corner = glyph(card.kind, card.kind === 'draw2' ? 21 : 25);
  } else {
    const plate = card.kind === 'wild4' ? `<circle r="21" fill="${STOCK}"/>${glyph('wild4', 28)}` : '';
    middle = color ? `<g fill="${STOCK}">${SHAPES[color]}</g>${card.kind === 'wild4' ? glyph('wild4', 44) : four(0.27, 13)}` : four(0.46, 20) + plate;
    corner = card.kind === 'wild4' ? text('+4', 21, color ? '' : `style="fill:${STOCK}"`) : four(0.12, 5.5);
  }
  return `<svg class="card" viewBox="0 0 100 150" aria-hidden="true">
<rect x=".75" y=".75" width="98.5" height="148.5" rx="12" fill="${STOCK}" stroke="${INK}" stroke-opacity=".28" stroke-width="1.5"/>
<rect x="6" y="6" width="88" height="138" rx="8" fill="${color ? PAINT[color] : INK}"/>
<g transform="translate(50 77)">${middle}</g>
<g transform="translate(22 23)">${corner}</g><g transform="translate(78 127) rotate(180)">${corner}</g></svg>`;
}

export const cardBack = () => `<svg class="card" viewBox="0 0 100 150" aria-hidden="true">
<rect x=".75" y=".75" width="98.5" height="148.5" rx="12" fill="${STOCK}" stroke="${INK}" stroke-opacity=".28" stroke-width="1.5"/>
<rect x="6" y="6" width="88" height="138" rx="8" fill="${INK}"/>
<g transform="translate(50 75)">${four(0.4, 18)}</g></svg>`;

const KIND_NAMES = { skip: 'skip', reverse: 'reverse', draw2: '+2', wild: 'wild', wild4: 'wild +4' };
export const cardName = (card) => [card.color, KIND_NAMES[card.kind] || card.kind].filter((x) => x !== null).join(' ');
