// Server-side coin awards. Pure logic (no Firebase import) so it can be tested on its own.
// Coins are only ever written here, by the server. Browsers cannot change coins (see firestore.rules).
import * as Chess from "../chess-engine.js";
import * as Ludo from "../ludo-engine.js";

export const WIN_COINS = 10, DRAW_COINS = 3;
export const MIN_GAME_MS = 40000;      // a room must be at least this old (server clock) before it can pay out
export const MIN_GAP_MS = 30000;       // at most one award per player every 30 s
export const DAILY_CAP = 40;           // at most 40 awards per player per day (UTC)
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

// Does the saved room really show a finished game? (cannot be proven move by move, but fake results are rejected)
export function resultIsValid(r) {
  const g = r.game || "ttt";
  const winner = r.winner;
  if (r.status === "draw") {
    if (g !== "chess") return false;
    const s = Chess.status(Chess.parseFen(String(r.fen)));
    return s.over && !s.winner;
  }
  if (r.status !== "won" || (winner !== "X" && winner !== "O")) return false;
  if (r.reason === "resignation") return g === "chess" || g === "carrom" || g === "ludo";
  if (g === "ttt") {
    const b = String(r.board || "");
    return b.length === 9 && LINES.some((l) => b[l[0]] === winner && b[l[1]] === winner && b[l[2]] === winner);
  }
  if (g === "chess") {
    const s = Chess.status(Chess.parseFen(String(r.fen)));
    return s.over && s.winner === (winner === "X" ? "w" : "b");
  }
  if (g === "carrom") {
    const t = winner === "X" ? "w" : "b";
    return Array.isArray(r.coins) && r.coins.length === 19 && r.coins.every((c) => c.t !== t || !c.on);
  }
  if (g === "ludo") return Array.isArray(r.tk) && r.tk.length === Ludo.TOKENS_PER_PLAYER * 2 && Ludo.hasWon(r.tk, winner);
  return false;
}

export async function processClaim(db, FieldValue, uid, code, now = Date.now()) {
  const ref = db.doc("rooms/" + code);
  return db.runTransaction(async (t) => {
    const snap = await t.get(ref);
    if (!snap.exists) return { status: 404, body: { ok: false, error: "Room not found" } };
    const r = snap.data();
    if (r.x !== uid && r.o !== uid) return { status: 403, body: { ok: false, error: "Not your game" } };
    if ((r.status !== "won" && r.status !== "draw") || !r.x || !r.o) return { status: 409, body: { ok: false, error: "Game not finished" } };
    const created = snap.createTime.toMillis();
    const claimRef = db.doc("claims/" + [code, created, r.gid || 0].join("_"));
    const claimSnap = await t.get(claimRef);
    if (claimSnap.exists) return { status: 200, body: { ok: true, already: true } };
    if (!resultIsValid(r)) return { status: 422, body: { ok: false, error: "Result not valid" } };
    if (now - created < MIN_GAME_MS) return { status: 429, body: { ok: false, error: "Game too short" } };

    const awards = r.status === "draw"
      ? [{ uid: r.x, coins: DRAW_COINS, wins: 0 }, { uid: r.o, coins: DRAW_COINS, wins: 0 }]
      : [{ uid: r.winner === "X" ? r.x : r.o, coins: WIN_COINS, wins: 1 }];
    const day = new Date(now).toISOString().slice(0, 10);
    const checked = [];
    for (const a of awards) {                              // all reads first
      const uref = db.doc("users/" + a.uid), usnap = await t.get(uref), u = usnap.exists ? usnap.data() : {};
      const count = u.awardDay === day ? u.awardCount || 0 : 0;
      checked.push({ ...a, uref, count, paid: count < DAILY_CAP && now - (u.lastAwardAt || 0) >= MIN_GAP_MS });
    }
    for (const a of checked) {                             // then writes
      if (a.paid) t.set(a.uref, { coins: FieldValue.increment(a.coins), wins: FieldValue.increment(a.wins), awardDay: day, awardCount: a.count + 1, lastAwardAt: now }, { merge: true });
    }
    t.set(claimRef, { room: code, game: r.game || "ttt", at: now, awards: checked.map((a) => ({ uid: a.uid, coins: a.coins, paid: a.paid })) });
    return { status: 200, body: { ok: true, paid: checked.map((a) => ({ coins: a.coins, paid: a.paid })) } };
  });
      }
