# FitMon

A pocket workout tracker from [Fun by Tuko](https://bytuko.fun): log your sets, rate how
each one felt, and a pixel buddy from Farm Hop levels up as you train.
Lives at **tuckermills.com/fitmon**.

Plain HTML, CSS and JavaScript with no build step. It lives in the tuckermills portfolio repo
as `fitmon/`, so GitHub Pages serves it there. Works offline at the gym (`sw.js`) and can be added
to the Home Screen.

This replaced the first FitMon (Dec 2026). Its saves carry over by themselves: the old
`fitmon.v1` save on a phone, and the old format in the account, are turned into sets on first open.

## What it does
- **Start session** on the home screen always opens a new, empty gym session (a day can have
  several): the LCD shows its clock, with **Finish** and **Add exercise**. It stays open across
  reloads (and devices, when signed in) until you finish it; finishing an empty one leaves nothing.
  Imported days and older logs, which have no sessions, show as one session per day.
- **Add exercise** opens a picker with the Planet Fitness machines, what you did last gym day
  first → weight and reps → **Start**. Your hopper does the exercise while a timer runs;
  **Log It** asks how it felt (5 colours, dark green very easy to dark red very hard / fail) and
  lets you fix weight, reps and time, then takes you back to the session. Tap any logged set to edit
  or delete it; past gym days can be added to from History.
- **Recent / Calendar** on the home screen: the last few sessions, or a week you swipe through
  (or the whole month) with a dot for each session, coloured by its hardest set, and the chosen
  day's sessions underneath. **Progress ›** sits beside it. The app remembers which view you used.
- **Look**: the whole screen is the device. The bright LCD runs edge to edge (a lavender gym:
  block wall with a pink and butter stripe, rubber floor), everything under it sits on a dark
  bytuko-purple LCD, lists are flat rows, and what used to pop up takes the whole screen.
  Buttons are lit like the LCD's own.
- **Your own device**: the whole interface takes the chosen hopper's Hearth & Highlands colours
  (`js/theme.js`): the shell is its primary, the buttons its secondary, the dark below and the lit
  screen are derived third and fourth colours. Every text pairing is contrast-checked (4.5:1).
  The "How did it feel?" faces and difficulty colours are the same on every device.
- **Locked screen**: the top bar, LCD and its buttons stay put; only the lists and pages below scroll.
- **Radio**: the pixel radio on the left of the LCD opens Fantasy Radio Companion's built-in
  stations (`js/radio.js`), with now-playing for the stations that publish it, lock-screen
  controls, and the last station and volume remembered. Final Fantasy Radio is http-only, so (as
  in FRC) it only plays in the Windows app. **+ Add station** takes a stream address or a .pls / .m3u
  link. Your own stations are one list for every Fun by Tuko app with a radio
  (`account/tuko-stations.js`): kept on the phone, and in the Tuko account when signed in, as
  `users/{uid}/apps/radio`. Fantasy Radio Companion's website has a copy of that file and of
  `account/tuko-account.js`: change them here first, then copy them over.
- **Cardio** (treadmill, elliptical, stair climber, bike, rowing, and anything named run, walk,
  spin…) is timed instead of weighed: set a goal in minutes, the timer tells you when you reach
  it, and Log It keeps the time. The treadmill and stair climber also take calories burned, and the
  stair climber floors climbed, on Log It or later in the set's editor. Seated Row and push-ups,
  pull-ups and sit-ups keep weight and reps.
- **History**: every session, with each set's difficulty colour.
- **Progress**: best set, estimated one-rep max (Epley) and a line of your heaviest set each day.
- **Your hopper**: any of the 13 Farm Hop hoppers, as rigged pixel sprites (`js/hoppers.js`, from
  the first FitMon) that act out each exercise on the lime LCD. Every set gives experience;
  harder sets give more.
- Pounds or kilograms (weights are kept in kg, so switching never loses anything).
- CSV export (with time, calories and floors), JSON backup and restore.

## Your spreadsheet
Never commit it: `.gitignore` blocks `.xlsx`, `.xls`, `.csv` and `.ods`. Import it in
the app instead (Settings → Import spreadsheet). New users aren't asked to import anything.

The Planet Fitness tracker layout (dates across row 1, exercises down column A, cells like
`70lb / 16x2` or `25m`, fill colour = how it felt) is read by `js/tracker-sheet.js` with no library.
Anything else goes through the general importer, which guesses the columns and lets you fix them:
- Date, Exercise, Weight, Reps, Sets, Difficulty
- blank dates and exercise names carry down from the row above
- `8/8/6` in one Reps cell becomes three sets (with `135/155/165` as their weights)
- Difficulty can be 1–5, RPE 6–10, words (easy, hard, fail…), or the **cell colour**
  of any column in an .xlsx (green, yellow, orange, red)
- importing the same file twice adds nothing twice

.xlsx/.xls/.ods are read with SheetJS, loaded from cdn.sheetjs.com only when you import.

## Account
Google sign-in and cloud saves through the shared Tuko account (`account/tuko-account.js`,
FitMon's copy of Farm Hop's, with `'fitmon'` added to `KNOWN_APPS`). The save is packed
small for Firestore: `users/{uid}/apps/fitmon`.

Before sign-in works:
1. Firebase console → **fun-by-tuko** → Firestore Database → Rules: add `'fitmon'` and `'radio'` (the shared
   stations) to the app list (see `account/firestore.rules`) and Publish.
2. Authentication → Settings → Authorized domains: `tuckermills.com` must be listed. Sign-in
   uses the site's own `/__/` helper on tuckermills.com (see `account/config.js`).

## Files
- `index.html`, `css/style.css`
- `js/main.js`: screens and saving · `js/data.js`: the save, units, levels
- `js/radio.js`: the radio · `js/theme.js`: each hopper's colours
- `js/hoppers.js`: the hoppers and their exercise moves · `js/sprites.js`: animates them · `js/import.js`: general spreadsheet import ·
  `js/tracker-sheet.js`: the Planet Fitness tracker layout
- `account/`: Tuko account, Firebase settings, Firestore rules
- `assets/`: icons · `sw.js`, `manifest.webmanifest`: offline and Home Screen

Run locally with any static server from the portfolio root, then open `/fitmon/`.
