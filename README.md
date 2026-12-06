# Kali Kootam Web - Final version

Neon Tic-Tac-Toe with live voice chat. Free stack: Firebase (login + database), GitHub (code), Vercel (website).
No build step and nothing to install. Coins are for fun only (no cash).

Files: index.html, style.css, app.js (the game), firebase-config.js (YOUR keys), firestore.rules (database security),
manifest.json + icons (install on phone), vercel.json (microphone permission).

------------------------------------------------------------
## 1. Accounts (all free)
- Google account (for Firebase)  - github.com account  - vercel.com account (sign up with GitHub)

## 2. Firebase setup (10 minutes)
1. Open console.firebase.google.com > Add project > give a name > continue (Analytics can be off).
2. Left menu Build > **Authentication** > Get started > Sign-in method:
   - enable **Anonymous** (guest login)
   - enable **Phone** (OTP login). Phone SMS has limits or may need the paid Blaze plan; check current rules.
     For free testing: Phone > "Phone numbers for testing" > add a fake number and a fixed code.
3. Left menu Build > **Firestore Database** > Create database > choose a location near you (e.g. Mumbai) > Production mode.
4. In Firestore open the **Rules** tab > delete everything > paste all of `firestore.rules` > **Publish**.
5. Project settings (gear icon) > General > "Your apps" > click the Web icon `</>` > register app (skip Hosting)
   > copy the `firebaseConfig` values.
6. Open `firebase-config.js` and paste the values (apiKey, authDomain, projectId, appId). Save.

## 3. Test on your computer (optional but recommended)
Open a terminal in this folder and run:  `python3 -m http.server 8000`   (or `npx serve`)
Open http://localhost:8000 in Chrome. Use two browser windows (one normal, one Incognito) as two players.
Guest login, microphone and rooms all work on localhost.

## 4. Put the code on GitHub (no git commands needed)
1. github.com > New repository > name `kali-kootam-web` > Public or Private > Create.
2. Click "uploading an existing file" > drag ALL files from this folder (not the folder itself) > Commit changes.
   (Or with git: `git init`, `git add .`, `git commit -m "first"`, add the remote, `git push -u origin main`.)

## 5. Deploy on Vercel
1. vercel.com > Add New > Project > Import your `kali-kootam-web` repo.
2. Framework Preset: **Other**. Leave build and output settings empty. Click **Deploy**.
3. You get a link like `kali-kootam-web.vercel.app`.

## 6. Allow your Vercel link in Firebase (very important)
Firebase > Authentication > Settings > **Authorized domains** > Add domain > paste `kali-kootam-web.vercel.app`
(without https://). Without this, login fails.

## 7. Play with a friend
1. Both open your Vercel link on their phones. Choose "Play as guest".
2. Player 1: **Create room** > tap **Share room code** (sends the code by WhatsApp etc.).
3. Player 2: type the 4-letter code > **Join room**.
4. Both tap **Join voice** and allow the microphone. A green glow shows who is speaking. Use Mute when needed.
5. Win = 10 coins, draw = 3 coins. Top 5 players show on the leaderboard.
Install like an app: Chrome menu > "Add to Home screen" (iPhone Safari: Share > Add to Home Screen).

## 8. Updating the game later
Change a file on GitHub (pencil icon) or push with git. Vercel redeploys in about a minute.
If you change `firestore.rules`, paste it again in Firebase > Firestore > Rules > Publish.

## 9. If voice does not connect (TURN server)
Voice goes phone to phone. On some mobile networks that is blocked and you see "Voice could not connect".
Fix with a TURN server (relay):
1. Create a free account at a TURN provider (for example metered.ca Open Relay, or Cloudflare). Check their current free limits.
2. Copy the TURN url, username and password they give you.
3. In `firebase-config.js`, remove the `//` in front of the TURN line and fill in the three values. Commit. Redeploy.
Note: these values are visible in the browser. Use a free/limited account, never a card-linked key without usage limits.

## 10. Troubleshooting
| Problem | Fix |
|---|---|
| "auth/unauthorized-domain" | Do step 6 |
| "Missing or insufficient permissions" | Publish `firestore.rules` (step 2.4) |
| Blank page / nothing happens | Check `firebase-config.js` values, open browser console (F12) |
| OTP not arriving | Use Phone testing numbers, or guest login |
| No microphone prompt | Use the https:// Vercel link, allow mic in browser site settings |
| Can't hear friend | Tap anywhere on screen once; both must tap Join voice; see step 9 |
| Friend left and came back | Creator: Leave voice then Join voice (it also restarts automatically) |

## 11. Known limits (honest list)
- Coins are paid by the browser. Rules cap them (+10 per update), but a technical user could still inflate the leaderboard.
  Fine for friends. For a public launch, move payouts to a Cloud Function (Firebase Blaze plan) and remove client coin writes.
- Rooms are not auto-deleted if both players just close the browser. Add a Firestore TTL policy on `created` later.
- Keep it free-to-play: no deposits, no cash prizes (Indian law bans real-money games).
