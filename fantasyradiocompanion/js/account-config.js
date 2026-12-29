// The fun-by-tuko Firebase web app, for signing in to the Tuko account (see tuko-account.js).
// These settings are public by design: Firestore's rules do the protecting.
export const FIREBASE = {
  apiKey: 'AIzaSyDyj8JCrPoTyJ0aBVyftGmAp7RUD9-9UF8',
  appId: '1:1017717662779:web:e0ca54e2c124b5c5dea81e',
  // Both sites this app is published on serve Firebase's sign-in helper themselves (/__/), so sign-in stays on the site.
  authDomain: /(^|\.)(tuckermills|fantasyradiocompanion)\.com$/.test(location.hostname) ? location.hostname : 'fun-by-tuko.firebaseapp.com',
  messagingSenderId: '1017717662779',
  projectId: 'fun-by-tuko',
  storageBucket: 'fun-by-tuko.firebasestorage.app',
};
