// Each singer's color, and small helpers both screens use. The TV loads this, so no ?. or ??.
export const COLORS = ['#ff8a70', '#ffd05a', '#8fe0b0', '#8ecbff', '#d3a8ff', '#ffa9cf', '#c9e265', '#ffb25e', '#7fe3e0', '#f4ead2'];
export const colorOf = (id) => COLORS[(id - 1) % COLORS.length];
export const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const tag = (id, name) => `<b class="tag" style="background:${colorOf(id)}">${esc(name)}</b>`;
