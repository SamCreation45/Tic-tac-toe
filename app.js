import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously, signOut, updateProfile,
  RecaptchaVerifier, signInWithPhoneNumber } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, runTransaction, increment,
  collection, query, orderBy, limit, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, iceServers } from "./firebase-config.js";
import * as Chess from "./chess-engine.js";
import { pieceSvg } from "./chess-pieces.js";
import * as Carrom from "./carrom-engine.js";
import * as CDraw from "./carrom-draw.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = (id) => document.getElementById(id);
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
let anim = null, cbg = null, cs = { sx: 400, aim: null, flip: false };
let picked = null, cur = null, csel = null, promoMoves = null, gameChoice = "ttt", resignArmed = false;
let user = null, roomCode = null, unsubRoom = null, unsubUser = null, confirmation = null, leaving = false;

function show(id) {
  for (const s of ["auth", "home", "lobby", "game"]) $(s).hidden = s !== id;
  if (id !== "game") {
    document.body.classList.toggle("chess", id === "lobby" && gameChoice === "chess");
    document.body.classList.toggle("carrom", id === "lobby" && gameChoice === "carrom");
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
  show("home"); loadLeaderboard();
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

$("create").onclick = async () => {
  $("lobbyMsg").textContent = "";
  try {
    for (let tries = 0; tries < 6; tries++) {
      const code = newCode(), ref = doc(db, "rooms", code);
      if ((await getDoc(ref)).exists()) continue;
      await setDoc(ref, { board: "---------", turn: "X", x: user.uid, xName: nameOf(), o: null, oName: "",
        status: "waiting", winner: "", line: [], paid: false, created: Date.now(),
        game: gameChoice,
        ...(gameChoice === "chess" ? { fen: Chess.START, last: [], reason: "" }
          : gameChoice === "carrom" ? { coins: Carrom.initialCoins(), queen: "board", shot: null, sn: 0, msg: "", reason: "" } : {}) });
      return enter(code);
    }
    $("lobbyMsg").textContent = "Could not create a room. Try again.";
  } catch (e) { $("lobbyMsg").textContent = "Could not create a room: " + e.message; }
};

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
  show("game"); $("roomCode").textContent = "Room code: " + code;
  unsubRoom = onSnapshot(doc(db, "rooms", code), (s) => {
    if (s.exists()) return render(s.data());
    if (!leaving) $("lobbyMsg").textContent = "The room was closed.";
    exitToLobby();
  });
}
function cleanupRoom() {
  if (unsubRoom) { unsubRoom(); unsubRoom = null; }
  stopVoice(); voice.lastStatus = null; roomCode = null; picked = null; cur = null; csel = null; promoMoves = null; stopAnim();
  document.body.classList.remove("chess", "carrom");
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
      else if (r.o === user.uid) await updateDoc(ref, { o: null, oName: "", status: "waiting", board: "---------",
        turn: "X", winner: "", line: [], paid: false });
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
  const chess = r.game === "chess", carrom = r.game === "carrom";
  voice.me = me; cur = r;
  document.body.classList.toggle("chess", chess);
  document.body.classList.toggle("carrom", carrom);
  $("board").hidden = chess || carrom; $("chessWrap").hidden = !chess; $("carromWrap").hidden = !carrom;
  $("resign").hidden = !((chess || carrom) && r.status === "playing");
  $("youBadge").textContent = "You (" + (chess || carrom ? (me === "X" ? "White" : "Black") : me) + ")";
  $("friendBadge").textContent = (me === "X" ? r.oName : r.xName) || "Waiting...";
  $("status").textContent = chess ? renderChess(r, me) : carrom ? renderCarrom(r, me) : renderTtt(r, me);
  $("share").hidden = r.status !== "waiting";
  $("again").hidden = !(r.status === "won" || r.status === "draw");
  if ((r.status === "won" || r.status === "draw") && !r.paid && me === "X") payout(r);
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
  if (r.status === "waiting") return "Share code " + roomCode + " with your friend";
  if (r.status === "won") return r.winner === me ? "You win! +10 coins" : "You lost. Rematch?";
  if (r.status === "draw") return "Draw. +3 coins";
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

  if (r.status === "waiting") return "Share code " + roomCode + " with your friend";
  if (r.status === "won") return (r.winner === me ? "You win by " : "You lose by ") + (r.reason || "checkmate") + (r.winner === me ? "! +10 coins" : ". Rematch?");
  if (r.status === "draw") return "Draw by " + (r.reason || "agreement") + ". +3 coins";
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
  const T = { ttt: "Tic-Tac-Toe", chess: "Chess", carrom: "Carrom" };
  $("gameTitle").textContent = T[g] + ": play with a friend";
  $("gameInfo").textContent = g === "chess"
    ? "Greek mythology chess: Zeus, Athena, Apollo, Pegasus and more. Full chess rules. The room creator plays White."
    : g === "carrom"
    ? "Classic Synco-style carrom board. Slide your striker, drag back and release to shoot. Pocket all your coins and the queen. Creator plays White."
    : "Each player has 3 pieces. Place them, then move them to any empty box. First to make 3 in a row wins.";
  $("lobbyMsg").textContent = "";
}
$("pickTtt").onclick = () => { setGame("ttt"); show("lobby"); };
$("pickChess").onclick = () => { setGame("chess"); show("lobby"); };
$("pickCarrom").onclick = () => { setGame("carrom"); show("lobby"); };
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

// The room creator's browser pays coins once per game (fun coins only; see README for the secure upgrade).
async function payout(r) {
  const ref = doc(db, "rooms", roomCode);
  try {
    const ok = await runTransaction(db, async (t) => {
      const s = await t.get(ref); if (!s.exists() || s.data().paid) return false;
      t.update(ref, { paid: true }); return true;
    });
    if (!ok) return;
    const give = (uid, coins, win) => updateDoc(doc(db, "users", uid), { coins: increment(coins), wins: increment(win) });
    if (r.status === "draw") { await give(r.x, 3, 0); await give(r.o, 3, 0); }
    else await give(r.winner === "X" ? r.x : r.o, 10, 1);
  } catch (e) { /* ignore; coins are for fun */ }
}

$("again").onclick = async () => {
  const g = cur && cur.game;
  const fresh = g === "chess"
    ? { fen: Chess.START, last: [], reason: "", turn: "X", status: "playing", winner: "", paid: false }
    : g === "carrom"
    ? { coins: Carrom.initialCoins(), queen: "board", shot: null, msg: "", reason: "", turn: "X", status: "playing", winner: "", paid: false }
    : { board: "---------", turn: "X", status: "playing", winner: "", line: [], paid: false };
  try { await updateDoc(doc(db, "rooms", roomCode), fresh); }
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
  if (r.status === "waiting") return "Share code " + roomCode + " with your friend";
  if (r.status === "won") return (r.winner === me ? "You win! +10 coins" : "You lose. Rematch?") + (r.reason === "resignation" ? " (resignation)" : "");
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
