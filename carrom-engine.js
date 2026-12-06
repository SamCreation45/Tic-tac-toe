// Carrom physics + rules. Pure functions, deterministic (only + - * / and sqrt), so every phone gets the same result.
// Board: 800 x 800 units, origin top-left. White ("X", room creator) shoots from the bottom, Black ("O") from the top.
export const W = 800, R_COIN = 17, R_STR = 23, POCKET_R = 28;
export const FR = 0.991, VMAX = 14, STEP_MS = 1000 / 180;
export const POCKETS = [[4, 4], [W - 4, 4], [4, W - 4], [W - 4, W - 4]];
export const BASE_Y = { X: W - 120, O: 120 };
export const SX_MIN = 160, SX_MAX = 640;
const COIN_E = 0.9, WALL_E = 0.8, MAX_STEPS = 4000;
const r2 = (v) => Math.round(v * 100) / 100;

export function initialCoins() {
  const c = [{ t: "q", x: 400, y: 400, on: 1 }];
  for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3;
    c.push({ t: k % 2 ? "b" : "w", x: r2(400 + 34.6 * Math.cos(a)), y: r2(400 + 34.6 * Math.sin(a)), on: 1 }); }
  for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6 + Math.PI / 12;
    c.push({ t: k % 2 ? "b" : "w", x: r2(400 + 69.5 * Math.cos(a)), y: r2(400 + 69.5 * Math.sin(a)), on: 1 }); }
  return c;
}

export function makeSim(coins, shot) {
  const bodies = coins.map((c, i) => ({ id: i, t: c.t, x: c.x, y: c.y, vx: 0, vy: 0, r: R_COIN, m: 1, on: !!c.on }));
  bodies.push({ id: "s", t: "s", x: shot.x, y: shot.y, vx: shot.vx, vy: shot.vy, r: R_STR, m: 1.6, on: true });
  return { bodies, pocketed: [], steps: 0 };
}

export function settled(sim) {
  if (sim.steps >= MAX_STEPS) return true;
  for (const b of sim.bodies) if (b.on && (b.vx !== 0 || b.vy !== 0)) return false;
  return true;
}

export function step(sim) {
  const b = sim.bodies;
  for (const p of b) {
    if (!p.on) continue;
    p.x += p.vx; p.y += p.vy; p.vx *= FR; p.vy *= FR;
    if (p.vx * p.vx + p.vy * p.vy < 0.0064) { p.vx = 0; p.vy = 0; }
    for (const pk of POCKETS) {                       // pockets first, so corner pieces fall in
      const dx = p.x - pk[0], dy = p.y - pk[1];
      if (dx * dx + dy * dy < POCKET_R * POCKET_R) { p.on = false; p.vx = 0; p.vy = 0; sim.pocketed.push(p.id); break; }
    }
    if (!p.on) continue;
    if (p.x < p.r) { p.x = p.r; p.vx = -p.vx * WALL_E; } else if (p.x > W - p.r) { p.x = W - p.r; p.vx = -p.vx * WALL_E; }
    if (p.y < p.r) { p.y = p.r; p.vy = -p.vy * WALL_E; } else if (p.y > W - p.r) { p.y = W - p.r; p.vy = -p.vy * WALL_E; }
  }
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < b.length; i++) {
      const a = b[i]; if (!a.on) continue;
      for (let j = i + 1; j < b.length; j++) {
        const c = b[j]; if (!c.on) continue;
        const dx = c.x - a.x, dy = c.y - a.y, rr = a.r + c.r, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = rr - d, tm = a.m + c.m;
        a.x -= nx * ov * (c.m / tm); a.y -= ny * ov * (c.m / tm);
        c.x += nx * ov * (a.m / tm); c.y += ny * ov * (a.m / tm);
        const vn = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (vn < 0) {
          const jn = (-(1 + COIN_E) * vn) / (1 / a.m + 1 / c.m);
          a.vx -= (jn * nx) / a.m; a.vy -= (jn * ny) / a.m; c.vx += (jn * nx) / c.m; c.vy += (jn * ny) / c.m;
        }
      }
    }
  sim.steps++;
}

export function strikerBlocked(coins, x, y) {
  for (const c of coins) if (c.on) { const dx = c.x - x, dy = c.y - y; const m = R_STR + R_COIN; if (dx * dx + dy * dy < m * m) return true; }
  return false;
}

const DIRS = [[1, 0], [0.866, 0.5], [0.5, 0.866], [0, 1], [-0.5, 0.866], [-0.866, 0.5], [-1, 0], [-0.866, -0.5], [-0.5, -0.866], [0, -1], [0.5, -0.866], [0.866, -0.5]];
function findFree(coins) {
  const free = (x, y) => coins.every((c) => !c.on || (c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) >= 36 * 36);
  if (free(400, 400)) return [400, 400];
  for (const rad of [40, 80, 120, 160, 200, 240]) for (const d of DIRS) { const x = 400 + d[0] * rad, y = 400 + d[1] * rad; if (free(x, y)) return [x, y]; }
  return [400, 400];
}

// prev = { coins, queen }; me = "X" | "O" (who shot). queen: "board" | "pendX" | "pendO" | "X" | "O" (who covered it)
export function resolve(prev, sim, me) {
  const other = me === "X" ? "O" : "X", myT = me === "X" ? "w" : "b", oppT = me === "X" ? "b" : "w";
  const coins = prev.coins.map((c, i) => { const b = sim.bodies[i]; return { t: c.t, x: r2(b.x), y: r2(b.y), on: b.on ? 1 : 0 }; });
  const potted = sim.pocketed.filter((id) => id !== "s");
  const strikerIn = sim.pocketed.includes("s");
  const ownPotted = potted.filter((id) => coins[id].t === myT);
  const queenPotted = potted.some((id) => coins[id].t === "q");
  const ownLeftBefore = prev.coins.filter((c) => c.t === myT && c.on).length;
  const qi = coins.findIndex((c) => c.t === "q"), pend = "pend" + me;
  const putBack = (idx) => { const p = findFree(coins); coins[idx].x = p[0]; coins[idx].y = p[1]; coins[idx].on = 1; };
  let queen = prev.queen, keep = false, msg = "";

  if (strikerIn) {
    msg = "Foul: striker pocketed.";
    if (queenPotted || queen === pend) { putBack(qi); queen = "board"; }
    let idx = -1; coins.forEach((c, i) => { if (c.t === myT && !c.on) idx = i; });
    if (idx >= 0) { putBack(idx); msg += " One coin goes back."; }
  } else {
    if (queenPotted) {
      if (ownPotted.length > 0 || ownLeftBefore === 0) { queen = me; msg = "Queen covered!"; }
      else { queen = pend; keep = true; msg = "Queen is down. Cover it with your next shot."; }
    } else if (queen === pend) {
      if (ownPotted.length > 0) { queen = me; msg = "Queen covered!"; }
      else { putBack(qi); queen = "board"; msg = "Queen not covered. Back to the center."; }
    }
    if (ownPotted.length > 0) keep = true;
    const ownAllOff = coins.every((c) => c.t !== myT || !c.on);
    if (ownAllOff && ownPotted.length > 0 && queen !== "X" && queen !== "O") {
      putBack(ownPotted[ownPotted.length - 1]); keep = false; msg = "Pocket the queen before your last coin.";
    }
  }
  const done = (t) => coins.every((c) => c.t !== t || !c.on);
  let winner = "";
  if (queen === "X" || queen === "O") { if (done(myT)) winner = me; else if (done(oppT)) winner = other; }
  if (winner) msg = "All coins cleared!";
  return { coins, queen, keep: keep && !winner, winner, msg };
}
