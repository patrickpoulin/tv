// Chalk colors, squares and the title. The player colors are the party's, by number.
export const COLORS = ['#ff7a66', '#ffa64d', '#ffe066', '#7be09a', '#82bcff', '#c79bff', '#ff9dc6', '#ffffff'];

const CHALKS = ['pink', 'yellow', 'blue', 'green'];
const chalkAt = (at) => CHALKS[((at % 4) + Math.floor(at / 4) * 2) % 4]; // no color touches itself along a side
const label = (tile) => tile[0].toUpperCase() + tile.slice(1);

// One square of the grid, to go in an element that's 1em across.
export const square = (tile, at) => `<span class="chalk ${chalkAt(at)}"></span><span class="chalk white"></span><b class="${tile.length > 1 ? 'two' : ''}">${label(tile)}</b>`;

const HOP = [0, -0.12, -0.02, -0.14, 0, -0.12, -0.02, -0.14, 0];
export const logo = () => Array.from('Hopscotch').map((l, i) => `<span style="transform:translateY(${HOP[i]}em) rotate(${i % 2 ? 4 : -3}deg)">${l}</span>`).join('');
