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
