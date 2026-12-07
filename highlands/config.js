// Address of the game server (see server/). On a local dev page it uses
// `wrangler dev` on port 8787; online, the deployed worker.
export const SERVER = /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
  ? "ws://localhost:8787"
  : "wss://highlands-server.fractalize-studio.workers.dev";

// The Firebase web app's settings for "Sign in with Google" (the Tuko account shared with
// Farm Hop: see tuko-account.js), used to pick up your game on another device. Not
// secrets: Firestore's rules decide who can read what. Set to null to hide sign-in.
export const TUKO_FIREBASE = {
  apiKey: "AIzaSyDyj8JCrPoTyJ0aBVyftGmAp7RUD9-9UF8",
  // www.tuckermills.com serves Firebase's sign-in helper itself (see /__/), so sign-in
  // stays on this site (Safari and Home Screen apps need that).
  authDomain: /(^|\.)tuckermills\.com$/.test(location.hostname) ? location.hostname : "fun-by-tuko.firebaseapp.com",
  projectId: "fun-by-tuko",
  storageBucket: "fun-by-tuko.firebasestorage.app",
  messagingSenderId: "1017717662779",
  appId: "1:1017717662779:web:e0ca54e2c124b5c5dea81e",
};
