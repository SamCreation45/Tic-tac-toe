// Optional daily clean-up (Vercel cron, see vercel.json). Deletes abandoned and old rooms.
// Needs the CRON_SECRET environment variable in Vercel; without it this endpoint refuses to run.
import admin from "firebase-admin";

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== "Bearer " + secret) return res.status(403).json({ ok: false });
  try {
    if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
    const db = admin.firestore(), now = Date.now();
    const old = await db.collection("rooms").where("created", "<", now - 24 * 3600 * 1000).limit(400).get();
    const waiting = await db.collection("rooms").where("status", "==", "waiting").limit(400).get();
    const refs = new Map();
    old.forEach((d) => refs.set(d.id, d.ref));
    waiting.forEach((d) => { const r = d.data(); if (now - (r.hb || r.created || 0) > 120000) refs.set(d.id, d.ref); });
    const batch = db.batch(); refs.forEach((ref) => batch.delete(ref));
    if (refs.size) await batch.commit();
    return res.status(200).json({ ok: true, deleted: refs.size });
  } catch (e) {
    console.error("cleanup failed:", e.message);
    return res.status(500).json({ ok: false });
  }
}
