// Balls and cards, as HTML. Sizes are in em, so font-size sets how big they are.
import { FREE, LETTERS, PATTERNS, letterOf } from './rules.js?v=3';

export const INKS = [
  { name: 'Pink', color: '#e0218a' }, { name: 'Blue', color: '#2f7bf0' }, { name: 'Green', color: '#17a35b' },
  { name: 'Orange', color: '#f0701a' }, { name: 'Purple', color: '#8a3fd1' }, { name: 'Red', color: '#dc2a2a' },
];

export const ball = (n) => {
  const letter = letterOf(n);
  return `<div class="ball ball-${letter}" aria-label="${letter} ${n}"><div><span>${letter}</span><b>${n}</b></div></div>`;
};
// A ball with one character on it, for the title and the code.
export const plainBall = (text, letter) => `<div class="ball ball-${letter}" aria-hidden="true"><div><b class="one">${text}</b></div></div>`;
export const logo = () => Array.from(LETTERS).map((l) => plainBall(l, l)).join('');

const star = '<svg class="star" viewBox="-10 -10 20 20" aria-hidden="true"><path d="M0-9.5 2.8-3.3 9.5-2.6 4.5 1.9 5.9 8.5 0 5.1-5.9 8.5-4.5 1.9-9.5-2.6-2.8-3.300z"/></svg>';
export const heading = () => Array.from(LETTERS).map((l) => `<span class="letter ball-${l}"><b>${l}</b></span>`).join('');
// No two dabs land quite the same way.
export const dabStyle = (cell, n) => `transform:translate(${((n * 7 + cell) % 9) - 4}%,${((n * 5 + cell * 3) % 9) - 4}%) rotate(${(n * 37 + cell * 50) % 360}deg)`;
export const square = (n, cell) => (cell === FREE ? star : `<b>${n}</b>`) + `<i class="dab" style="${dabStyle(cell, n)}"></i>`;

export const cardHtml = (card, marks, won) => heading() + card.map((n, cell) => {
  const classes = ['cell', marks.includes(cell) && 'on', won.includes(cell) && 'won'].filter(Boolean).join(' ');
  return `<div class="${classes}">${square(n, cell)}</div>`;
}).join('');

// A little grid showing what to fill in to win. A line can go several ways, so one is drawn.
const example = { line: [10, 11, 12, 13, 14] };
export function patternIcon(key) {
  const on = example[key] || PATTERNS[key].ways[0];
  const squares = Array.from({ length: 25 }, (_, i) => `<rect x="${(i % 5) * 10 + 1}" y="${Math.floor(i / 5) * 10 + 1}" width="8" height="8" rx="1.5"${on.includes(i) ? ' class="on"' : ''}/>`);
  return `<svg class="pattern" viewBox="0 0 50 50" aria-hidden="true">${squares.join('')}</svg>`;
}
