// Mini Indian Ludo rules: 15x15 board, 52-cell circuit, 2 players (X = pink, O = yellow), 2 tokens each.
// Token progress p: -1 = in yard, 0..50 = on the circuit (0 = its start cell), 51..55 = home column, 56 = home (finished).
export const TOKENS_PER_PLAYER = 2;        // change to 4 for full Ludo
export const HOME = 56;

function buildPath() {                       // clockwise list of the 52 track cells, then reversed (these boards run counter-clockwise)
  const c = [[7, 0], [8, 0]];
  for (let r = 1; r <= 5; r++) c.push([8, r]);
  for (let x = 9; x <= 14; x++) c.push([x, 6]);
  c.push([14, 7], [14, 8]);
  for (let x = 13; x >= 9; x--) c.push([x, 8]);
  for (let r = 9; r <= 14; r++) c.push([8, r]);
  c.push([7, 14], [6, 14]);
  for (let r = 13; r >= 9; r--) c.push([6, r]);
  for (let x = 5; x >= 0; x--) c.push([x, 8]);
  c.push([0, 7], [0, 6]);
  for (let x = 1; x <= 5; x++) c.push([x, 6]);
  for (let r = 5; r >= 1; r--) c.push([6, r]);
  c.push([6, 0]);
  return c.reverse();
}
export const PATH = buildPath();
const idx = (x, y) => PATH.findIndex((c) => c[0] === x && c[1] === y);

// colours by arm of their home column: pink = top, blue = right, yellow = bottom, green = left
export const COLORS = {
  pink:   { start: idx(6, 1),  home: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],        yard: [0, 0] },
  blue:   { start: idx(13, 6), home: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],     yard: [9, 0] },
  yellow: { start: idx(8, 13), home: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],     yard: [9, 9] },
  green:  { start: idx(1, 8),  home: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],         yard: [0, 9] },
};
export const PLAYER_COLOR = { X: "pink", O: "yellow" };
export const SAFE = new Set(Object.values(COLORS).flatMap((c) => [c.start, (c.start + 8) % 52]));

const base = (pl) => (pl === "X" ? 0 : TOKENS_PER_PLAYER);
export const tokensOf = (pl) => Array.from({ length: TOKENS_PER_PLAYER }, (_, i) => base(pl) + i);
const trackIndex = (pl, p) => (COLORS[PLAYER_COLOR[pl]].start + p) % 52;

export function newTokens() { return Array(TOKENS_PER_PLAYER * 2).fill(-1); }

// board cell [x, y] of a token that is on the track or in the home column (null for yard / finished)
export function cellOf(pl, p) {
  if (p < 0 || p >= HOME) return null;
  if (p <= 50) return PATH[trackIndex(pl, p)];
  return COLORS[PLAYER_COLOR[pl]].home[p - 51];
}

// which tokens (indices) of player pl can move with roll v
export function legalMoves(tk, pl, v) {
  return tokensOf(pl).filter((i) => {
    const p = tk[i];
    if (p === HOME) return false;
    if (p === -1) return v === 6;
    return p + v <= HOME;
  });
}

// returns { tk, captured, home, extra }
export function applyMove(tk, pl, i, v) {
  const nt = tk.slice(), opp = pl === "X" ? "O" : "X";
  const np = nt[i] === -1 ? 0 : nt[i] + v;
  nt[i] = np;
  let captured = false;
  if (np <= 50 && !SAFE.has(trackIndex(pl, np))) {
    for (const j of tokensOf(opp)) {
      const q = nt[j];
      if (q >= 0 && q <= 50 && trackIndex(opp, q) === trackIndex(pl, np)) { nt[j] = -1; captured = true; }
    }
  }
  const home = np === HOME;
  return { tk: nt, captured, home, extra: v === 6 || captured || home };
}

export const hasWon = (tk, pl) => tokensOf(pl).every((i) => tk[i] === HOME);

export function rollDie() {                   // fair die using the phone's secure random numbers
  const a = new Uint32Array(1), lim = 4294967292;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return (a[0] % 6) + 1;
}
