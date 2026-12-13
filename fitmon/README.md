# FitMon

A pocket gym log for bytuko.fun, served at tuckermills.com/fitmon. Static files only: drop this
folder into the tuckermills portfolio repo as `fitmon/`.

- `index.html`: the app (views, storage, Tuko account wiring)
- `sprites.js`: the Farm Hop cast as pixel sprites, and the exercise moves
- `tuko-account.js`: copy of farmhop/account/tuko-account.js with `fitmon` added to KNOWN_APPS
- `sheet-import.js`: reads an old tracker spreadsheet (.xlsx) on the device, when one is picked in Import

## Before Google sign-in works for FitMon

1. Add `'fitmon'` to the app list in Firestore's rules (`firestore.rules` in this folder has it
   already) and Publish them in the Firebase console.
2. Add `'fitmon'` to KNOWN_APPS in the other copies of tuko-account.js too (Farm Hop's and
   Highlands'), so "Delete my cloud saves" there also removes FitMon's.
