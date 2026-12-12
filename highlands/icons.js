// Little toy-style icons for the resources and commodities: flat colours with the
// game's plum ink outline, readable at 20-28 px. Each is an SVG string (24 x 24).

const INK = "#2b1d33";
const s = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

export const ICONS = {
  // Timber: three logs, end grain showing
  timber: s(`<rect x="3" y="13" width="15" height="6" rx="3" fill="#a0683a"/><circle cx="18" cy="16" r="3" fill="#e3b97a"/><circle cx="18" cy="16" r="1" fill="none"/>
    <rect x="6" y="7" width="15" height="6" rx="3" fill="#b5773f"/><circle cx="21" cy="10" r="3" fill="#e9c58a"/><circle cx="21" cy="10" r="1" fill="none"/>`),
  // Limestone: a chunky rounded rock, pale as chalk, a terrace stepped into it and a fleck
  // or two of lichen
  limestone: s(`<path d="M3.2 17.6 4.4 12.2 8 8.6l4.6-1.4 3.6 1.6 2.6-.2 2.2 3.4-.6 5.4-4.6 1.6H7z" fill="#fbfbf9"/>
    <path d="M13.8 13.8l5.4-1.2.6 4.2-4.4 1.4z" fill="#e4e8ea" stroke="none"/><path d="M5.6 15.2c1.6-.5 2.4.5 3.8.1" fill="none" stroke="#c3ccd2" stroke-width=".7"/>
    <path d="M8 8.6 9.4 13l4.4.8 2.4-5M13.8 13.8l5.4-1.2" fill="none" stroke-width="1"/>
    <circle cx="6.4" cy="15.4" r=".7" fill="#c9a64a" stroke="none"/><circle cx="16.8" cy="10.6" r=".55" fill="#c9a64a" stroke="none"/>`),
  // Chicken: a cartoon hen's head, after Farm Hop's rooster (never a drumstick): a big
  // round head on a short neck, a three-lobed red comb, an open yellow beak, a wattle,
  // a bright eye with a glint
  chicken: s(`<g fill="#e2412f"><circle cx="8.6" cy="6.6" r="2.3"/><circle cx="11.9" cy="4.9" r="2.5"/><circle cx="15.2" cy="6.2" r="2.2"/></g><g fill="#e2412f" stroke="none"><circle cx="8.6" cy="6.6" r="2.3"/><circle cx="11.9" cy="4.9" r="2.5"/><circle cx="15.2" cy="6.2" r="2.2"/></g>
    <path d="M15.6 7.4 22 11 15.6 14.6z" fill="#ffb000" stroke-width="1"/>
    <path d="M7.6 14.6C6.8 16.8 6.4 19 6.6 21.4h8.6c-.4-2.2-.2-4.4.6-6.4z" fill="#fbf7ee"/>
    <circle cx="12" cy="11.2" r="5.6" fill="#fbf7ee"/>
    <path d="M15.2 15.4c-.4 3 1.6 4.2 2.8 2.6.9-1.3 0-3.4-2.8-2.6z" fill="#e2412f"/>
    <circle cx="13.4" cy="10.2" r="1.3" fill="${INK}" stroke="none"/><circle cx="13.85" cy="9.7" r=".48" fill="#fff" stroke="none"/>`),
  // Mana (the "oats" resource): a magical orb of blue water, a wave swirling inside, a glint
  // on its glass and sparks of light about it
  oats: s(`<circle cx="12" cy="12.5" r="8" fill="#1e8fd6"/><path d="M4.3 13.6c2.4-1.6 4.6-1.6 7.2 0s4.9 1.6 8.2-.4a8 8 0 0 1-15.4.4z" fill="#5cc4f0" stroke-width="1"/>
    <path d="M7.4 9.6a5 5 0 0 1 3.4-3" fill="none" stroke="#e6f8ff" stroke-width="1.5"/><circle cx="8.1" cy="16.2" r=".9" fill="#e6f8ff" stroke="none"/>
    <path d="M20.5 2.5v3M19 4h3M3.5 19.5v2.4M2.3 20.7h2.4" fill="none" stroke="#5cc4f0" stroke-width="1.1"/>`),
  // Amethyst (the "stone" resource): three crystal points on a grey rock, pale at the tips
  stone: s(`<ellipse cx="12" cy="20" rx="9" ry="2.4" fill="#8a8498"/><g transform="matrix(1.35 0 0 1 -4.2 0)">
    <path d="M5.4 20 4.6 12.6 6.4 9.2l2.2 2.5.8 8.3z" fill="#6a2fc0"/><path d="M14.6 20l.8-7 2.2-2.6 1.8 3-.8 6.6z" fill="#6a2fc0"/>
    <path d="M10 20V9l2-4.5L14 9v11z" fill="#9a4ff0"/><path d="M12 4.5V20M6.4 9.2 7 20M17.6 10.4 16.9 20" fill="none" stroke="#c9a4ff" stroke-width="0.8"/>
    <path d="M10 9l2-4.5L14 9z" fill="#ead8ff"/></g>`),
  // Paper: a scroll
  paper: s(`<rect x="5" y="5" width="13" height="14" rx="1" fill="#f6efdc"/><path d="M5 5a2 2 0 1 0 0 4M18 19a2 2 0 1 0 0-4" fill="#e3d6b4"/>
    <path d="M8 9h7M8 12h7M8 15h5" fill="none" stroke-width="1"/>`),
  // Feathers: a hen's russet feather, a notch in its vane, its quill running down the middle
  feathers: s(`<path d="M6.2 18.6C6 12.4 10.4 5.2 19.4 3.8 19.6 7.6 18 10.4 15.6 11.6l1.4.4c-2.2 3.8-6 6.2-10.8 6.6z" fill="#c0652e"/>
    <path d="M9.4 15.6 8.8 12M12.2 13.2l-.2-4M14.6 10.6l.1-3.6" fill="none" stroke="#f0a46a" stroke-width=".9"/>
    <path d="M3.6 20.8 17.6 6" fill="none" stroke-width="1.3"/>`),
  // Silver: a coin
  silver: s(`<circle cx="12" cy="12" r="8" fill="#d4dbe2"/><circle cx="12" cy="12" r="5.5" fill="none" stroke-width="1"/>
    <path d="M12 8.5v7M10 10l2-1.5 2 1.5" fill="none" stroke-width="1.2"/>`),
};

// Style 2, "tiles": each resource a tile in a vivid take on its land's colour, with the
// shape cut out of it in cream. Commodities too, each on the colour of the resource it's
// made from (paper from timber, feathers from chicken, silver from amethyst).
const CUT = "#fffaf0";
const tile = (bg, body, edge = INK) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="1" y="1" width="22" height="22" rx="5.5" fill="${bg}" stroke="${edge}" stroke-width="1.3"/>${body}</svg>`;
export const TILE_ICONS = {
  // Timber (pine green): a pile of log ends, rings showing
  timber: tile("#14b63a", `<g fill="${CUT}"><circle cx="8.3" cy="15.6" r="3.4"/><circle cx="15.7" cy="15.6" r="3.4"/><circle cx="12" cy="9.2" r="3.4"/></g>
    <g fill="#14b63a"><circle cx="8.3" cy="15.6" r="1.1"/><circle cx="15.7" cy="15.6" r="1.1"/><circle cx="12" cy="9.2" r="1.1"/></g>`),
  // Limestone (palest marble blue): a rounded rock in bright white, inked, a terrace stepped into
  // it in soft grey, a fine marble vein across it
  limestone: tile("#d9e1e7", `<path fill="#ffffff" stroke="#2b1d33" stroke-width="1.1" stroke-linejoin="round" d="M3.6 17.8 4.8 12.6 8.2 9.2l4.4-1.3 3.4 1.5 2.4-.2 2.1 3.2-.6 5.2-4.4 1.5H7.2z"/>
    <path fill="#dfe5e9" d="M13.7 14l5.1-1.1.6 4-4.4 1.5z"/>
    <path d="M5.4 15.6c1.6-.4 2.2.6 3.6.2" fill="none" stroke="#b7c3cc" stroke-width=".7" stroke-linecap="round"/>
    <path d="M8.2 9.2 9.5 13.2l4.2.8 2.3-4.6M13.7 14l5.1-1.1" fill="none" stroke="#7f93a2" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`),
  // Chicken (glen green): the same cartoon hen's head, comb, open beak and wattle
  chicken: tile("#8fd81e", `<g fill="${CUT}"><circle cx="8.6" cy="6.6" r="2.3"/><circle cx="11.9" cy="4.9" r="2.5"/><circle cx="15.2" cy="6.2" r="2.2"/>
    <path d="M15.6 7.4 22 11 15.6 14.6z"/>
    <path d="M7.6 14.6C6.8 16.8 6.4 19 6.6 20.6h8.6c-.4-2-.2-4 .6-5.6z"/><circle cx="12" cy="11.2" r="5.6"/>
    <path d="M15.2 15.4c-.4 3 1.6 4.2 2.8 2.6.9-1.3 0-3.4-2.8-2.6z"/></g>
    <path d="M7.6 7.8A5.6 5.6 0 0 1 16.6 8" fill="none" stroke="#8fd81e" stroke-width=".9" stroke-linecap="round"/>
    <circle cx="13.4" cy="10.2" r="1.3" fill="#8fd81e"/>`),
  // Mana (well blue): an orb of water, a wave inside it, a spark beside it
  oats: tile("#1e8fd6", `<circle cx="11.5" cy="12.8" r="6.6" fill="${CUT}"/>
    <path d="M5.2 13.6c2-1.3 3.8-1.3 6 0s4 1.3 6.8-.3" fill="none" stroke="#1e8fd6" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M8 10.4a4 4 0 0 1 2.6-2.4" fill="none" stroke="#1e8fd6" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M18.8 3.4v3M17.3 4.9h3" fill="none" stroke="${CUT}" stroke-width="1.2" stroke-linecap="round"/>`),
  // Amethyst (crystal violet): a cluster of three crystal points
  stone: tile("#8a3ee0", `<g transform="matrix(1.35 0 0 1 -4.2 0)"><g fill="${CUT}"><path d="M10 19.5V9.2l2-4.4 2 4.4v10.3z"/><path d="M5.6 19.5 4.9 12.8l1.7-3.2 2 2.4.6 7.5z"/><path d="M14.8 19.5l.6-6.6 2-2.5 1.7 2.9-.7 6.2z"/></g>
    <path d="M12 7.5v12M6.6 11.4l.4 8.1M17.4 12.4l-.4 7.1" fill="none" stroke="#8a3ee0" stroke-width="0.9" stroke-linecap="round"/></g>`),
  // Paper (timber's pine green): a scroll, its rolled ends and lines of writing
  paper: tile("#14b63a", `<path fill="${CUT}" d="M6.5 5.2h10.2a1.8 1.8 0 0 1 1.8 1.8v11.6H8.3a1.8 1.8 0 0 1-1.8-1.8z"/>
    <path fill="${CUT}" stroke="#14b63a" stroke-width="1" d="M4.6 5.2a1.9 1.9 0 0 1 3.8 0v1.9H4.6zM15.6 18.6a1.9 1.9 0 1 0 3.8 0v-1.9h-3.8z"/>
    <path d="M9.2 9.6h6.6M9.2 12.4h6.6M9.2 15.2h4.4" fill="none" stroke="#14b63a" stroke-width="1.2" stroke-linecap="round"/>`),
  // Feathers (chicken's glen green): a hen's feather, a notch in its vane, its quill
  feathers: tile("#8fd81e", `<path fill="${CUT}" d="M6.2 18.6C6 12.4 10.4 5.2 19.4 3.8 19.6 7.6 18 10.4 15.6 11.6l1.4.4c-2.2 3.8-6 6.2-10.8 6.6z"/>
    <path d="M3.6 20.6 17.4 6.2" fill="none" stroke="#8fd81e" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M9.6 15.4 9 12.2M12.3 12.9l-.2-3.6M14.6 10.4l.1-3.2" fill="none" stroke="#8fd81e" stroke-width=".9" stroke-linecap="round"/>`),
  // Silver (amethyst's crystal violet): a coin, its rim and a mark struck on it
  silver: tile("#8a3ee0", `<circle cx="12" cy="12" r="7.4" fill="${CUT}"/><circle cx="12" cy="12" r="5.2" fill="none" stroke="#8a3ee0" stroke-width="1"/>
    <path d="M12 8.6v6.8M10 10.2l2-1.6 2 1.6" fill="none" stroke="#8a3ee0" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`),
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
