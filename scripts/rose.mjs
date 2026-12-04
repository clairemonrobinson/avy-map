// Reads UAC danger and problem roses from their PNG images.
// Each rose is drawn as three raised octagonal rings (inner = above 9,500 ft,
// middle = 8,000 to 9,500 ft, outer = below 8,000 ft) split into 8 aspects.
// Along a ray from the centre we look for runs of the flat top-face colours
// (the shaded sides and outline colours are ignored) and take the three
// outermost runs as lower, mid and upper.

export const DANGER_PALETTE = [
  ['0', [192, 192, 192]], // no rating (little or no snow)
  ['1', [80, 184, 72]],   // Low
  ['2', [255, 242, 0]],   // Moderate
  ['3', [247, 148, 30]],  // Considerable
  ['4', [237, 28, 36]],   // High
  ['5', [35, 31, 32]],    // Extreme
];
export const PROBLEM_PALETTE = [
  ['0', [192, 192, 192]], // not part of the problem
  ['1', [68, 187, 238]],  // problem present
];

const ASPECTS = 8;

function classify(p, palette, tol2) {
  let best = null, bd = Infinity;
  for (const [name, c] of palette) {
    const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
    if (d < bd) { bd = d; best = name; }
  }
  return bd <= tol2 ? best : null;
}

// img: {width, height, data (RGBA)}; returns {rows:[[upper x8],[mid x8],[lower x8]], unsure: n}
export function readRose(img, { cx, cy, maxR, palette, tol = 22, conservative = 1 }) {
  const tol2 = tol * tol;
  const px = (x, y) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return [255, 255, 255];
    const k = (y * img.width + x) * 4;
    return [img.data[k], img.data[k + 1], img.data[k + 2]];
  };
  const minRun = maxR * 0.035;
  const rows = [[], [], []];
  let unsure = 0;
  for (let s = 0; s < ASPECTS; s++) {
    const votes = [{}, {}, {}];
    for (const da of [-15, -10, -5, 0, 5, 10, 15]) {
      const a = (s * 45 + da - 90) * Math.PI / 180;
      const runs = []; let cur = null;
      for (let r = 0; r < maxR; r += 0.5) {
        const t = classify(px(cx + r * Math.cos(a), cy + r * Math.sin(a)), palette, tol2);
        if (t !== null && cur && cur.t === t && r - cur.end <= 0.6) cur.end = r;
        else if (t !== null) { if (cur) runs.push(cur); cur = { t, start: r, end: r }; }
      }
      if (cur) runs.push(cur);
      const big = runs.filter(u => u.end - u.start >= minRun);
      if (big.length < 3) continue;
      const [up, mid, low] = big.slice(-3);
      [up, mid, low].forEach((u, ring) => { votes[ring][u.t] = (votes[ring][u.t] || 0) + 1; });
    }
    for (let ring = 0; ring < 3; ring++) {
      const sorted = Object.entries(votes[ring]).sort((a, b) => b[1] - a[1]);
      if (!sorted.length) { rows[ring].push(conservative); unsure++; continue; }
      const [val, n] = sorted[0];
      const total = sorted.reduce((t, x) => t + x[1], 0);
      if (n / total < 0.6) {
        // not sure: lean conservative and take the most serious reading seen
        unsure++;
        rows[ring].push(Math.max(...sorted.map(x => +x[0])));
      } else rows[ring].push(+val);
    }
  }
  // Rotate to the map's column order: N NE E SE S SW W NW (already in that order)
  return { rows, unsure };
}
