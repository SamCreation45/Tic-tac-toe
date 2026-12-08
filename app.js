import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously, signOut, updateProfile,
  RecaptchaVerifier, signInWithPhoneNumber } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, runTransaction,
  collection, query, where, orderBy, limit, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, iceServers } from "./firebase-config.js";
import * as Chess from "./chess-engine.js";
import { pieceSvg } from "./chess-pieces.js";
import * as Carrom from "./carrom-engine.js";
import * as CDraw from "./carrom-draw.js";
import * as Ludo from "./ludo-engine.js";
import * as LDraw from "./ludo-draw.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = (id) => document.getElementById(id);
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
let anim = null, cbg = null, cs = { sx: 400, aim: null, flip: false };
let picked = null, cur = null, csel = null, promoMoves = null, gameChoice = "ttt", resignArmed = false;
let user = null, roomCode = null, unsubRoom = null, unsubUser = null, confirmation = null, leaving = false, merging = false, waitTimer = null;
const QUICK_LABEL = "Play now: match with anyone";

function show(id) {
  for (const s of ["auth", "home", "lobby", "game"]) $(s).hidden = s !== id;
  if (id !== "game") {
    document.body.classList.toggle("chess", id === "lobby" && gameChoice === "chess");
    document.body.classList.toggle("carrom", id === "lobby" && gameChoice === "carrom");
    document.body.classList.toggle("ludo", id === "lobby" && gameChoice === "ludo");
  }
  window.scrollTo(0, 0);
}
const cleanName = (t) => (t || "").trim().slice(0, 12) || "Player";
function displayName(u) {
  return u.displayName || (u.phoneNumber ? "Player" + u.phoneNumber.slice(-4) : cleanName($("name").value));
}

// ---------- Sign in ----------
$("guest").onclick = async () => {
  try {
    const c = await signInAnonymously(auth);
    await updateProfile(c.user, { displayName: cleanName($("name").value) });
  } catch (e) { $("authMsg").textContent = e.message; }
};
$("sendOtp").onclick = async () => {
  try {
    window.rv = window.rv || new RecaptchaVerifier(auth, "recaptcha", { size: "normal" });
    confirmation = await signInWithPhoneNumber(auth, $("phone").value.trim(), window.rv);
    $("otpBox").hidden = false; $("authMsg").textContent = "OTP sent. Check your SMS.";
  } catch (e) { $("authMsg").textContent = e.message; }
};
$("verify").onclick = async () => {
  try { await confirmation.confirm($("otp").value.trim()); }
  catch (e) { $("authMsg").textContent = "Wrong OTP. Try again."; }
};
$("signout").onclick = () => signOut(auth);

async function ensureUser(u) {
  const ref = doc(db, "users", u.uid);
  if ((await getDoc(ref)).exists()) return;
  await setDoc(ref, { name: displayName(u), coins: 0, wins: 0 });
}

onAuthStateChanged(auth, async (u) => {
  user = u;
  if (unsubUser) { unsubUser(); unsubUser = null; }
  if (!u) { cleanupRoom(); $("coins").hidden = true; show("auth"); return; }
  try { await ensureUser(u); } catch (e) { $("authMsg").textContent = e.message; }
  unsubUser = onSnapshot(doc(db, "users", u.uid), (s) => {
    if (s.exists()) { $("coins").hidden = false; $("coins").textContent = s.data().coins + " coins"; }
  });
  show("home"); loadLeaderboard(); cleanupStale();
});

async function loadLeaderboard() {
  try {
    const s = await getDocs(query(collection(db, "users"), orderBy("coins", "desc"), limit(5)));
    $("lb").innerHTML = "";
    let i = 1;
    s.forEach((d) => {
      const r = document.createElement("div"); r.className = "row";
      const a = document.createElement("span"); a.textContent = i++ + ". " + d.data().name;
      const b = document.createElement("span"); b.textContent = d.data().coins + " coins";
      r.append(a, b); $("lb").append(r);
    });
    if (i === 1) $("lb").textContent = "No players yet. Be the first!";
  } catch (e) { $("lb").textContent = "Could not load leaderboard."; }
}

// ---------- Rooms ----------
const newCode = () => Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 24)]).join("");
const nameOf = () => displayName(user);

// Starting state of a game (used for new rooms, rematches and when the second player leaves)
function freshFor(g) {
  if (g === "chess") return { fen: Chess.START, last: [], reason: "", turn: "X", status: "playing", winner: "", paid: false };
  if (g === "carrom") return { coins: Carrom.initialCoins(), queen: "board", shot: null, msg: "", reason: "", turn: "X", status: "playing", winner: "", paid: false };
  if (g === "ludo") return { tk: Ludo.newTokens(), dice: null, noMove: false, sixes: 0, msg: "", reason: "", turn: "X", status: "playing", winner: "", paid: false };
  return { board: "---------", turn: "X", status: "playing", winner: "", line: [], paid: false };
}
async function createRoom(isPublic) {
  for (let tries = 0; tries < 6; tries++) {
    const code = newCode(), ref = doc(db, "rooms", code);
    if ((await getDoc(ref)).exists()) continue;
    const now = Date.now();
    await setDoc(ref, { ...freshFor(gameChoice), x: user.uid, xName: nameOf(), o: null, oName: "", status: "waiting",
      game: gameChoice, public: isPublic, hb: now, created: now, gid: 0, rn: 0, sn: 0 });
    return enter(code);
  }
  throw new Error("Try again");
}
$("create").onclick = async () => {
  $("lobbyMsg").textContent = "";
  try { await createRoom(false); } catch (e) { $("lobbyMsg").textContent = "Could not create a room: " + e.message; }
};

// ---------- Quick Play (automatic matchmaking) ----------
// Looks for a public room of this game that is waiting (its owner's heartbeat is fresh). With myCode set, it merges
// my own waiting room into a room with a smaller code (so two searching players always end up together).
async function matchOnce(g, myCode) {
  const snap = await getDocs(query(collection(db, "rooms"), where("public", "==", true), where("game", "==", g), where("status", "==", "waiting"), limit(10)));
  const now = Date.now();
  const cands = snap.docs.filter((d) => { const r = d.data(); return r.x !== user.uid && !r.o && now - (r.hb || 0) < 45000 && (!myCode || d.id < myCode); })
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const d of cands) {
    try {
      if (myCode) merging = true;
      await runTransaction(db, async (t) => {
        const o = await t.get(d.ref);
        if (myCode) { const m = await t.get(doc(db, "rooms", myCode)); if (!m.exists() || m.data().o || m.data().status !== "waiting") throw new Error("busy"); }
        if (!o.exists()) throw new Error("gone");
        const r = o.data();
        if (r.status !== "waiting" || r.o || !r.public) throw new Error("taken");
        if (myCode) t.delete(doc(db, "rooms", myCode));
        t.update(d.ref, { o: user.uid, oName: nameOf(), status: "playing" });
      });
      return d.id;
    } catch (e) { merging = false; if (e.message === "busy") return null; }
  }
  merging = false;
  return null;
}
$("quick").onclick = async () => {
  $("lobbyMsg").textContent = ""; $("quick").disabled = true; $("quick").textContent = "Searching...";
  try {
    const found = await matchOnce(gameChoice, null);
    if (found) enter(found); else await createRoom(true);
  } catch (e) { $("lobbyMsg").textContent = "Quick Play failed: " + e.message; }
  $("quick").disabled = false; $("quick").textContent = QUICK_LABEL;
};
// While my room is waiting: keep a heartbeat (so others know I am here) and keep looking for a partner.
function ensureWaitLoop(r, me) {
  const waiting = r.status === "waiting" && me === "X";
  if (!waiting) { if (waitTimer) { clearInterval(waitTimer); waitTimer = null; } return; }
  if (!waitTimer) waitTimer = setInterval(waitTick, 4000);
}
async function waitTick() {
  const r = cur;
  if (!r || r.status !== "waiting" || !roomCode || r.x !== user.uid) { clearInterval(waitTimer); waitTimer = null; return; }
  try { await updateDoc(doc(db, "rooms", roomCode), { hb: Date.now() }); } catch (e) {}
  if (r.public) {
    try {
      const target = await matchOnce(r.game || "ttt", roomCode);
      if (target && cur && cur.status === "waiting") { cleanupRoom(); merging = false; enter(target); }
    } catch (e) { merging = false; }
  }
}
// Removes abandoned rooms (at most once every 10 minutes per phone). The server also does this once a day.
async function cleanupStale() {
  try {
    const last = +(localStorage.getItem("kk-clean") || 0);
    if (Date.now() - last < 600000) return;
    localStorage.setItem("kk-clean", String(Date.now()));
  } catch (e) {}
  try {
    const now = Date.now(), refs = [];
    const w = await getDocs(query(collection(db, "rooms"), where("status", "==", "waiting"), limit(25)));
    w.forEach((d) => { const r = d.data(); if (now - (r.hb || r.created || 0) > 120000) refs.push(d.ref); });
    const old = await getDocs(query(collection(db, "rooms"), where("created", "<", now - 86400000), limit(25)));
    old.forEach((d) => refs.push(d.ref));
    await Promise.all(refs.map((ref) => deleteDoc(ref).catch(() => {})));
  } catch (e) {}
}

$("join").onclick = async () => {
  const code = $("code").value.trim().toUpperCase();
  if (code.length !== 4) { $("lobbyMsg").textContent = "Enter the 4-letter code."; return; }
  const ref = doc(db, "rooms", code);
  try {
    await runTransaction(db, async (t) => {
      const s = await t.get(ref);
      if (!s.exists()) throw new Error("Room not found");
      const r = s.data();
      if (r.x === user.uid || r.o === user.uid) return;
      if (r.o) throw new Error("Room is full");
      t.update(ref, { o: user.uid, oName: nameOf(), status: "playing" });
    });
    enter(code);
  } catch (e) { $("lobbyMsg").textContent = e.message; }
};

function enter(code) {
  roomCode = code; leaving = false; $("lobbyMsg").textContent = "";
  $("report").disabled = false; $("report").textContent = "Report player";
  show("game"); $("roomCode").textContent = "Room code: " + code;
  unsubRoom = onSnapshot(doc(db, "rooms", code), (s) => {
    if (s.exists()) return render(s.data());
    if (merging) return;
    if (!leaving) $("lobbyMsg").textContent = "The room was closed.";
    exitToLobby();
  });
}
function cleanupRoom() {
  if (unsubRoom) { unsubRoom(); unsubRoom = null; }
  if (waitTimer) { clearInterval(waitTimer); waitTimer = null; }
  stopVoice(); voice.lastStatus = null; roomCode = null; picked = null; cur = null; csel = null; promoMoves = null; stopAnim(); stopLudo();
  document.body.classList.remove("chess", "carrom", "ludo");
}
function exitToLobby() { cleanupRoom(); leaving = false; show("lobby"); loadLeaderboard(); }

$("leave").onclick = async () => {
  const code = roomCode; if (!code) return;
  leaving = true;
  try {
    const ref = doc(db, "rooms", code), s = await getDoc(ref);
    if (s.exists()) {
      const r = s.data();
      if (r.x === user.uid) await deleteDoc(ref);
      else if (r.o === user.uid) await updateDoc(ref, { ...freshFor(r.game || "ttt"), o: null, oName: "", status: "waiting", hb: Date.now(), gid: (r.gid || 0) + 1 });
    }
  } catch (e) { /* leave anyway */ }
  exitToLobby();
};

$("share").onclick = async () => {
  const text = "Join my Kali Kootam game! Room code: " + roomCode + "  " + location.origin;
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); $("share").textContent = "Copied!"; setTimeout(() => ($("share").textContent = "Share room code"), 1500); }
  } catch (e) { /* cancelled */ }
};

function render(r) {
  const me = r.x === user.uid ? "X" : "O";
  const chess = r.game === "chess", carrom = r.game === "carrom", ludo = r.game === "ludo";
  voice.me = me; cur = r;
  document.body.classList.toggle("chess", chess);
  document.body.classList.toggle("carrom", carrom);
  document.body.classList.toggle("ludo", ludo);
  $("board").hidden = chess || carrom || ludo; $("chessWrap").hidden = !chess; $("carromWrap").hidden = !carrom; $("ludoWrap").hidden = !ludo;
  $("resign").hidden = !((chess || carrom || ludo) && r.status === "playing");
  $("youBadge").textContent = "You (" + (chess || carrom ? (me === "X" ? "White" : "Black") : ludo ? (me === "X" ? "Pink" : "Yellow") : me) + ")";
  $("friendBadge").textContent = (me === "X" ? r.oName : r.xName) || "Waiting...";
  $("status").textContent = chess ? renderChess(r, me) : carrom ? renderCarrom(r, me) : ludo ? renderLudo(r, me) : renderTtt(r, me);
  $("share").hidden = r.status !== "waiting" || !!r.public;
  $("report").hidden = !(r.public && r.status !== "waiting");
  if (!voice.on) setVoiceMsg(r.public ? "You are playing with a stranger. Voice is optional. Be careful and never share personal details." : "Talk with your friend while you play.");
  $("again").hidden = !(r.status === "won" || r.status === "draw");
  if (r.status === "won" || r.status === "draw") claimCoins(r);
  ensureWaitLoop(r, me);
  // friend left while voice was on: restart so the next friend can connect
  if (me === "X" && voice.on && voice.lastStatus === "playing" && r.status === "waiting") restartVoice();
  voice.lastStatus = r.status;
}

function renderTtt(r, me) {
  const myCount = r.board.split(me).length - 1;           // my pieces on the board
  const placing = myCount < 3;                             // still putting my 3 pieces down
  if (r.status !== "playing" || r.turn !== me) picked = null;
  const b = $("board"); b.innerHTML = "";
  for (let i = 0; i < 9; i++) {
    const c = document.createElement("button"); c.type = "button"; c.className = "cell";
    const m = r.board[i] === "-" ? "" : r.board[i];
    c.innerHTML = MARKS[m] || ""; if (m) c.classList.add(m);
    if (r.line.includes(i)) c.classList.add("win");
    if (picked === i) c.classList.add("sel");
    const myTurn = r.status === "playing" && r.turn === me;
    c.disabled = !(myTurn && (placing ? !m : (m === me || (!m && picked !== null))));
    c.setAttribute("aria-label", "Square " + (i + 1) + (m ? ", " + m : ""));
    c.onclick = () => tap(i, me);
    b.append(c);
  }
  if (r.line.length) bolt(b, r.line);
  if (r.status === "waiting") return waitText(r);
  if (r.status === "won") return r.winner === me ? "You win!" : "You lost. Rematch?";
  if (r.status === "draw") return "Draw.";
  if (r.turn !== me) return (r.turn === "X" ? r.xName : r.oName) + "'s turn";
  if (placing) return "Your turn: place a piece (" + (3 - myCount) + " left)";
  return picked === null ? "Your turn: tap one of your pieces" : "Now tap an empty box";
}

// ---------- Chess (Greek mythology set) ----------
const ROLE = { k: "king, Zeus", q: "queen, Athena", r: "rook, temple", b: "bishop, Apollo", n: "knight, Pegasus", p: "pawn, hoplite" };
const sqName = (sq) => "abcdefgh"[sq & 7] + (8 - (sq >> 3));
const pieceName = (p) => (p === p.toUpperCase() ? "white " : "black ") + ROLE[p.toLowerCase()];

function renderChess(r, me) {
  const st = Chess.parseFen(r.fen), color = me === "X" ? "w" : "b", flip = color === "b";
  const myTurn = r.status === "playing" && st.turn === color;
  if (!myTurn) { csel = null; promoMoves = null; }
  const legal = myTurn ? Chess.legalMoves(st) : [];
  const targets = new Map();
  if (csel !== null) legal.filter((m) => m.from === csel).forEach((m) => targets.set(m.to, m));
  const inChk = r.status === "playing" && Chess.inCheck(st, st.turn);
  const checkSq = inChk ? st.board.indexOf(st.turn === "w" ? "K" : "k") : -1;
  const last = r.last || [];
  const bd = $("cboard"); bd.innerHTML = "";
  for (let d = 0; d < 64; d++) {
    const sq = flip ? 63 - d : d, rr = sq >> 3, ff = sq & 7, p = st.board[sq], dark = (rr + ff) % 2 === 1;
    const c = document.createElement("button"); c.type = "button"; c.className = "csq";
    const h = ((sq * 37 + rr * 11) % 7) - 3;          // tiny colour change per tile = hand-painted look
    c.style.backgroundColor = dark ? "hsl(" + (18 + h) + " " + (50 + h) + "% " + (36 + h) + "%)" : "hsl(" + (40 + h) + " " + (44 + h) + "% " + (80 + h) + "%)";
    c.style.borderRadius = (2 + (sq % 3)) + "px " + (2 + (sq % 2)) + "px " + (3 + (sq % 4 ? 1 : 0)) + "px 2px";
    if (p) c.innerHTML = pieceSvg(p);
    if (sq === csel) c.classList.add("csel");
    if (last.includes(sq)) c.classList.add("clast");
    if (sq === checkSq) c.classList.add("cchk");
    if (targets.has(sq)) c.classList.add(p || targets.get(sq).ep ? "ccap" : "cmov");
    c.setAttribute("aria-label", sqName(sq) + (p ? ", " + pieceName(p) : ", empty"));
    c.onclick = () => chessTap(sq);
    bd.append(c);
  }
  const files = "abcdefgh".split(""), ranks = "87654321".split("");
  $("cfiles").innerHTML = (flip ? files.slice().reverse() : files).map((x) => "<span>" + x + "</span>").join("");
  $("cranks").innerHTML = (flip ? ranks.slice().reverse() : ranks).map((x) => "<span>" + x + "</span>").join("");

  const pr = $("promo");
  if (promoMoves) {
    pr.hidden = false; pr.innerHTML = "";
    for (const q of ["q", "r", "b", "n"]) {
      const bt = document.createElement("button"); bt.type = "button";
      bt.innerHTML = pieceSvg(color === "w" ? q.toUpperCase() : q);
      bt.setAttribute("aria-label", "Promote to " + ROLE[q]);
      bt.onclick = () => commitChess(promoMoves.find((m) => m.promo === q), me);
      pr.append(bt);
    }
  } else pr.hidden = true;

  if (r.status === "waiting") return waitText(r);
  if (r.status === "won") return (r.winner === me ? "You win by " : "You lose by ") + (r.reason || "checkmate") + (r.winner === me ? "!" : ". Rematch?");
  if (r.status === "draw") return "Draw by " + (r.reason || "agreement") + ".";
  if (!myTurn) return (st.turn === "w" ? r.xName : r.oName) + "'s turn";
  return inChk ? "Your turn. Your king is in check!" : "Your turn";
}

function chessTap(sq) {
  const r = cur; if (!r || r.game !== "chess" || r.status !== "playing") return;
  const me = r.x === user.uid ? "X" : "O", color = me === "X" ? "w" : "b";
  const st = Chess.parseFen(r.fen); if (st.turn !== color) return;
  const p = st.board[sq], mine = p !== "" && (p === p.toUpperCase()) === (color === "w");
  promoMoves = null;
  if (mine) { csel = csel === sq ? null : sq; return render(r); }
  if (csel !== null) {
    const ms = Chess.legalMoves(st).filter((m) => m.from === csel && m.to === sq);
    if (ms.length === 1) return commitChess(ms[0], me);
    if (ms.length > 1) { promoMoves = ms; return render(r); }
  }
  csel = null; render(r);
}

async function commitChess(m, me) {
  csel = null; promoMoves = null;
  const ref = doc(db, "rooms", roomCode);
  try {
    await runTransaction(db, async (t) => {
      const s = await t.get(ref); if (!s.exists()) return;
      const r = s.data(), st = Chess.parseFen(r.fen);
      if (r.status !== "playing" || (st.turn === "w") !== (me === "X")) return;
      const ok = Chess.legalMoves(st).find((x) => x.from === m.from && x.to === m.to && x.promo === m.promo);
      if (!ok) return;
      const ns = Chess.makeMove(st, ok), res = Chess.status(ns);
      t.update(ref, { fen: Chess.toFen(ns), last: [ok.from, ok.to], turn: ns.turn === "w" ? "X" : "O",
        status: res.over ? (res.winner ? "won" : "draw") : "playing",
        winner: res.winner === "w" ? "X" : res.winner === "b" ? "O" : "", reason: res.result });
    });
  } catch (e) { $("status").textContent = "Move failed. Check your internet."; }
}

$("resign").onclick = async () => {
  if (!resignArmed) {
    resignArmed = true; $("resign").textContent = "Tap again to resign";
    setTimeout(() => { resignArmed = false; $("resign").textContent = "Resign"; }, 3000);
    return;
  }
  resignArmed = false; $("resign").textContent = "Resign";
  const r = cur; if (!r || r.status !== "playing") return;
  const me = r.x === user.uid ? "X" : "O";
  try { await updateDoc(doc(db, "rooms", roomCode), { status: "won", winner: me === "X" ? "O" : "X", reason: "resignation" }); } catch (e) {}
};

// home: the player picks a game
function setGame(g) {
  gameChoice = g;
  const T = { ttt: "Tic-Tac-Toe", chess: "Chess", carrom: "Carrom", ludo: "Mini Ludo" };
  $("gameTitle").textContent = T[g] + ": play with a friend";
  $("gameInfo").textContent = g === "chess"
    ? "Greek mythology chess: Zeus, Athena, Apollo, Pegasus and more. Full chess rules. The room creator plays White."
    : g === "ludo"
    ? "Mini Indian Ludo with 2 flower tokens each. Roll a 6 to leave home, capture the other player's flowers, and bring both home first. Creator plays Pink."
    : g === "carrom"
    ? "Classic Synco-style carrom board. Slide your striker, drag back and release to shoot. Pocket all your coins and the queen. Creator plays White."
    : "Each player has 3 pieces. Place them, then move them to any empty box. First to make 3 in a row wins.";
  $("lobbyMsg").textContent = "";
}
$("pickTtt").onclick = () => { setGame("ttt"); show("lobby"); };
$("pickChess").onclick = () => { setGame("chess"); show("lobby"); };
$("pickCarrom").onclick = () => { setGame("carrom"); show("lobby"); };
$("pickLudo").onclick = () => { setGame("ludo"); show("lobby"); };
$("backHome").onclick = () => { show("home"); loadLeaderboard(); };
$("artChess").innerHTML = pieceSvg("K") + pieceSvg("n");
setGame("ttt");

function tap(i, me) {
  const r = cur; if (!r || r.status !== "playing" || r.turn !== me) return;
  const placing = r.board.split(me).length - 1 < 3;
  if (placing) { picked = null; return commit(i, null, me); }
  if (r.board[i] === me) { picked = picked === i ? null : i; return render(r); }
  if (picked !== null && r.board[i] === "-") { const from = picked; picked = null; return commit(i, from, me); }
}

// Place a piece (from = null) or move one of your pieces (from = its box) to an empty box.
async function commit(to, from, me) {
  const ref = doc(db, "rooms", roomCode);
  try {
    await runTransaction(db, async (t) => {
      const s = await t.get(ref); if (!s.exists()) return;
      const r = s.data();
      if (r.status !== "playing" || r.turn !== me || r.board[to] !== "-") return;
      const cells = r.board.split("");
      const mine = cells.filter((c) => c === me).length;
      if (from === null) { if (mine >= 3) return; }
      else { if (mine < 3 || cells[from] !== me) return; cells[from] = "-"; }
      cells[to] = me;
      let winner = "", line = [];
      for (const l of LINES) if (cells[l[0]] !== "-" && cells[l[0]] === cells[l[1]] && cells[l[0]] === cells[l[2]]) { winner = cells[l[0]]; line = l; }
      t.update(ref, { board: cells.join(""), turn: me === "X" ? "O" : "X",
        status: winner ? "won" : "playing", winner, line });
    });
  } catch (e) { $("status").textContent = "Move failed. Check your internet."; }
}

const waitText = (r) => (r.public ? "Looking for a player..." : "Share code " + roomCode + " with your friend");

// Coins are added by the server (api/claim.js) after it checks the finished game. Both players ask; it pays only once.
const claimTries = {};
async function claimCoins(r) {
  const key = [roomCode, r.created, r.gid || 0].join("_");
  if ((claimTries[key] || 0) >= 3 || claimTries[key + "busy"]) return;
  claimTries[key] = (claimTries[key] || 0) + 1; claimTries[key + "busy"] = true;
  let done = false;
  try {
    const token = await user.getIdToken();
    const res = await fetch("/api/claim", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ room: roomCode }) });
    done = res.ok;
  } catch (e) { /* offline or server not set up yet */ }
  if (done) claimTries[key] = 99;
  setTimeout(() => { claimTries[key + "busy"] = false; if (!done && cur && (cur.status === "won" || cur.status === "draw")) claimCoins(cur); }, 6000);
}

$("report").onclick = async () => {
  const r = cur; if (!r) return;
  try {
    await addDoc(collection(db, "reports"), { room: roomCode, game: r.game || "ttt", by: user.uid, against: (r.x === user.uid ? r.o : r.x) || "", at: Date.now() });
    $("report").textContent = "Reported. Thank you."; $("report").disabled = true;
  } catch (e) { $("report").textContent = "Could not send report"; }
};

$("again").onclick = async () => {
  const g = (cur && cur.game) || "ttt";
  try { await updateDoc(doc(db, "rooms", roomCode), { ...freshFor(g), gid: ((cur && cur.gid) || 0) + 1 }); }
  catch (e) { $("status").textContent = "Could not start a rematch."; }
};

// ---------- Neon marks + lightning line ----------
const MARKS = {
  X: '<svg viewBox="0 0 100 100"><path d="M18 18L82 82M82 18L18 82" stroke="#ff3df2" stroke-width="15" stroke-linecap="round" fill="none"/></svg>',
  O: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="33" stroke="#3dfff0" stroke-width="14" fill="none"/></svg>'
};
function bolt(board, line) {
  const pos = (i) => [(i % 3) * 100 + 50, Math.floor(i / 3) * 100 + 50];
  let [x1, y1] = pos(line[0]), [x2, y2] = pos(line[2]);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  x1 -= ux * 35; y1 -= uy * 35; x2 += ux * 35; y2 += uy * 35;
  const dx = x2 - x1, dy = y2 - y1, nx = -uy, ny = ux, pts = [];
  for (let k = 0; k <= 16; k++) {
    const t = k / 16, j = k === 0 || k === 16 ? 0 : ((k * 37) % 7 - 3) * 2.4;
    pts.push((x1 + dx * t + nx * j).toFixed(1) + "," + (y1 + dy * t + ny * j).toFixed(1));
  }
  const p = pts.join(" ");
  board.insertAdjacentHTML("beforeend", '<svg class="bolt" viewBox="0 0 300 300" aria-hidden="true"><polyline class="glow" points="' + p + '"/><polyline class="core" points="' + p + '"/></svg>');
}

// ---------- Live voice (WebRTC; Firestore passes the connection details) ----------
const ICE = { iceServers };
const voice = { me: null, on: false, pc: null, stream: null, unsubs: [], stops: [], answered: "", lastStatus: null };
const rtcDoc = (n) => doc(db, "rooms", roomCode, "rtc", n);
const setVoiceMsg = (t) => { $("voiceMsg").textContent = t; };

function gathered(pc) {
  return new Promise((res) => {
    if (pc.iceGatheringState === "complete") return res();
    const done = () => { pc.removeEventListener("icegatheringstatechange", chk); res(); };
    const chk = () => pc.iceGatheringState === "complete" && done();
    pc.addEventListener("icegatheringstatechange", chk);
    setTimeout(done, 4000);
  });
}
function watchLevel(stream, el) {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx(), an = ctx.createAnalyser(); an.fftSize = 256;
    ctx.resume().catch(() => {});
    ctx.createMediaStreamSource(stream).connect(an);
    const d = new Uint8Array(an.frequencyBinCount); let raf, off = false;
    (function loop() {
      if (off) return;
      an.getByteFrequencyData(d);
      el.classList.toggle("talk", d.reduce((a, b) => a + b, 0) / d.length > 18);
      raf = requestAnimationFrame(loop);
    })();
    voice.stops.push(() => { off = true; cancelAnimationFrame(raf); ctx.close().catch(() => {}); el.classList.remove("talk"); });
  } catch (e) { /* speaking glow is optional */ }
}
function newPc() {
  if (voice.pc) voice.pc.close();
  const pc = voice.pc = new RTCPeerConnection(ICE);
  voice.stream.getTracks().forEach((t) => pc.addTrack(t, voice.stream));
  pc.ontrack = (e) => {
    const a = $("remoteAudio"); a.srcObject = e.streams[0];
    a.play().catch(() => {
      setVoiceMsg("Tap anywhere to hear your friend.");
      document.addEventListener("click", () => a.play().catch(() => {}), { once: true });
    });
    watchLevel(e.streams[0], $("friendBadge"));
  };
  pc.onconnectionstatechange = () => {
    const st = pc.connectionState;
    if (st === "connected") setVoiceMsg("Voice connected. You can talk now.");
    else if (st === "failed") setVoiceMsg("Voice could not connect on this network. See README section 9 (TURN server).");
    else if (st === "disconnected") setVoiceMsg("Voice disconnected. Tap Leave voice, then Join voice.");
  };
  return pc;
}

async function startVoice() {
  if (voice.on || !roomCode) return;
  try { voice.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { setVoiceMsg("Allow the microphone to talk with your friend."); return; }
  voice.on = true; voice.answered = "";
  $("voiceBtn").textContent = "Leave voice"; $("voiceBtn").classList.add("live"); $("muteBtn").hidden = false;
  watchLevel(voice.stream, $("youBadge"));
  setVoiceMsg("Waiting for your friend to join voice...");
  try {
    if (voice.me === "X") {
      const pc = newPc(), sid = String(Date.now());
      try { await deleteDoc(rtcDoc("answer")); } catch (e) {}
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      await setDoc(rtcDoc("offer"), { sid, sdp: pc.localDescription.sdp });
      voice.unsubs.push(onSnapshot(rtcDoc("answer"), async (s) => {
        try {
          if (!s.exists() || s.data().sid !== sid || pc.signalingState !== "have-local-offer") return;
          await pc.setRemoteDescription({ type: "answer", sdp: s.data().sdp });
        } catch (e) { setVoiceMsg("Voice error: " + e.message); }
      }));
    } else {
      voice.unsubs.push(onSnapshot(rtcDoc("offer"), async (s) => {
        try {
          if (!s.exists() || s.data().sid === voice.answered) return;
          const o = s.data(); voice.answered = o.sid;
          const pc = newPc();
          await pc.setRemoteDescription({ type: "offer", sdp: o.sdp });
          await pc.setLocalDescription(await pc.createAnswer());
          await gathered(pc);
          await setDoc(rtcDoc("answer"), { sid: o.sid, sdp: pc.localDescription.sdp });
        } catch (e) { setVoiceMsg("Voice error: " + e.message); }
      }));
    }
  } catch (e) { setVoiceMsg("Voice error: " + e.message); }
}

function stopVoice() {
  voice.unsubs.forEach((u) => u()); voice.unsubs = [];
  voice.stops.forEach((f) => f()); voice.stops = [];
  if (voice.pc) { voice.pc.close(); voice.pc = null; }
  if (voice.stream) { voice.stream.getTracks().forEach((t) => t.stop()); voice.stream = null; }
  if (voice.on && voice.me === "X" && roomCode) deleteDoc(rtcDoc("offer")).catch(() => {});
  voice.on = false; voice.answered = "";
  $("remoteAudio").srcObject = null;
  $("voiceBtn").textContent = "Join voice"; $("voiceBtn").classList.remove("live");
  $("muteBtn").hidden = true; $("muteBtn").textContent = "Mute";
  setVoiceMsg("Talk with your friend while you play.");
}
function restartVoice() { stopVoice(); setTimeout(startVoice, 400); }

$("voiceBtn").onclick = () => (voice.on ? stopVoice() : startVoice());
$("muteBtn").onclick = () => {
  const t = voice.stream && voice.stream.getAudioTracks()[0]; if (!t) return;
  t.enabled = !t.enabled; $("muteBtn").textContent = t.enabled ? "Mute" : "Unmute";
};

// ---------- Carrom (Synco-style board) ----------
const cv = $("ccanvas"), cctx = cv.getContext("2d");
const myMark = () => (cur && cur.x === user.uid ? "X" : "O");

function sizeCanvas() {
  const css = Math.min(460, $("carromWrap").clientWidth || 400), dpr = Math.min(window.devicePixelRatio || 1, 2.5), px = Math.round(css * dpr);
  if (cv.width !== px) { cv.width = cv.height = px; cbg = null; }
  if (!cbg) cbg = CDraw.makeBg(px);
  return px;
}
function canAim() {
  const r = cur;
  return !!r && r.game === "carrom" && r.status === "playing" && !r.shot && !anim && r.turn === myMark();
}
function paintCarrom() {
  const r = cur; if (!r || r.game !== "carrom") return;
  const px = sizeCanvas(), me = myMark(); cs.flip = me === "O";
  let bodies = r.coins, striker = null, aim = null, blocked = false;
  if (anim) {
    bodies = anim.sim.bodies.filter((b) => b.id !== "s");
    const s = anim.sim.bodies[anim.sim.bodies.length - 1];
    striker = s.on ? { x: s.x, y: s.y } : null;
  } else if (canAim()) {
    striker = { x: cs.sx, y: Carrom.BASE_Y[me] };
    blocked = Carrom.strikerBlocked(r.coins, striker.x, striker.y);
    aim = cs.aim;
  }
  CDraw.paint(cctx, px, cbg, { bodies, striker, flip: cs.flip, aim, blocked });
}

function renderCarrom(r, me) {
  cs.flip = me === "O";
  const mine = r.status === "playing" && r.turn === me && !r.shot;
  $("strikerRow").hidden = !mine;
  if (mine) $("strikerX").value = cs.sx;
  if (r.shot) { if (!anim || anim.n !== r.shot.n) startAnim(r); }
  else { if (anim) stopAnim(); paintCarrom(); }
  const off = (t) => r.coins.filter((c) => c.t === t && !c.on).length;
  const qn = { board: "on the board", pendX: "White must cover it", pendO: "Black must cover it", X: "White's", O: "Black's" }[r.queen] || "";
  $("cinfo").textContent = "White " + off("w") + "/9  \u00b7  Black " + off("b") + "/9  \u00b7  Queen: " + qn + (r.msg ? "\n" + r.msg : "");
  if (r.status === "waiting") return waitText(r);
  if (r.status === "won") return (r.winner === me ? "You win!" : "You lose. Rematch?") + (r.reason === "resignation" ? " (resignation)" : "");
  if (r.shot) return "Shot in motion...";
  if (r.turn !== me) return (r.turn === "X" ? r.xName : r.oName) + "'s turn";
  return "Your turn: slide the striker, then drag back and release";
}

function stopAnim() { if (anim) { cancelAnimationFrame(anim.raf); anim = null; } }
function startAnim(r) {
  stopAnim();
  const sim = Carrom.makeSim(r.coins, r.shot);
  anim = { n: r.shot.n, by: r.shot.by, sim, last: performance.now(), acc: 0, raf: 0 };
  cs.aim = null;
  const tick = (now) => {
    if (!anim || anim.sim !== sim) return;
    anim.acc += Math.min(now - anim.last, 100); anim.last = now;
    let k = 0;
    while (anim.acc >= Carrom.STEP_MS && k < 16 && !Carrom.settled(sim)) { Carrom.step(sim); anim.acc -= Carrom.STEP_MS; k++; }
    paintCarrom();
    if (Carrom.settled(sim)) return finishShot(anim);
    anim.raf = requestAnimationFrame(tick);
  };
  anim.raf = requestAnimationFrame(tick);
}
// The shooter writes the result at once. The other phone waits 5 s, then writes it too if nobody has (shooter lost connection).
function finishShot(a) {
  const run = () => { if (anim === a || !a.committed) { a.committed = true; commitShot(a.n, a.sim, a.by); } };
  if (a.by === myMark()) run(); else setTimeout(() => { if (anim === a) run(); }, 5000);
}
async function commitShot(n, sim, by) {
  const ref = doc(db, "rooms", roomCode), other = by === "X" ? "O" : "X";
  try {
    await runTransaction(db, async (t) => {
      const s = await t.get(ref); if (!s.exists()) return;
      const r = s.data(); if (!r.shot || r.shot.n !== n) return;
      const res = Carrom.resolve({ coins: r.coins, queen: r.queen }, sim, by);
      t.update(ref, { coins: res.coins, queen: res.queen, turn: res.keep ? by : other, shot: null, msg: res.msg,
        status: res.winner ? "won" : "playing", winner: res.winner, reason: res.winner ? "all coins pocketed" : "" });
    });
  } catch (e) { /* the other phone will finish it */ }
}

async function shoot(a, me) {
  const r = cur, n = (r.sn || 0) + 1, spd = a.power * Carrom.VMAX;
  const shot = { n, by: me, x: cs.sx, y: Carrom.BASE_Y[me], vx: Math.round(a.ux * spd * 1000) / 1000, vy: Math.round(a.uy * spd * 1000) / 1000 };
  try { await updateDoc(doc(db, "rooms", roomCode), { shot, sn: n, msg: "" }); }
  catch (e) { $("status").textContent = "Shot failed. Check your internet."; }
}

function toBoard(e) {
  const rc = cv.getBoundingClientRect(), k = CDraw.TOTAL / rc.width;
  let x = (e.clientX - rc.left) * k - CDraw.F, y = (e.clientY - rc.top) * k - CDraw.F;
  if (cs.flip) { x = Carrom.W - x; y = Carrom.W - y; }
  return [x, y];
}
function aimFrom(e) {
  const [x, y] = toBoard(e), dx = cs.sx - x, dy = Carrom.BASE_Y[myMark()] - y, len = Math.hypot(dx, dy);
  if (len < 4) return { ux: 0, uy: 0, power: 0 };
  return { ux: dx / len, uy: dy / len, power: Math.min(len, 170) / 170 };
}
cv.onpointerdown = (e) => { if (!canAim()) return; cv.setPointerCapture(e.pointerId); cs.aim = aimFrom(e); paintCarrom(); e.preventDefault(); };
cv.onpointermove = (e) => { if (!cs.aim) return; cs.aim = aimFrom(e); paintCarrom(); };
cv.onpointerup = (e) => {
  if (!cs.aim) return;
  const a = aimFrom(e), me = myMark(); cs.aim = null;
  if (a.power < 0.06) return paintCarrom();
  if (Carrom.strikerBlocked(cur.coins, cs.sx, Carrom.BASE_Y[me])) { $("cinfo").textContent = "A coin is in the way. Slide the striker first."; return paintCarrom(); }
  shoot(a, me);
};
cv.onpointercancel = () => { cs.aim = null; paintCarrom(); };
$("strikerX").oninput = () => { cs.sx = +$("strikerX").value; paintCarrom(); };
window.addEventListener("resize", () => { cbg = null; paintCarrom(); });

// ---------- Mini Indian Ludo ----------
const lcv = $("lcanvas"), lctx = lcv.getContext("2d"), TPP = Ludo.TOKENS_PER_PLAYER;
const L = { room: null, shown: [], lastRn: 0, lastDice: 1, rolling: false, face: 1, raf: 0, last: 0, bg: null, auto: null };
const myMarkL = () => (cur && cur.x === user.uid ? "X" : "O");
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
for (let i = 0; i < 9; i++) $("ludoDice").appendChild(document.createElement("i"));
const setDice = (v) => [...$("ludoDice").children].forEach((e, i) => e.classList.toggle("on", PIPS[v].includes(i)));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { L.bg = null; });

function ludoSize() {
  const css = Math.min(460, $("ludoWrap").clientWidth || 400), dpr = Math.min(window.devicePixelRatio || 1, 2.5), px = Math.round(css * dpr);
  if (lcv.width !== px) { lcv.width = lcv.height = px; L.bg = null; }
  if (!L.bg) L.bg = LDraw.makeBg(px);
  return px;
}
const ludoAnimating = () => !!cur && L.shown.some((p, i) => p !== cur.tk[i]);
function ludoMovable() {                         // tokens I can tap right now
  const r = cur, me = myMarkL();
  if (!r || r.game !== "ludo" || r.status !== "playing" || r.turn !== me || r.dice == null || r.noMove || L.rolling || ludoAnimating()) return [];
  return Ludo.legalMoves(r.tk, me, r.dice);
}

function renderLudo(r, me) {
  if (L.room !== roomCode) {                      // first time in this room: no animation
    L.room = roomCode; L.shown = r.tk.slice(); L.lastRn = r.rn || 0; L.rolling = false;
    if (L.auto) { clearTimeout(L.auto.timer); L.auto = null; }
  } else if ((r.rn || 0) !== L.lastRn) { L.lastRn = r.rn || 0; if (r.dice != null) startRolling(); }
  if (r.dice != null) L.lastDice = r.dice;
  ludoSize();
  if (!L.raf) { L.last = 0; L.raf = requestAnimationFrame(ludoLoop); }
  return ludoUI();
}
function stopLudo() {
  cancelAnimationFrame(L.raf); L.raf = 0; L.room = null; L.rolling = false;
  if (L.auto) { clearTimeout(L.auto.timer); L.auto = null; }
}
function startRolling() {
  L.rolling = true; const t0 = performance.now();
  const tick = () => {
    if (!L.rolling) return;
    if (performance.now() - t0 > 650) { L.rolling = false; if (cur && cur.game === "ludo") $("status").textContent = ludoUI(); return; }
    L.face = 1 + Math.floor(Math.random() * 6); setDice(L.face); setTimeout(tick, 75);
  };
  tick();
}

function ludoLoop(now) {
  const r = cur;
  if (!r || r.game !== "ludo" || L.room !== roomCode) { L.raf = 0; return; }
  const dt = Math.min(now - (L.last || now), 80); L.last = now;
  let changed = false;
  for (let i = 0; i < r.tk.length; i++) {
    const t = r.tk[i], s = L.shown[i];
    if (s === t) continue;
    changed = true;
    if (t < s) L.shown[i] = t;                     // sent home: snap
    else if (s === -1) L.shown[i] = 0;             // leaves the yard
    else L.shown[i] = Math.min(t, s + dt / 110);   // hops about 9 cells a second
  }
  if (changed && !ludoAnimating()) $("status").textContent = ludoUI();   // hop finished: unlock the dice
  const px = ludoSize(), mv = ludoMovable();
  LDraw.paint(lctx, px, L.bg, r.tk.map((_, i) => ({ pl: i < TPP ? "X" : "O", k: i % TPP, p: L.shown[i], glow: mv.includes(i) })), now);
  L.raf = requestAnimationFrame(ludoLoop);
}

function ludoUI() {
  const r = cur, me = myMarkL(), mine = r.status === "playing" && r.turn === me, busy = L.rolling || ludoAnimating();
  setDice(L.rolling ? L.face : (r.dice != null ? r.dice : L.lastDice));
  $("ludoDice").classList.toggle("rolling", L.rolling);
  $("ludoRoll").disabled = !(mine && r.dice == null && !busy);
  $("ludoRoll").textContent = mine && r.dice == null ? "Roll dice" : "Waiting...";
  const home = (pl) => Ludo.tokensOf(pl).filter((i) => r.tk[i] === Ludo.HOME).length;
  $("linfo").textContent = "Pink " + home("X") + "/" + TPP + " home  \u00b7  Yellow " + home("O") + "/" + TPP + " home" + (r.msg ? "\n" + r.msg : "");
  const mv = ludoMovable(), nm = r.turn === "X" ? r.xName : r.oName;
  if (mine && !busy && r.dice != null) {
    const key = (r.rn || 0) + (r.noMove ? "p" : mv.length === 1 ? "m" + mv[0] : "");
    if (key !== "" + (r.rn || 0) && (!L.auto || L.auto.key !== key)) {
      if (L.auto) clearTimeout(L.auto.timer);
      const rn = r.rn || 0, one = mv[0], pass = r.noMove;
      L.auto = { key, timer: setTimeout(() => { if (cur && (cur.rn || 0) === rn) (pass ? ludoPass(rn) : ludoMove(one)); }, pass ? 1100 : 650) };
    }
  }
  if (r.status === "waiting") return waitText(r);
  if (r.status === "won") return r.winner === me ? "You win!" : "You lose. Rematch?";
  if (L.rolling) return "Rolling...";
  if (!mine) return r.dice == null ? nm + "'s turn" : nm + " rolled " + r.dice;
  if (r.dice == null) return "Your turn: roll the dice";
  if (r.noMove) return r.msg || "No move possible";
  return mv.length > 1 ? "Tap a glowing flower to move" : "Moving...";
}

async function ludoRoll() {
  const r = cur, me = myMarkL();
  if (!r || r.game !== "ludo" || r.status !== "playing" || r.turn !== me || r.dice != null || L.rolling || ludoAnimating()) return;
  const v = Ludo.rollDie(), sixes = v === 6 ? (r.sixes || 0) + 1 : 0, forfeit = sixes === 3;
  const noMove = forfeit || Ludo.legalMoves(r.tk, me, v).length === 0;
  try {
    await updateDoc(doc(db, "rooms", roomCode), { dice: v, noMove, rn: (r.rn || 0) + 1, sixes: forfeit ? 0 : sixes,
      msg: forfeit ? "Three sixes in a row! Turn lost." : noMove ? "No move possible." : "" });
  } catch (e) { $("status").textContent = "Roll failed. Check your internet."; }
}
async function ludoPass(rn) {
  const ref = doc(db, "rooms", roomCode);
  try {
    await runTransaction(db, async (t) => {
      const s = await t.get(ref); if (!s.exists()) return;
      const r = s.data(); if ((r.rn || 0) !== rn || r.dice == null || r.status !== "playing") return;
      t.update(ref, { turn: r.turn === "X" ? "O" : "X", dice: null, noMove: false, sixes: 0 });
    });
  } catch (e) {}
}
async function ludoMove(i) {
  const me = myMarkL(), ref = doc(db, "rooms", roomCode), rn = cur ? (cur.rn || 0) : 0;
  try {
    await runTransaction(db, async (t) => {
      const s = await t.get(ref); if (!s.exists()) return;
      const r = s.data();
      if (r.status !== "playing" || r.turn !== me || r.dice == null || r.noMove || (r.rn || 0) !== rn) return;
      if (!Ludo.legalMoves(r.tk, me, r.dice).includes(i)) return;
      const res = Ludo.applyMove(r.tk, me, i, r.dice), won = Ludo.hasWon(res.tk, me), other = me === "X" ? "O" : "X";
      const msg = res.captured ? "Captured! Roll again." : res.home ? "A flower reached home! Roll again." : r.dice === 6 ? "Six! Roll again." : "";
      t.update(ref, { tk: res.tk, dice: null, noMove: false, turn: res.extra ? me : other, sixes: r.dice === 6 ? (r.sixes || 0) : 0,
        msg: won ? "All flowers are home!" : msg, status: won ? "won" : "playing", winner: won ? me : "", reason: won ? "all tokens home" : "" });
    });
  } catch (e) {}
}
$("ludoRoll").onclick = ludoRoll;
lcv.onpointerdown = (e) => {
  const mv = ludoMovable(); if (!mv.length) return;
  const rc = lcv.getBoundingClientRect(), k = LDraw.UNITS / rc.width, x = (e.clientX - rc.left) * k - 1, y = (e.clientY - rc.top) * k - 1;
  let best = -1, bd = 0.95;
  for (const i of mv) { const pos = LDraw.tokenPos(i < TPP ? "X" : "O", i % TPP, L.shown[i]), d = Math.hypot(pos[0] - x, pos[1] - y); if (d < bd) { bd = d; best = i; } }
  if (best >= 0) ludoMove(best);
};
window.addEventListener("resize", () => { L.bg = null; });
