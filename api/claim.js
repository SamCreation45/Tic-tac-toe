// POST /api/claim  { room: "ABCD" }  with header  Authorization: Bearer <Firebase ID token>
// Checks the finished game and adds coins. This is the ONLY place coins are written.
import admin from "firebase-admin";
import { processClaim } from "./_core.js";

function getDb() {
  if (!admin.apps.length) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set in Vercel");
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
  }
  return admin.firestore();
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Use POST" });
  try {
    const db = getDb();
    const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
    if (!m) return res.status(401).json({ ok: false, error: "Sign in first" });
    const decoded = await admin.auth().verifyIdToken(m[1]);
    const code = String((req.body && req.body.room) || "").toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) return res.status(400).json({ ok: false, error: "Bad room code" });
    const out = await processClaim(db, admin.firestore.FieldValue, decoded.uid, code);
    return res.status(out.status).json(out.body);
  } catch (e) {
    console.error("claim failed:", e.message);
    return res.status(500).json({ ok: false, error: "Server error" });
  }
}
