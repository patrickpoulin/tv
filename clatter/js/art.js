// Dice and the title, as HTML. A die is 1em across, so font-size sets how big it is.
export const COLORS = [
  { name: 'Red', color: '#d3271f' }, { name: 'Blue', color: '#2263d1' }, { name: 'Green', color: '#17814a' }, { name: 'Purple', color: '#7a39c4' },
  { name: 'Pink', color: '#d62582' }, { name: 'Teal', color: '#0b7f8c' }, { name: 'Brown', color: '#80471d' }, { name: 'Black', color: '#3b3440' },
];

const A = 27, B = 50, C = 73; // left, middle, right
const PIPS = [
  [], [[B, B]], [[A, C], [C, A]], [[A, C], [B, B], [C, A]], [[A, A], [C, A], [A, C], [C, C]],
  [[A, A], [C, A], [B, B], [A, C], [C, C]], [[A, A], [C, A], [A, B], [C, B], [A, C], [C, C]],
];
// 0 is a blank die, for before the first roll.
export const die = (n, kind = '') => `<svg class="die ${kind}" viewBox="0 0 100 106" aria-hidden="true"><rect class="edge" y="6" width="100" height="100" rx="21"/><rect class="face" width="100" height="100" rx="21"/>${
  PIPS[n].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${n === 1 ? 13 : 10.5}"/>`).join('')}</svg>`;

const TILT = [-7, 4, -3, 8, -5, 6, -8];
export const logo = () => Array.from('Clatter').map((l, i) => `<span style="transform:translateY(${i % 2 ? 0.05 : -0.03}em) rotate(${TILT[i]}deg)">${l}</span>`).join('');
