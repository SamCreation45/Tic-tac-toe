// Draws a classic Synco-style carrom board on a canvas (wood frame, cream playing surface, red/black markings).
import { W, R_COIN, R_STR, POCKET_R, POCKETS } from "./carrom-engine.js";
export const F = 56;                 // wooden frame width (board units)
export const TOTAL = W + 2 * F;

function seeded(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }

export function makeBg(px) {
  const c = document.createElement("canvas"); c.width = c.height = px;
  const g = c.getContext("2d"); g.scale(px / TOTAL, px / TOTAL);
  const rnd = seeded(11);
  // wooden frame
  let gr = g.createLinearGradient(0, 0, TOTAL, TOTAL);
  gr.addColorStop(0, "#6b3414"); gr.addColorStop(0.5, "#4b230d"); gr.addColorStop(1, "#6a3313");
  g.fillStyle = gr; g.beginPath(); g.roundRect(0, 0, TOTAL, TOTAL, 22); g.fill();
  for (let i = 0; i < 90; i++) { g.strokeStyle = "rgba(255,200,140," + (0.03 + rnd() * 0.06) + ")"; g.lineWidth = 0.8 + rnd() * 1.6;
    const y = rnd() * TOTAL; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(TOTAL * 0.3, y + rnd() * 8 - 4, TOTAL * 0.7, y + rnd() * 8 - 4, TOTAL, y + rnd() * 6 - 3); g.stroke(); }
  g.strokeStyle = "#a8683a"; g.lineWidth = 3; g.beginPath(); g.roundRect(7, 7, TOTAL - 14, TOTAL - 14, 17); g.stroke();
  g.strokeStyle = "#2a1206"; g.lineWidth = 4; g.strokeRect(F - 6, F - 6, W + 12, W + 12);
  // playing surface
  g.save(); g.translate(F, F);
  gr = g.createLinearGradient(0, 0, W, W); gr.addColorStop(0, "#f4e3b4"); gr.addColorStop(1, "#ecd29a");
  g.fillStyle = gr; g.fillRect(0, 0, W, W);
  for (let i = 0; i < 150; i++) { g.strokeStyle = "rgba(150,100,40," + (0.04 + rnd() * 0.1) + ")"; g.lineWidth = 0.7 + rnd() * 1.8;
    const y = rnd() * W, x = rnd() * W * 0.4; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 200, y + rnd() * 6 - 3, x + 420, y + rnd() * 6 - 3, x + 400 + rnd() * 400, y + rnd() * 4 - 2); g.stroke(); }
  gr = g.createRadialGradient(W / 2, W / 2, W * 0.35, W / 2, W / 2, W * 0.75); gr.addColorStop(0, "rgba(120,70,20,0)"); gr.addColorStop(1, "rgba(120,70,20,0.2)");
  g.fillStyle = gr; g.fillRect(0, 0, W, W);
  const ink = "#1b1b1b", red = "#b8242a";
  g.lineCap = "round"; g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(12, 12, W - 24, W - 24);
  g.lineWidth = 1.6; g.strokeStyle = red; g.strokeRect(18, 18, W - 36, W - 36);
  // baselines + end circles, one per side
  for (let k = 0; k < 4; k++) {
    g.save(); g.translate(W / 2, W / 2); g.rotate((k * Math.PI) / 2); g.translate(-W / 2, -W / 2);
    const y = W - 120;
    g.strokeStyle = ink; g.lineWidth = 2.4; g.beginPath(); g.moveTo(172, y - 18); g.lineTo(628, y - 18); g.moveTo(172, y + 18); g.lineTo(628, y + 18); g.stroke();
    for (const x of [160, 640]) {
      g.beginPath(); g.arc(x, y, 22, 0, 7); g.stroke();
      g.fillStyle = red; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.lineWidth = 1.4; g.stroke();
    }
    g.restore();
  }
  // corner arrows (diagonal + bow)
  for (let k = 0; k < 4; k++) {
    g.save(); g.translate(W / 2, W / 2); g.rotate((k * Math.PI) / 2); g.translate(-W / 2, -W / 2);
    g.strokeStyle = ink; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(40, 40); g.lineTo(170, 170); g.stroke();
    g.strokeStyle = red; g.lineWidth = 2.6; g.beginPath(); g.arc(0, 0, 196, 0.55, 1.02); g.stroke();
    g.strokeStyle = ink; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 212, 0.62, 0.95); g.stroke();
    g.restore();
  }
  // center design
  g.save(); g.translate(W / 2, W / 2);
  g.strokeStyle = ink; g.lineWidth = 2.6; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke();
  g.strokeStyle = red; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 91, 0, 7); g.stroke();
  for (let k = 0; k < 8; k++) { g.save(); g.rotate((k * Math.PI) / 4); g.fillStyle = "rgba(184,36,42,.14)"; g.strokeStyle = red; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(0, -66, 13, 27, 0, 0, 7); g.fill(); g.stroke(); g.restore(); }
  g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 38, 0, 7); g.stroke();
  g.fillStyle = "rgba(184,36,42,.2)"; g.fill();
  g.restore();
  g.restore();
  // pockets
  for (const [px0, py0] of POCKETS) {
    const x = F + px0, y = F + py0;
    g.fillStyle = "#2a1206"; g.beginPath(); g.arc(x, y, POCKET_R + 8, 0, 7); g.fill();
    const pg = g.createRadialGradient(x, y, 4, x, y, POCKET_R + 2); pg.addColorStop(0, "#000"); pg.addColorStop(1, "#1d1d1d");
    g.fillStyle = pg; g.beginPath(); g.arc(x, y, POCKET_R + 2, 0, 7); g.fill();
    g.strokeStyle = "#8a5a2a"; g.lineWidth = 3; g.stroke();
  }
  return c;
}

function disc(g, x, y, r, c1, c2) {
  g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.ellipse(x + 2.5, y + 3.5, r, r * 0.92, 0, 0, 7); g.fill();
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}
function rings(g, x, y, r, col) {
  g.strokeStyle = col; g.lineWidth = 1.3;
  g.beginPath(); g.arc(x, y, r * 0.74, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, r * 0.46, 0, 7); g.stroke();
}

// items: { bodies:[{t,x,y,on}], striker:{x,y}|null, flip, aim:{ux,uy,power,px,py}|null, blocked }
export function paint(ctx, px, bg, items) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, px, px); ctx.drawImage(bg, 0, 0);
  const s = px / TOTAL; ctx.setTransform(s, 0, 0, s, F * s, F * s);
  const P = (x, y) => (items.flip ? [W - x, W - y] : [x, y]);
  for (const b of items.bodies) {
    if (!b.on) continue;
    const [x, y] = P(b.x, b.y);
    if (b.t === "w") { disc(ctx, x, y, R_COIN, "#fffdf3", "#d8ccaa"); rings(ctx, x, y, R_COIN, "rgba(90,70,30,.35)"); }
    else if (b.t === "b") { disc(ctx, x, y, R_COIN, "#5a5a5a", "#0c0c0c"); rings(ctx, x, y, R_COIN, "rgba(255,255,255,.2)"); }
    else { disc(ctx, x, y, R_COIN, "#ec545a", "#8a1016"); rings(ctx, x, y, R_COIN, "rgba(255,255,255,.35)"); ctx.fillStyle = "rgba(255,255,255,.4)"; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7); ctx.fill(); }
  }
  if (items.striker) {
    const [x, y] = P(items.striker.x, items.striker.y);
    if (items.aim) { // aim guide
      const ux = items.flip ? -items.aim.ux : items.aim.ux, uy = items.flip ? -items.aim.uy : items.aim.uy, len = 70 + items.aim.power * 330;
      ctx.setLineDash([14, 10]); ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + ux * len, y + uy * len); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#ffd34d"; ctx.beginPath(); ctx.arc(x + ux * len, y + uy * len, 7, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(184,36,42,.9)"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - ux * (20 + items.aim.power * 90), y - uy * (20 + items.aim.power * 90)); ctx.stroke();
    }
    disc(ctx, x, y, R_STR, "#ffffff", "#8fb7e3"); rings(ctx, x, y, R_STR, "rgba(40,90,150,.5)");
    ctx.strokeStyle = "rgba(40,90,150,.6)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.stroke();
    if (items.blocked) { ctx.strokeStyle = "#e0262e"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, R_STR + 4, 0, 7); ctx.stroke(); }
  }
  if (items.aim) { // power bar in the frame
    const bx = W / 2 - 110, by = W + 18;
    ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(bx, by, 220, 14);
    const pg = ctx.createLinearGradient(bx, 0, bx + 220, 0); pg.addColorStop(0, "#52d86a"); pg.addColorStop(0.6, "#ffd34d"); pg.addColorStop(1, "#e0262e");
    ctx.fillStyle = pg; ctx.fillRect(bx, by, 220 * items.aim.power, 14);
    ctx.strokeStyle = "#e8c46a"; ctx.lineWidth = 2; ctx.strokeRect(bx, by, 220, 14);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
