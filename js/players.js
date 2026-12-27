// The four seats. `ink` is the text colour that reads on top of `color`.
export const PLAYERS = [
  { name: 'Red', color: '#ff4b3e', ink: '#2b0703' },
  { name: 'Yellow', color: '#ffc52e', ink: '#2e2000' },
  { name: 'Blue', color: '#3d8bff', ink: '#021433' },
  { name: 'Purple', color: '#b06cff', ink: '#1c0435' },
];

export const ordinal = (n) => ['1st', '2nd', '3rd', '4th'][n - 1];
