// Every game the party can pick. `v` is the game's file version (see the README),
// `sideways` means its phone screen is a landscape pad.
export const GAMES = [
  { key: 'canadian-driver', v: 2, name: 'Canadian Driver', min: 1, max: 4, sideways: true, alt: 'A red kart flying off a ramp over water, with three more karts behind it and pine trees along the track.', about: 'Kart racing. Tilt your phone to steer, drift the corners and hit the ramps, or end up in the water.' },
  { key: 'cards', v: 7, name: 'Not Uno', min: 2, max: 10, alt: 'A hand of colorful playing cards fanned out over a red Christmas tablecloth.', about: 'A color-matching card game. The TV is the table, and your hand stays on your phone.' },
  { key: 'bingo', v: 3, name: 'Bingo', min: 1, max: 12, alt: 'A bingo card marked with pink ink, with numbered bingo balls around it on a blue table.', about: 'The classic. The TV calls the numbers, and you mark your own card on your phone.' },
  { key: 'clatter', v: 2, name: 'Clatter', min: 1, max: 8, alt: 'Big cream and colored dice tumbling over a bright orange table.', about: 'A dice game. Roll five dice from your phone, keep the good ones and fill your scorecard.' },
  { key: 'mud-season', v: 2, name: 'Mud Season', min: 1, max: 4, sideways: true, alt: 'A dirt bike rider in a woolly hat flying off a muddy ramp, with birch trees and snowy hills under a pink sky.', about: 'Dirt bike racing. Tilt your phone to balance over the jumps, and mind the mud.' },
  { key: 'goat-rodeo', v: 2, name: 'Goat Rodeo', min: 1, max: 4, sideways: true, alt: 'A huge red goat in a straw cowboy hat in a hedge maze, with smaller goats and a goose running from it.', about: 'A hedge maze battle. Grab the hat, butt the others out, and mind the geese.' },
  { key: 'hopscotch', v: 1, name: 'Hopscotch', min: 1, max: 8, alt: 'A grid of letters in pink, yellow, blue and green sidewalk chalk, with a line joining some of them into a word.', about: 'A word game. Three minutes to spell all you can from sixteen touching letters.' },
  { key: 'karaoke', v: 2, name: 'Karaoke', min: 1, max: 12, alt: 'A big cream and coral microphone in a spotlight, in front of green stage curtains, with a mirror ball above.', about: 'A singalong, not a contest. Find karaoke videos on your phone, join the line and sing when the TV calls you up.' },
  { key: 'kitchen-party', v: 1, name: 'Kitchen Party', min: 1, max: 2, alt: 'A dancer with red curls, a striped sweater and yellow rubber boots, arms up in a kitchen strung with party lights.', about: 'A dance game. Follow Dot’s moves while your phone’s camera watches, to our tune or a song you own.' },
  { key: 'road-hockey', v: 1, name: 'Road Hockey', min: 1, max: 1, alt: 'A stick-figure goalie in a red net on a snowy street at dusk, stretching for an orange ball.', about: 'A camera test. Your phone watches you move, and you’re the goalie on the TV.' },
];
export const MAX_PARTY = Math.max(...GAMES.map((g) => g.max));
export const gameOf = (key) => GAMES.find((g) => g.key === key) || null;

// How many can play, and what that means for a party this size.
export const range = (game) => (game.max === 1 ? '1 player' : game.min === 1 ? `1 to ${game.max} players` : `${game.min} to ${game.max} players`);
export function fit(game, size) {
  if (size < game.min) return { ok: false, note: game.min === 1 ? range(game) : `Needs ${game.min} players` };
  const over = size - game.max;
  return { ok: true, note: over > 0 ? `${game.max} ${game.max === 1 ? 'plays' : 'play'}, ${over} ${over === 1 ? 'sits' : 'sit'} out` : range(game) };
}

// Who gets to play when there isn't room for everyone: whoever has played least,
// then whoever joined first. So people who sat out go first next time.
export function chooseSeats(players, max) {
  return players.slice().sort((a, b) => a.plays - b.plays || a.id - b.id).slice(0, max).map((p) => p.id);
}

// Colors carry over into the games that have a color picker, by index. Their lists disagree
// about number 6 (pink or teal), so the party leaves it out.
export const COLORS = [
  { i: 0, name: 'Red', color: '#ff5a43', ink: '#2b0703' }, { i: 1, name: 'Orange', color: '#ff9526', ink: '#331700' },
  { i: 2, name: 'Yellow', color: '#ffdc33', ink: '#2e2500' }, { i: 3, name: 'Green', color: '#3fd077', ink: '#03290f' },
  { i: 4, name: 'Blue', color: '#5a9dff', ink: '#021433' }, { i: 5, name: 'Purple', color: '#b17bff', ink: '#1a0433' },
  { i: 7, name: 'White', color: '#ffffff', ink: '#2a2433' },
];
export const colorOf = (i) => COLORS.find((c) => c.i === i) || COLORS[0];
export function pickColor(wanted, taken) {
  const start = Math.max(0, COLORS.findIndex((c) => c.i === wanted));
  for (let n = 0; n < COLORS.length; n++) {
    const { i } = COLORS[(start + n) % COLORS.length];
    if (!taken.includes(i)) return i;
  }
  return COLORS[start].i; // more people than colors
}
