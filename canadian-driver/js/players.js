// Names and colours. `ink` is the text colour that reads on top of `color`.
export const COLORS = [
  { name: 'Red', color: '#ff4b3e', ink: '#2b0703' },
  { name: 'Orange', color: '#ff8f1f', ink: '#331700' },
  { name: 'Yellow', color: '#ffdc33', ink: '#2e2500' },
  { name: 'Green', color: '#35cf70', ink: '#03290f' },
  { name: 'Blue', color: '#3d8bff', ink: '#021433' },
  { name: 'Purple', color: '#a463ff', ink: '#1a0433' },
  { name: 'Pink', color: '#ff86cd', ink: '#380a26' },
  { name: 'White', color: '#f8f5ef', ink: '#2a2433' },
];

export const NAME_LENGTH = 10;

export function cleanName(raw) {
  const text = String(raw == null ? '' : raw).replace(/[\p{C}\s]+/gu, ' ').trim();
  return Array.from(text).slice(0, NAME_LENGTH).join('').trim();
}

// The colour asked for, or the next free one along if somebody has it already.
export function pickColor(wanted, taken) {
  const start = Number.isInteger(wanted) && COLORS[wanted] ? wanted : 0;
  for (let i = 0; i < COLORS.length; i++) {
    const c = (start + i) % COLORS.length;
    if (!taken.includes(c)) return c;
  }
  return start;
}

// How a player appears everywhere. No name given? Go by the colour.
export function makeLook(name, color) {
  return { ...COLORS[color], colorName: COLORS[color].name, name: cleanName(name) || COLORS[color].name };
}

export const ordinal = (n) => ['1st', '2nd', '3rd', '4th'][n - 1];
