// Chess rules engine (no libraries). Board index 0 = a8, 63 = h1. Uppercase = White, lowercase = Black.
export const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const isW = (p) => p !== "" && p === p.toUpperCase();
const KN = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const KG = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const RD = [[-1,0],[1,0],[0,-1],[0,1]];
const BD = [[-1,-1],[-1,1],[1,-1],[1,1]];
const inb = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;

export function parseFen(fen) {
  const [pl, t, c, e, h, f] = fen.split(" ");
  const board = Array(64).fill(""); let i = 0;
  for (const ch of pl) { if (ch === "/") continue; if (/\d/.test(ch)) i += +ch; else board[i++] = ch; }
  return { board, turn: t, castling: c === "-" ? "" : c,
    ep: e === "-" ? -1 : (8 - +e[1]) * 8 + (e.charCodeAt(0) - 97), half: +h, full: +f };
}
export function toFen(s) {
  let out = "";
  for (let r = 0; r < 8; r++) {
    let n = 0;
    for (let f = 0; f < 8; f++) { const p = s.board[r * 8 + f]; if (!p) n++; else { if (n) out += n; n = 0; out += p; } }
    if (n) out += n; if (r < 7) out += "/";
  }
  const ep = s.ep < 0 ? "-" : String.fromCharCode(97 + (s.ep & 7)) + (8 - (s.ep >> 3));
  return out + " " + s.turn + " " + (s.castling || "-") + " " + ep + " " + s.half + " " + s.full;
}

function attacked(b, sq, by) {
  const r = sq >> 3, f = sq & 7, w = by === "w", L = (c) => (w ? c : c.toLowerCase());
  const pr = w ? r + 1 : r - 1;
  for (const df of [-1, 1]) if (inb(pr, f + df) && b[pr * 8 + f + df] === L("P")) return true;
  for (const [dr, df] of KN) if (inb(r + dr, f + df) && b[(r + dr) * 8 + f + df] === L("N")) return true;
  for (const [dr, df] of KG) if (inb(r + dr, f + df) && b[(r + dr) * 8 + f + df] === L("K")) return true;
  for (const [dr, df] of RD) {
    let rr = r + dr, ff = f + df;
    while (inb(rr, ff)) { const p = b[rr * 8 + ff]; if (p) { if (p === L("R") || p === L("Q")) return true; break; } rr += dr; ff += df; }
  }
  for (const [dr, df] of BD) {
    let rr = r + dr, ff = f + df;
    while (inb(rr, ff)) { const p = b[rr * 8 + ff]; if (p) { if (p === L("B") || p === L("Q")) return true; break; } rr += dr; ff += df; }
  }
  return false;
}
export function inCheck(s, color) {
  const k = s.board.indexOf(color === "w" ? "K" : "k");
  return k >= 0 && attacked(s.board, k, color === "w" ? "b" : "w");
}

function pseudo(s) {
  const b = s.board, w = s.turn === "w", res = [];
  const add = (from, to, extra) => res.push(Object.assign({ from, to, promo: "", ep: false, castle: "" }, extra));
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq]; if (!p || isW(p) !== w) continue;
    const t = p.toLowerCase(), r = sq >> 3, f = sq & 7;
    if (t === "p") {
      const dir = w ? -1 : 1, startR = w ? 6 : 1, promoR = w ? 0 : 7, nr = r + dir;
      const push = (to) => { if (nr === promoR) for (const q of "qrbn") add(sq, to, { promo: q }); else add(sq, to); };
      if (!b[nr * 8 + f]) { push(nr * 8 + f); if (r === startR && !b[(r + 2 * dir) * 8 + f]) add(sq, (r + 2 * dir) * 8 + f); }
      for (const df of [-1, 1]) {
        if (!inb(nr, f + df)) continue;
        const to = nr * 8 + f + df;
        if (b[to] && isW(b[to]) !== w) push(to);
        else if (to === s.ep) add(sq, to, { ep: true });
      }
    } else if (t === "n" || t === "k") {
      for (const [dr, df] of t === "n" ? KN : KG) {
        if (!inb(r + dr, f + df)) continue;
        const to = (r + dr) * 8 + f + df;
        if (!b[to] || isW(b[to]) !== w) add(sq, to);
      }
    } else {
      const dirs = t === "r" ? RD : t === "b" ? BD : RD.concat(BD);
      for (const [dr, df] of dirs) {
        let rr = r + dr, ff = f + df;
        while (inb(rr, ff)) {
          const to = rr * 8 + ff;
          if (!b[to]) add(sq, to);
          else { if (isW(b[to]) !== w) add(sq, to); break; }
          rr += dr; ff += df;
        }
      }
    }
  }
  // castling
  const by = w ? "b" : "w", c = s.castling;
  if (w && b[60] === "K" && !attacked(b, 60, by)) {
    if (c.includes("K") && b[63] === "R" && !b[61] && !b[62] && !attacked(b, 61, by) && !attacked(b, 62, by)) add(60, 62, { castle: "K" });
    if (c.includes("Q") && b[56] === "R" && !b[59] && !b[58] && !b[57] && !attacked(b, 59, by) && !attacked(b, 58, by)) add(60, 58, { castle: "Q" });
  }
  if (!w && b[4] === "k" && !attacked(b, 4, by)) {
    if (c.includes("k") && b[7] === "r" && !b[5] && !b[6] && !attacked(b, 5, by) && !attacked(b, 6, by)) add(4, 6, { castle: "k" });
    if (c.includes("q") && b[0] === "r" && !b[3] && !b[2] && !b[1] && !attacked(b, 3, by) && !attacked(b, 2, by)) add(4, 2, { castle: "q" });
  }
  return res;
}

const RIGHTS = { 60: "KQ", 63: "K", 56: "Q", 4: "kq", 7: "k", 0: "q" };
export function makeMove(s, m) {
  const b = s.board.slice(), w = s.turn === "w", piece = b[m.from];
  const capture = b[m.to] !== "" || m.ep;
  b[m.to] = m.promo ? (w ? m.promo.toUpperCase() : m.promo) : piece;
  b[m.from] = "";
  if (m.ep) b[m.to + (w ? 8 : -8)] = "";
  if (m.castle === "K") { b[61] = b[63]; b[63] = ""; }
  if (m.castle === "Q") { b[59] = b[56]; b[56] = ""; }
  if (m.castle === "k") { b[5] = b[7]; b[7] = ""; }
  if (m.castle === "q") { b[3] = b[0]; b[0] = ""; }
  let castling = s.castling;
  for (const sq of [m.from, m.to]) if (RIGHTS[sq]) for (const ch of RIGHTS[sq]) castling = castling.replace(ch, "");
  const pawn = piece.toLowerCase() === "p";
  return { board: b, turn: w ? "b" : "w", castling,
    ep: pawn && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1,
    half: pawn || capture ? 0 : s.half + 1, full: s.full + (w ? 0 : 1) };
}

export function legalMoves(s) {
  const color = s.turn;
  return pseudo(s).filter((m) => !inCheck(makeMove(s, m), color));
}

function insufficient(b) {
  const rest = b.filter((p) => p && p.toLowerCase() !== "k");
  if (rest.length === 0) return true;
  if (rest.length === 1) return "nb".includes(rest[0].toLowerCase());
  if (rest.every((p) => p.toLowerCase() === "b")) {
    const colors = new Set();
    b.forEach((p, i) => { if (p && p.toLowerCase() === "b") colors.add(((i >> 3) + (i & 7)) % 2); });
    return colors.size === 1;
  }
  return false;
}

// -> { over, result: "checkmate"|"stalemate"|"fifty-move rule"|"insufficient material"|"", winner: "w"|"b"|"" , check }
export function status(s) {
  const check = inCheck(s, s.turn), moves = legalMoves(s);
  if (!moves.length) return check
    ? { over: true, result: "checkmate", winner: s.turn === "w" ? "b" : "w", check }
    : { over: true, result: "stalemate", winner: "", check };
  if (insufficient(s.board)) return { over: true, result: "insufficient material", winner: "", check };
  if (s.half >= 100) return { over: true, result: "fifty-move rule", winner: "", check };
  return { over: false, result: "", winner: "", check };
}

export function perft(s, d) {
  if (d === 0) return 1;
  let n = 0;
  for (const m of legalMoves(s)) n += d === 1 ? 1 : perft(makeMove(s, m), d - 1);
  return n;
}
