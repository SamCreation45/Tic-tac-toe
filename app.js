import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously, signOut, updateProfile,
  RecaptchaVerifier, signInWithPhoneNumber } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, runTransaction, increment,
  collection, query, orderBy, limit, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, iceServers } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = (id) => document.getElementById(id);
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
let picked = null, cur = null;
let user = null, roomCode = null, unsubRoom = null, unsubUser = null, confirmation = null, leaving = false;

function show(id) { for (const s of ["auth", "lobby", "game"]) $(s).hidden = s !== id; }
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
  show("lobby"); loadLeaderboard();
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
        status: "waiting", winner: "", line: [], paid: false, created: Date.now() });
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
  stopVoice(); voice.lastStatus = null; roomCode = null; picked = null; cur = null;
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
  voice.me = me;
  $("youBadge").textContent = "You (" + me + ")";
  $("friendBadge").textContent = (me === "X" ? r.oName : r.xName) || "Waiting...";
  cur = r;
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
  let s;
  if (r.status === "waiting") s = "Share code " + roomCode + " with your friend";
  else if (r.status === "won") s = r.winner === me ? "You win! +10 coins" : "You lost. Rematch?";
  else if (r.status === "draw") s = "Draw. +3 coins";
  else if (r.turn !== me) s = (r.turn === "X" ? r.xName : r.oName) + "'s turn";
  else if (placing) s = "Your turn: place a piece (" + (3 - myCount) + " left)";
  else s = picked === null ? "Your turn: tap one of your pieces" : "Now tap an empty box";
  $("status").textContent = s;
  $("share").hidden = r.status !== "waiting";
  $("again").hidden = !(r.status === "won" || r.status === "draw");
  if ((r.status === "won" || r.status === "draw") && !r.paid && me === "X") payout(r);
  // friend left while voice was on: restart so the next friend can connect
  if (me === "X" && voice.on && voice.lastStatus === "playing" && r.status === "waiting") restartVoice();
  voice.lastStatus = r.status;
}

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
  try {
    await updateDoc(doc(db, "rooms", roomCode), { board: "---------", turn: "X", status: "playing", winner: "", line: [], paid: false });
  } catch (e) { $("status").textContent = "Could not start a rematch."; }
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
