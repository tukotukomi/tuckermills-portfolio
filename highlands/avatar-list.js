// The characters you can play as (all of Betty Lou's Farm Hop's playable characters),
// with the two colours each one's pieces may use on the board. Shared by the server
// (to check choices and give bots a character) and the browser (lobby and board).
// No three.js here: the 3D models are in avatars.js.
//
// major: the character's main colour, taken from its own model; minor: its second
// colour, used when the major is too close to someone else's.

export const AVATARS = [
  { id: "betty", name: "Betty Lou", major: "#ff5fa2", minor: "#3e6fd8" },         // pink sneakers and shirt; denim overalls
  { id: "axolotl", name: "Axolotl Princess", major: "#ff4f9a", minor: "#ffd23f" }, // pink gills; gold crown
  { id: "catstar", name: "Catstar", major: "#8a5cff", minor: "#ffcf2a" },          // purple cap; gold star
  { id: "leafwish", name: "LeafWish", major: "#5fc23a", minor: "#b48cff" },        // leaf green; lavender wish
  { id: "tuko", name: "Tuko", major: "#ff8a2a", minor: "#3f8fe0" },                // fox orange; blue hat
  { id: "ollie", name: "Ollie", major: "#23b5a4", minor: "#ff6fa8" },              // teal pack; pink stripes
  { id: "spider", name: "Spicy Spider", major: "#3f7fe0", minor: "#5a4774" },      // blue hearts; spider purple
  { id: "lyla", name: "Lyla", major: "#5fbf5a", minor: "#a9a9b6" },                // green onesie; grey fur
  { id: "carla", name: "Carla", major: "#ffd84a", minor: "#a8754a" },              // yellow dress; capybara brown
  { id: "siracha", name: "Sir Racha", major: "#e53935", minor: "#ffffff" },        // red-lined hoodie; white duck
  { id: "ribbit", name: "DJ Ribbit", major: "#6fd24a", minor: "#8a5cff" },         // frog green; purple headphones
  { id: "moonbun", name: "Moonbun", major: "#b49cff", minor: "#ffd23f" },          // lavender fur; gold moon
  { id: "captain", name: "Captain Awesome", major: "#3d5f9a", minor: "#f6f4ef" },  // denim; white beard
  { id: "pumpking", name: "Pumpking", major: "#ff8a1a", minor: "#5b2a8a" },        // pumpkin head; purple robe
];
export const AVATAR_IDS = AVATARS.map((a) => a.id);
export const avatarById = (id) => AVATARS.find((a) => a.id === id) || AVATARS[0];

// ---------- telling colours apart (CIE Lab, delta E 1976) ----------
function lab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const r = lin(n >> 16), g = lin((n >> 8) & 255), b = lin(n & 255);
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
  const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export function colorDistance(a, b) {
  const p = lab(a), q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
export const TOO_CLOSE = 30; // below this, two pieces would be hard to tell apart on the island

// Piece colours for the seats in order: each player gets their character's major
// colour unless it is too close to one already taken, then their minor colour. (If even
// that clashes, the one further from everyone else is used.)
export function pieceColors(avatarIds) {
  const taken = [];
  for (const id of avatarIds) {
    const a = avatarById(id);
    const clash = (c) => taken.some((t) => colorDistance(c, t) < TOO_CLOSE);
    let pick = a.major;
    if (clash(a.major)) {
      const nearest = (c) => Math.min(...taken.map((t) => colorDistance(c, t)));
      pick = !clash(a.minor) || nearest(a.minor) >= nearest(a.major) ? a.minor : a.major;
    }
    taken.push(pick);
  }
  return taken;
}
