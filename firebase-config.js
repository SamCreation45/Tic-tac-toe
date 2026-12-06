// STEP 1: paste your Firebase web config here
// (Firebase Console > Project settings > General > Your apps > Web app > "Config").
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT",
  appId: "YOUR_APP_ID"
};

// STEP 2 (only if voice fails on mobile data): add a TURN server.
// Get free credentials from a TURN provider (see README, section 9), then remove the // below and fill in.
export const iceServers = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  // { urls: "turn:YOUR_TURN_HOST:443?transport=tcp", username: "YOUR_USER", credential: "YOUR_PASSWORD" },
];
