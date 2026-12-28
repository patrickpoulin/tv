// Names and colours. `ink` is the text colour that reads on top of `color`, `dark` its shaded side.
// The order matches Canadian Driver's, because the two share the choice saved on your phone.
export const COLORS = [
  { name: 'Red', color: '#e5322d', dark: '#a51c22', ink: '#fff8ea' },
  { name: 'Orange', color: '#ff8412', dark: '#c25700', ink: '#2b140a' },
  { name: 'Yellow', color: '#ffd21f', dark: '#d39a00', ink: '#2b140a' },
  { name: 'Green', color: '#1fa04b', dark: '#0f6b31', ink: '#fff8ea' },
  { name: 'Blue', color: '#2b6cf0', dark: '#1745a8', ink: '#fff8ea' },
  { name: 'Purple', color: '#7a3ee0', dark: '#4e1fa3', ink: '#fff8ea' },
  { name: 'Teal', color: '#12b3b0', dark: '#077a7c', ink: '#2b140a' },
  { name: 'White', color: '#fffdf6', dark: '#cfc4b6', ink: '#2b140a' },
];

export const NAME_LENGTH = 10;
export const BOT_NAMES = ['Beaver', 'Moose', 'Loon', 'Porcupine'];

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
  return Object.assign({}, COLORS[color], { colorName: COLORS[color].name, name: cleanName(name) || COLORS[color].name });
}

export const ordinal = (n) => ['1st', '2nd', '3rd', '4th'][n - 1];
