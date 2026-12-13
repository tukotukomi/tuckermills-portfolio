// The fun-by-tuko Firebase web app (same as farmhop/__/firebase/init.json).
// These settings are public by design: Firestore's rules do the protecting.
export const FIREBASE = {
  apiKey: 'AIzaSyDyj8JCrPoTyJ0aBVyftGmAp7RUD9-9UF8',
  appId: '1:1017717662779:web:e0ca54e2c124b5c5dea81e',
  // www.tuckermills.com serves Firebase's sign-in helper itself (see /__/ in the portfolio repo), so sign-in stays on this site.
  authDomain: /(^|\.)tuckermills\.com$/.test(location.hostname) ? location.hostname : 'fun-by-tuko.firebaseapp.com',
  messagingSenderId: '1017717662779',
  projectId: 'fun-by-tuko',
  storageBucket: 'fun-by-tuko.firebasestorage.app',
};
