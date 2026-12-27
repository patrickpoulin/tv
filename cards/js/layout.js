// Finds the biggest cards that fit a whole hand on the phone without scrolling.
// Cards may overlap, but at least 44% of each one's width shows, and its top corner always does.
export function fitHand(count, width, height) {
  let best = null;
  for (let w = 132; w >= 34; w -= 2) {
    const h = w * 1.5;
    for (const [showX, showY] of [[1.06, 1.05], [0.72, 1.05], [0.72, 0.6], [0.44, 0.6], [0.44, 0.38]]) {
      const stepX = w * showX, stepY = h * showY;
      const perRow = Math.min(count, Math.floor((width - w) / stepX) + 1);
      if (perRow < 1) continue;
      const rows = Math.ceil(count / perRow);
      if (h + (rows - 1) * stepY > height) continue;
      // Prefer larger cards, but not at any price: what you can see and tap matters most.
      const score = Math.min(stepX, w) * Math.sqrt(w * Math.min(1, showY));
      if (!best || score > best.score) best = { score, width: w, height: h, stepX, perRow, stepY, rows };
    }
  }
  best ??= { width: 34, height: 51, stepX: 15, perRow: Math.max(1, Math.floor((width - 34) / 15) + 1), stepY: 20 };
  const rows = Math.ceil(count / best.perRow);
  return { ...best, rows, total: best.height + (rows - 1) * best.stepY };
}
