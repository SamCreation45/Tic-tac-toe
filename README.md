# Kali Kootam Web - Final version

Neon Tic-Tac-Toe with live voice chat. Free stack: Firebase (login + database), GitHub (code), Vercel (website).
No build step and nothing to install. Coins are for fun only (no cash).

Games: Tic-Tac-Toe (3 pieces) and Greek mythology Chess. Files: index.html, style.css, app.js (rooms, voice, UI), chess-engine.js (chess rules), chess-pieces.js (Greek piece art), firebase-config.js (YOUR keys), firestore.rules (database security),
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
5. Rules: each player has only 3 pieces. Place all 3, then move your pieces (tap your piece, then tap any empty box) until someone makes 3 in a row. Win = 10 coins. Top 5 players show on the leaderboard.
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

## 12. Game 2: Greek mythology chess
- Lobby: choose **Chess**, then Create room. The creator plays White, the friend plays Black. Voice chat works the same.
- Pieces: Zeus (king), Athena (queen), Doric temple (rook), Apollo's lyre (bishop), Pegasus (knight), Spartan hoplite (pawn).
- Board: hand-painted style tiles with a gold-and-terracotta Greek key (meander) frame.
- Full rules: castling, en passant, promotion (you choose the piece), check, checkmate, stalemate, insufficient material, 50-move draw, resign.
- Not included yet: threefold repetition draw, draw offers, clock.
- Updating from the Tic-Tac-Toe version: upload these 5 files to GitHub (same names replace, new names are added):
  app.js, index.html, style.css, chess-engine.js, chess-pieces.js. No Firestore rules change is needed.

## 13. Home page = game hub
- After login the player sees **Choose your game**: Tic-Tac-Toe and Chess cards, plus "Coming soon" cards (Ludo, Carrom).
- Tap a game to open its room screen (Create room / Join with code). The "All games" button goes back home.
- To add a new game later: add a card in `index.html` (section `home`) and a render function in `app.js`.
- Updating from the chess version: upload only `app.js`, `index.html` and `style.css` to GitHub.

## 14. Game 3: Carrom (Synco-style board)
- Home > Carrom > Create room. The creator plays White, the friend plays Black. Each player sees their own side at the bottom.
- How to shoot: slide the striker along your baseline with the slider, then touch the board, drag BACK (like a catapult) and release.
  The white dotted line shows where the striker will go. The bar at the bottom shows power.
- Rules: pocket your own coin and you play again. Pocketing the striker is a foul (one of your coins goes back). Pocketing the queen
  needs a cover (pocket one of your own coins in the same or the next shot) or the queen returns to the center. You cannot pocket
  your last coin before the queen. Clear all 9 of your coins to win.
- Physics runs on both phones with the same code, and the shooter's phone saves the final result (the other phone saves it after 5 seconds if needed).
- New app icon: a "K" with carrom coins (files icon-96.png, icon-192.png, icon-512.png).
- Updating from the chess version: upload app.js, index.html, style.css, carrom-engine.js, carrom-draw.js, icon-96.png, icon-192.png, icon-512.png.

## 15. Game 4: Mini Indian Ludo (pastel flower theme)
- Home > Mini Ludo > Create room. 2 players: the creator is Pink, the friend is Yellow. Each has 2 flower tokens (mini game).
  To play with 4 tokens each, change `TOKENS_PER_PLAYER` to 4 in `ludo-engine.js`.
- Rules (Indian Ludo): roll a 6 to bring a flower out of the yard. A 6 gives another roll. You need the exact number to reach home.
  Landing on another player's flower sends it back to the yard (not on star squares, which are safe) and gives you another roll.
  Bringing a flower home also gives another roll. Three sixes in a row loses your turn. First to bring both flowers home wins.
- If only one move is possible it is played for you; if there is no move, the turn passes. Otherwise tap a glowing flower.
- Updating from the carrom version: upload ALL files again (new: ludo-engine.js, ludo-draw.js, ludo-icon.png; changed: app.js, index.html, style.css).

## 16. Public Quick Play, clean-up, policies and safe coins (version 2)
New in this version: Quick Play matchmaking, automatic room clean-up, Privacy Policy and Terms pages, and coins that only the server can change.

### A. Do these steps IN THIS ORDER
1. **Service account key (one time).** Firebase > gear icon > Project settings > **Service accounts** > **Generate new private key**.
   A `.json` file downloads. NEVER upload this file to GitHub. Open it as text and copy everything.
2. **Vercel secrets.** Vercel > your project > **Settings** > **Environment Variables** > add
   - Name `FIREBASE_SERVICE_ACCOUNT`, value = the whole JSON text you copied (Production + Preview). Save.
   - (Optional, for the daily clean-up) Name `CRON_SECRET`, value = any long random text. Save.
3. **Upload ALL files to GitHub** (this version adds `package.json`, the `api` folder, `privacy.html`, `terms.html`).
   On a phone you can only pick files, so create the folder like this: GitHub > Add file > **Create new file** > type `api/claim.js` as the name
   (the slash makes the folder) > paste the file text > Commit. Do the same for `api/_core.js` and `api/cleanup.js`.
4. Wait for Vercel to redeploy (about 1-2 minutes; the first time it also installs `firebase-admin`).
5. **Then** publish the new `firestore.rules` in Firebase > Firestore > Rules > Publish.
   (Publish the rules last: once they are live, browsers can no longer change coins, and only `/api/claim` can.)
6. Fill in the yellow `[...]` parts in `privacy.html` and `terms.html` (your name, email, city) and have them checked by a lawyer.

### B. How it works
- **Quick Play:** "Play now" joins a waiting public room, or makes one and waits. Waiting rooms send a heartbeat every 4 seconds, so ghost rooms are skipped.
  Two players who search at the same time are merged into the room with the smaller code. Private rooms (code + WhatsApp) work as before.
- **Safety with strangers:** public rooms show a stranger warning under voice, voice is always optional, and the **Report player** button saves a report
  (read them in Firebase > Firestore > `reports`).
- **Clean-up:** waiting rooms with no heartbeat for 2 minutes and any room older than 24 hours are deleted by any player's phone (rules allow it) and,
  if you set `CRON_SECRET`, by a daily Vercel job.
- **Coins:** after a game ends, both phones call `/api/claim`. The server checks you are a player, that the saved result is a real finished game
  (a real win line / checkmate / all coins out / all flowers home, or resignation), that the room is at least 40 seconds old, and pays once per game.
  Limits: one award per player per 30 seconds, 40 awards per day. Win = 10 coins, draw = 3 coins.

### C. Honest limits
- The server cannot replay every move, so two people with two accounts can still trade fake wins, but only up to the daily limit and only for fun coins.
- Free Firestore limit is 20,000 writes and 50,000 reads per day. Heartbeats, moves and Quick Play searches use them. Watch Firebase > Firestore > Usage.
- Test rooms and `claims` records are kept by Firestore; the daily clean-up only deletes rooms.

### D. If something goes wrong after this update
| Problem | Fix |
|---|---|
| Site shows 404 after the update | Vercel > Settings > Build and Deployment: leave Build Command and Output Directory EMPTY (Framework: Other), then redeploy |
| Coins do not increase | Vercel > Logs: look for `/api/claim`. Check `FIREBASE_SERVICE_ACCOUNT` is saved and you redeployed after saving it |
| "Missing or insufficient permissions" everywhere | Re-paste the whole `firestore.rules` and Publish |
| Quick Play never finds anyone | Both players must pick the SAME game and both be searching; waiting rooms show "Looking for a player..." |
| Deployment fails on `crons` | Remove the `crons` block from `vercel.json` (clean-up still happens from players' phones) |
