// Little toy-style icons for the resources and commodities: flat colours with the
// game's plum ink outline, readable at 20-28 px. Each is an SVG string (24 x 24).

const INK = "#2b1d33";
const s = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

export const ICONS = {
  // Timber: three logs, end grain showing
  timber: s(`<rect x="3" y="13" width="15" height="6" rx="3" fill="#a0683a"/><circle cx="18" cy="16" r="3" fill="#e3b97a"/><circle cx="18" cy="16" r="1" fill="none"/>
    <rect x="6" y="7" width="15" height="6" rx="3" fill="#b5773f"/><circle cx="21" cy="10" r="3" fill="#e9c58a"/><circle cx="21" cy="10" r="1" fill="none"/>`),
  // Turf: a stack of cut peats
  turf: s(`<rect x="3" y="14" width="8" height="5" rx="1" fill="#5a3a26"/><rect x="12" y="14" width="9" height="5" rx="1" fill="#6b4630"/>
    <rect x="7" y="8.5" width="9" height="5" rx="1" fill="#7b5b3c"/><path d="M8 8.5c1-2 3-3 4-2.5M13 8.5c.5-1.5 2-2.5 3-2" fill="none" stroke="#6f9a4c"/>`),
  // Wool: a fleece cloud
  wool: s(`<path d="M6 17c-2.5 0-3.5-3-1.5-4.3-.6-2.4 2-4.2 4-2.7.6-2.6 4.4-3 5.4-.6 2-1.4 4.6.3 4 2.6 2.2.6 2 4.9-.5 5H6z" fill="#fbf7ee"/>
    <path d="M9 14c1 .8 2 .8 3 0M13 13c1 .8 2 .8 3 0" fill="none" stroke-width="1"/>`),
  // Oats: a tied sheaf
  oats: s(`<path d="M12 21V9M9 21l3-8M15 21l-3-8" fill="none" stroke="#a8862e"/>
    <ellipse cx="12" cy="6" rx="2" ry="3.2" fill="#e4c15e"/><ellipse cx="8" cy="8.5" rx="1.8" ry="3" fill="#ecd07a" transform="rotate(-25 8 8.5)"/>
    <ellipse cx="16" cy="8.5" rx="1.8" ry="3" fill="#ecd07a" transform="rotate(25 16 8.5)"/><rect x="9" y="14" width="6" height="2" rx="1" fill="#a0683a"/>`),
  // Stone: dressed blocks
  stone: s(`<rect x="3" y="14" width="9" height="6" rx="1.5" fill="#9a96a8"/><rect x="12" y="14" width="9" height="6" rx="1.5" fill="#8a8698"/>
    <rect x="7" y="8" width="10" height="6" rx="1.5" fill="#b4b0c2"/>`),
  // Paper: a scroll
  paper: s(`<rect x="5" y="5" width="13" height="14" rx="1" fill="#f6efdc"/><path d="M5 5a2 2 0 1 0 0 4M18 19a2 2 0 1 0 0-4" fill="#e3d6b4"/>
    <path d="M8 9h7M8 12h7M8 15h5" fill="none" stroke-width="1"/>`),
  // Tweed: a folded bolt of cloth, checked
  tweed: s(`<rect x="3" y="7" width="18" height="11" rx="2" fill="#6e4a7e"/><path d="M3 11h18M3 14.5h18M9 7v11M15 7v11" fill="none" stroke="#c9a4dd" stroke-width="1"/>
    <path d="M3 9.5h18" fill="none" stroke="#d6b254" stroke-width="0.8"/>`),
  // Silver: a coin
  silver: s(`<circle cx="12" cy="12" r="8" fill="#d4dbe2"/><circle cx="12" cy="12" r="5.5" fill="none" stroke-width="1"/>
    <path d="M12 8.5v7M10 10l2-1.5 2 1.5" fill="none" stroke-width="1.2"/>`),
};

// Style 2, "tiles": each resource a tile in a vivid take on its land's colour, with the
// shape cut out of it in cream. Only the five resources; commodities keep their icons.
const CUT = "#fffaf0";
const tile = (bg, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="1" y="1" width="22" height="22" rx="5.5" fill="${bg}" stroke="${INK}" stroke-width="1.3"/>${body}</svg>`;
export const TILE_ICONS = {
  // Timber (pine green): a pile of log ends, rings showing
  timber: tile("#14b63a", `<g fill="${CUT}"><circle cx="8.3" cy="15.6" r="3.4"/><circle cx="15.7" cy="15.6" r="3.4"/><circle cx="12" cy="9.2" r="3.4"/></g>
    <g fill="#14b63a"><circle cx="8.3" cy="15.6" r="1.1"/><circle cx="15.7" cy="15.6" r="1.1"/><circle cx="12" cy="9.2" r="1.1"/></g>`),
  // Turf (peat brown): cut peats, stacked
  turf: tile("#a8501a", `<g fill="${CUT}"><rect x="3.8" y="13.6" width="7.6" height="5" rx="1.2"/><rect x="12.6" y="13.6" width="7.6" height="5" rx="1.2"/><rect x="8.2" y="7.4" width="7.6" height="5" rx="1.2"/></g>`),
  // Wool (glen green): a fleece
  wool: tile("#8fd81e", `<path fill="${CUT}" d="M6.6 17.4c-2.4 0-3.2-2.8-1.3-4-.5-2.2 1.9-3.9 3.7-2.5.6-2.4 4.1-2.8 5-.6 1.9-1.3 4.3.3 3.7 2.4 2 .6 1.9 4.6-.5 4.7z"/>`),
  // Oats (rig gold): a tied sheaf
  oats: tile("#ffb514", `<g fill="none" stroke="${CUT}" stroke-width="1.7" stroke-linecap="round"><path d="M12 19.5V10.5M9 19.5l3-7M15 19.5l-3-7"/></g>
    <g fill="${CUT}"><ellipse cx="12" cy="6.8" rx="1.9" ry="3"/><ellipse cx="8.2" cy="9" rx="1.6" ry="2.7" transform="rotate(-25 8.2 9)"/><ellipse cx="15.8" cy="9" rx="1.6" ry="2.7" transform="rotate(25 15.8 9)"/></g>
    <rect x="9.3" y="14.3" width="5.4" height="1.8" rx=".9" fill="#ffb514"/>`),
  // Stone (crag grey): a split boulder
  stone: tile("#5a6fb0", `<path fill="${CUT}" d="M4.5 18.5 6.6 11l4.6-3.6 5.4 1.6 2.9 9.5z"/><path d="M11.2 7.4l1 5.1-3 2.4M12.2 12.5l4 1.3" fill="none" stroke="#5a6fb0" stroke-width="1.2" stroke-linecap="round"/>`),
};

// Which style to draw: "tiles" (the default) or "classic", saved on this device.
const STYLE_KEY = "highlands.iconStyle";
export const ICON_STYLES = ["tiles", "classic"];
export function iconStyle() {
  try { return localStorage.getItem(STYLE_KEY) === "classic" ? "classic" : "tiles"; } catch (e) { return "tiles"; }
}
export function setIconStyle(name) {
  try { localStorage.setItem(STYLE_KEY, name === "classic" ? "classic" : "tiles"); } catch (e) {}
}
// The icon for a resource or commodity, in the chosen style (or a given one).
export function iconFor(k, style = iconStyle()) {
  return (style === "tiles" && TILE_ICONS[k]) || ICONS[k] || "";
}
