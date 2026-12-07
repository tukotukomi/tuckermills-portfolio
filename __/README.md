# Firebase sign-in helper, served from www.tuckermills.com

The same files as `farmhop.fun/__/` (see that repo's `__/README.md`), so "Sign in with
Google" on tuckermills.com (Hearth & Highlands' cross-device resume) returns to
`https://www.tuckermills.com/__/auth/handler` instead of `fun-by-tuko.firebaseapp.com`.
That keeps sign-in working in Safari and in iPhone Home Screen apps, which block the
third-party storage the firebaseapp.com helper relies on.

The files come from `https://fun-by-tuko.firebaseapp.com/__/auth/<file>`; download them
again now and then to pick up Firebase's fixes. `firebase/init.json` is the project's web
config with this site as its auth domain.

Needs, once, in the consoles:
- Firebase > Authentication > Settings > Authorized domains: `www.tuckermills.com`.
- Google Cloud > APIs & Services > Credentials > "Web client (auto created by Google
  Service)" > Authorized redirect URIs: `https://www.tuckermills.com/__/auth/handler`.
