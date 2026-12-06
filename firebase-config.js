// Your Firebase web config (these keys are public identifiers, not passwords; security comes from firestore.rules).
export const firebaseConfig = {
  apiKey: "AIzaSyDFUieF7FGFPYybYFzeZBJcBN2tw0B6oYE",
  authDomain: "tic-tac-toe-4cc46.firebaseapp.com",
  projectId: "tic-tac-toe-4cc46",
  storageBucket: "tic-tac-toe-4cc46.firebasestorage.app",
  messagingSenderId: "200451739606",
  appId: "1:200451739606:web:ec27a67c235d5508b3de77"
};

// Voice chat servers. If voice fails on mobile data, add a TURN server line (see README, section 9).
export const iceServers = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  // { urls: "turn:YOUR_TURN_HOST:443?transport=tcp", username: "YOUR_USER", credential: "YOUR_PASSWORD" },
];
