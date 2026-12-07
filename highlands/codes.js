// Table codes, as in Farm Hop: each new table is named after a six-letter code, so a
// friend can type it in (on an iPhone, an invite link opens Safari, not the game saved
// to the Home Screen). No I, L, O, 0 or 1, which are easy to mix up. Shown as ABC-DEF.

export const CODE_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const codeRoom = (code) => "highlands-" + code;
export const roomCode = (room) => /^highlands-([A-HJKMNP-Z2-9]{6})$/.exec(room || "")?.[1] || null;
export const showCode = (code) => code.slice(0, 3) + "-" + code.slice(3);

export function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(6));
  return [...b].map((n) => CODE_ABC[n % CODE_ABC.length]).join("");
}

// What someone typed -> a code, or null. Case, spaces and dashes don't matter.
export function readCode(text) {
  const code = String(text || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === 6 && [...code].every((c) => CODE_ABC.includes(c)) ? code : null;
}
