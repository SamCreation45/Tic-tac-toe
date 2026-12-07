// Pastel "flower" Ludo board (cream board, pink / blue / yellow / green yards, smiling flower tokens).
import { PATH, COLORS, SAFE, PLAYER_COLOR, HOME, TOKENS_PER_PLAYER } from "./ludo-engine.js";
export const UNITS = 17;                       // 15 cells + 1 cell frame on every side
const PAL = {
  pink:   { strong: "#ef7fa8", mid: "#f7a8c4", soft: "#fcd5e3", ink: "#c2477a" },
  blue:   { strong: "#6f9be0", mid: "#9dbdf0", soft: "#d3e2fa", ink: "#3f6bb8" },
  yellow: { strong: "#f2b630", mid: "#f7cf6a", soft: "#fdeab5", ink: "#b9810c" },
  green:  { strong: "#86b86a", mid: "#aed093", soft: "#d9ecc9", ink: "#58853f" },
};
const CREAM = "#fffaf2", LINE = "#e6c9b5";
function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }

export function slotPos(color, k) {
  const [ox, oy] = COLORS[color].yard, s = [[1.7, 1.7], [4.3, 1.7], [1.7, 4.3], [4.3, 4.3]][k];
  return [ox + s[0], oy + s[1]];
}
function posAt(pl, k, p) {
  if (p < 0) return slotPos(PLAYER_COLOR[pl], k);
  if (p >= HOME) return [7.2 + 0.6 * k, pl === "X" ? 6.85 : 8.15];
  const c = p <= 50 ? PATH[(COLORS[PLAYER_COLOR[pl]].start + p) % 52] : COLORS[PLAYER_COLOR[pl]].home[p - 51];
  return [c[0] + 0.5, c[1] + 0.5];
}
export function tokenPos(pl, k, p) {             // p may be fractional while hopping
  const p0 = Math.floor(p), f = p - p0;
  const a = posAt(pl, k, p0);
  if (f === 0) return a;
  const b = posAt(pl, k, p0 + 1);
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - (p0 >= 0 ? Math.sin(f * Math.PI) * 0.22 : 0)];
}

function star(g, x, y, r, fill) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fillStyle = fill; g.fill();
}
function heart(g, x, y, s, fill) {
  g.beginPath(); g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.5, y - s * 1.1, x, y - s * 0.35);
  g.bezierCurveTo(x + s * 0.5, y - s * 1.1, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
  g.fillStyle = fill; g.fill();
}
export function flower(g, x, y, r, pal, opts = {}) {
  g.save(); g.globalAlpha = opts.alpha ?? 1;
  if (!opts.noShadow) { g.fillStyle = "rgba(90,50,40,.22)"; g.beginPath(); g.ellipse(x + r * 0.08, y + r * 0.22, r * 1.0, r * 0.85, 0, 0, 7); g.fill(); }
  const n = opts.petals ?? 6;
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n - Math.PI / 2, px = x + Math.cos(a) * r * 0.58, py = y + Math.sin(a) * r * 0.58;
    g.fillStyle = pal.mid; g.strokeStyle = pal.strong; g.lineWidth = r * 0.1;
    g.beginPath(); g.ellipse(px, py, r * 0.46, r * 0.46, 0, 0, 7); g.fill(); g.stroke();
  }
  g.fillStyle = "#fff4c8"; g.strokeStyle = pal.ink; g.lineWidth = r * 0.09; g.beginPath(); g.arc(x, y, r * 0.52, 0, 7); g.fill(); g.stroke();
  if (opts.face !== false) {
    g.fillStyle = "#6a3a2e"; g.beginPath(); g.arc(x - r * 0.18, y - r * 0.08, r * 0.065, 0, 7); g.arc(x + r * 0.18, y - r * 0.08, r * 0.065, 0, 7); g.fill();
    g.strokeStyle = "#6a3a2e"; g.lineWidth = r * 0.06; g.lineCap = "round"; g.beginPath(); g.arc(x, y + r * 0.04, r * 0.17, 0.25, Math.PI - 0.25); g.stroke();
    g.fillStyle = "rgba(255,120,150,.45)"; g.beginPath(); g.arc(x - r * 0.33, y + r * 0.1, r * 0.09, 0, 7); g.arc(x + r * 0.33, y + r * 0.1, r * 0.09, 0, 7); g.fill();
  }
  g.restore();
}
function leaf(g, x, y, a, s) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = "#9fc77f"; g.strokeStyle = "#6f9a52"; g.lineWidth = 0.03;
  g.beginPath(); g.ellipse(0, 0, s, s * 0.42, 0, 0, 7); g.fill(); g.stroke(); g.restore();
}

export function makeBg(px) {
  const c = document.createElement("canvas"); c.width = c.height = px;
  const g = c.getContext("2d"), u = px / UNITS; g.scale(u, u);
  const rnd = rng(5);
  let gr = g.createLinearGradient(0, 0, UNITS, UNITS); gr.addColorStop(0, "#fff4e6"); gr.addColorStop(1, "#fbe3d2");
  g.fillStyle = gr; g.beginPath(); g.roundRect(0.1, 0.1, UNITS - 0.2, UNITS - 0.2, 0.9); g.fill();
  g.strokeStyle = "#efcdb5"; g.lineWidth = 0.14; g.stroke();
  // dotted vine border with leaves
  g.fillStyle = "#e0a58a";
  for (let i = 0; i < 64; i++) { const t = i / 64, L = UNITS - 1.1; for (const [x, y] of [[0.55 + t * L, 0.55], [0.55 + t * L, UNITS - 0.55], [0.55, 0.55 + t * L], [UNITS - 0.55, 0.55 + t * L]]) { g.beginPath(); g.arc(x, y, 0.045, 0, 7); g.fill(); } }
  for (let i = 0; i < 26; i++) { const t = 1.6 + rnd() * (UNITS - 3.2), side = Math.floor(rnd() * 4), o = 0.55 + (rnd() - 0.5) * 0.22, a = rnd() * 6.28;
    const [x, y] = side === 0 ? [t, o] : side === 1 ? [t, UNITS - o] : side === 2 ? [o, t] : [UNITS - o, t]; leaf(g, x, y, a, 0.17);
    if (i % 4 === 0) { g.fillStyle = ["#f7a8c4", "#9dbdf0", "#f7cf6a", "#c9a8ec"][i % 4 === 0 ? (i / 4) % 4 : 0]; g.beginPath(); g.arc(x + 0.1, y, 0.09, 0, 7); g.fill(); g.fillStyle = "#e0a58a"; } }
  // title
  g.font = "700 0.92px Pacifico, 'Brush Script MT', 'Segoe Script', cursive"; g.textAlign = "center"; g.textBaseline = "middle";
  g.lineWidth = 0.12; g.strokeStyle = "#fff"; g.strokeText("Kali Ludo", UNITS / 2, 0.58); g.fillStyle = "#e8639a"; g.fillText("Kali Ludo", UNITS / 2, 0.58);
  g.save(); g.translate(1, 1);                     // cell coordinates from here on
  // yards
  for (const [name, def] of Object.entries(COLORS)) {
    const [ox, oy] = def.yard, p = PAL[name];
    g.fillStyle = p.soft; g.strokeStyle = p.strong; g.lineWidth = 0.16; g.beginPath(); g.roundRect(ox + 0.2, oy + 0.2, 5.6, 5.6, 0.9); g.fill(); g.stroke();
    g.fillStyle = "rgba(255,255,255,.65)"; g.strokeStyle = p.mid; g.lineWidth = 0.06; g.beginPath(); g.roundRect(ox + 0.9, oy + 0.9, 4.2, 4.2, 0.7); g.fill(); g.stroke();
    for (let k = 0; k < 4; k++) { const [sx, sy] = [[1.7, 1.7], [4.3, 1.7], [1.7, 4.3], [4.3, 4.3]][k];
      g.fillStyle = "rgba(255,255,255,.85)"; g.strokeStyle = p.mid; g.lineWidth = 0.05; g.beginPath(); g.arc(ox + sx, oy + sy, 0.62, 0, 7); g.fill(); g.stroke();
      const playing = name === "pink" || name === "yellow";           // slots that real tokens use stay empty
      if (!playing || k >= TOKENS_PER_PLAYER) flower(g, ox + sx, oy + sy, 0.5, p, { alpha: playing ? 0.45 : 0.95, noShadow: playing }); }
  }
  // cross cells
  const homeCells = {}; for (const [name, def] of Object.entries(COLORS)) def.home.forEach((h) => (homeCells[h.join()] = name));
  const startCells = {}; for (const [name, def] of Object.entries(COLORS)) startCells[PATH[def.start].join()] = name;
  for (let r = 0; r < 15; r++) for (let x = 0; x < 15; x++) {
    const inCenter = x >= 6 && x <= 8 && r >= 6 && r <= 8, inArm = (x >= 6 && x <= 8) || (r >= 6 && r <= 8);
    if (!inArm || inCenter) continue;
    const key = x + "," + r; let fill = CREAM;
    if (homeCells[key]) fill = PAL[homeCells[key]].mid; else if (startCells[key]) fill = PAL[startCells[key]].soft;
    g.fillStyle = fill; g.strokeStyle = LINE; g.lineWidth = 0.05; g.fillRect(x, r, 1, 1); g.strokeRect(x, r, 1, 1);
  }
  PATH.forEach((cell, i) => { if (SAFE.has(i)) star(g, cell[0] + 0.5, cell[1] + 0.5, 0.3, startCells[cell.join()] ? PAL[startCells[cell.join()]].strong : "#e9b27c"); });
  // entrance arrows
  const arrow = (x, y, dx, dy, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x + dx * 0.3, y + dy * 0.3); g.lineTo(x - dx * 0.2 - dy * 0.28, y - dy * 0.2 + dx * 0.28); g.lineTo(x - dx * 0.2 + dy * 0.28, y - dy * 0.2 - dx * 0.28); g.closePath(); g.fill(); };
  arrow(7.5, 0.5, 0, 1, PAL.pink.strong); arrow(14.5, 7.5, -1, 0, PAL.blue.strong); arrow(7.5, 14.5, 0, -1, PAL.yellow.strong); arrow(0.5, 7.5, 1, 0, PAL.green.strong);
  // center
  const tri = (pts, col) => { g.fillStyle = col; g.strokeStyle = "#fff"; g.lineWidth = 0.07; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); g.stroke(); };
  tri([[6, 6], [9, 6], [7.5, 7.5]], PAL.pink.mid); tri([[9, 6], [9, 9], [7.5, 7.5]], PAL.blue.mid);
  tri([[6, 9], [9, 9], [7.5, 7.5]], PAL.yellow.mid); tri([[6, 6], [6, 9], [7.5, 7.5]], PAL.green.mid);
  heart(g, 7.5, 7.5, 0.26, "#f06a9a");
  g.restore();
  // corner flowers + bow
  const big = [[1.15, 1.15, "pink"], [UNITS - 1.15, 1.15, "blue"], [1.15, UNITS - 1.15, "green"], [UNITS - 1.15, UNITS - 1.15, "yellow"]];
  for (const [x, y, n] of big) { leaf(g, x + (x < 8 ? 0.9 : -0.9), y + (y < 8 ? 0.2 : -0.2), x < 8 ? 0.3 : 2.8, 0.5); flower(g, x, y, 1.0, n === "blue" ? { mid: "#c9b0ee", strong: "#9a7ad0", ink: "#6b4fa8" } : PAL[n], { petals: 7, noShadow: false }); }
  const bx = UNITS / 2, by = UNITS - 0.52;
  g.fillStyle = "#f7a8c4"; g.strokeStyle = "#e8639a"; g.lineWidth = 0.07;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(bx, by); g.bezierCurveTo(bx + s * 0.6, by - 0.55, bx + s * 1.25, by - 0.35, bx + s * 1.1, by + 0.05); g.bezierCurveTo(bx + s * 1.25, by + 0.4, bx + s * 0.6, by + 0.5, bx, by); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(bx, by + 0.1); g.lineTo(bx + s * 0.6, by + 0.5); g.lineTo(bx + s * 0.35, by + 0.52); g.lineTo(bx, by + 0.2); g.fill(); g.stroke(); }
  g.fillStyle = "#ef7fa8"; g.beginPath(); g.arc(bx, by, 0.22, 0, 7); g.fill(); g.stroke();
  return c;
}

// tokens: [{ pl, k, p, glow }]  (p may be fractional)   t: time in ms (for the pulse)
export function paint(ctx, px, bg, tokens, t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, px, px); ctx.drawImage(bg, 0, 0);
  const s = px / UNITS; ctx.setTransform(s, 0, 0, s, s, s);
  const items = tokens.map((o) => ({ ...o, pos: tokenPos(o.pl, o.k, o.p) }));
  const groups = {};
  items.forEach((o) => { if (o.p >= 0 && o.p < HOME && Number.isInteger(o.p)) (groups[o.pos.map((v) => v.toFixed(2)).join()] ||= []).push(o); });
  Object.values(groups).forEach((arr) => { if (arr.length > 1) arr.forEach((o, i) => { o.pos = [o.pos[0] + (i - (arr.length - 1) / 2) * 0.34, o.pos[1]]; o.small = true; }); });
  items.sort((a, b) => a.pos[1] - b.pos[1]);
  for (const o of items) {
    const pal = PAL[PLAYER_COLOR[o.pl]], r = o.p < 0 ? 0.52 : o.p >= HOME ? 0.27 : o.small ? 0.3 : 0.4;
    if (o.glow) {
      const pulse = 0.5 + 0.5 * Math.sin(t / 160);
      ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 0.1; ctx.beginPath(); ctx.arc(o.pos[0], o.pos[1], r * 1.35 + pulse * 0.1, 0, 7); ctx.stroke();
      ctx.strokeStyle = pal.strong; ctx.lineWidth = 0.07; ctx.beginPath(); ctx.arc(o.pos[0], o.pos[1], r * 1.35 + pulse * 0.1, 0, 7); ctx.stroke();
    }
    flower(ctx, o.pos[0], o.pos[1], r, pal, {});
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
