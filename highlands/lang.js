// Player-facing words. English first; Spanish and Chinese come with the content phase.
// Keep every visible string here so other languages slot in without layout changes.

const STRINGS = {
  en: {
    "title": "Hearth & Highlands",
    "tagline": "Settle the glens, raise your towers, trade across the sea.",
    "yourName": "Your name",
    "newTable": "Start a table",
    "newTableHint": "Play on this device; friends join from theirs.",
    "boardScreen": "Show the board on this screen",
    "boardScreenHint": "For a TV or laptop everyone can see; phones are the hands.",
    "joinHint": "Scan to join this table",
    "copyLink": "Copy link",
    "copied": "Copied",
    "seats": "At the table",
    "host": "host",
    "bot": "bot",
    "offline": "away",
    "you": "you",
    "remove": "Remove",
    "addBot": "Add a bot",
    "sit": "Take a seat",
    "rules": "Rules",
    "ruleSea": "Isles & Birlinns (sea rules)",
    "ruleKnights": "Clans & Longships (knights rules)",
    "map": "Map",
    "map.base": "The Highlands",
    "map.ulster": "Crossing to Ulster",
    "map.innsegall": "Innse Gall",
    "map.westerocean": "Over the Western Ocean",
    "start": "Begin",
    "needTwo": "Two or more players needed",
    "waitHost": "Waiting for {name} to begin",
    "watching": "The table is full; you're watching.",
    "connecting": "Connecting…",
    "reconnecting": "Reconnecting…",
    "replaced": "This seat is open in another tab.",
    "rejoin": "Use it here",
    "turnOf": "{name}'s turn",
    "turnN": "Turn {n}",
    "setupOf": "{name} is placing a croft",
    "winner": "{name} wins!",
    "vp": "{n} VP",
    "cards": "{n} cards",
    "newGame": "Back to the table",
    "tableSoon": "The game board arrives in the next build. The game itself is running:",
  },
};

let lang = "en";
export function t(key, vars = {}) {
  const s = (STRINGS[lang] && STRINGS[lang][key]) ?? STRINGS.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ""));
}
