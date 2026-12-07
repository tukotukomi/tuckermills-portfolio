// Pictures for the cards in your hand, shown when you raise one to look at it.
// One for each lore card, and one for each progress deck (knights rules). Flat shapes in
// the same toy style as the resource icons; all our own, drawn from Highland history
// (see LORE.md). 200 x 120, a landscape strip across the top of the card.

// Each sky's gradient gets its own id: pictures share one page, and ids are page-wide.
let skies = 0;
const sky = (a, b) => { const id = "cardsky" + skies++; return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="200" height="120" fill="url(#${id})"/>`; };
const hills = (c1, c2) => `<path d="M0 82 Q40 58 80 74 T160 66 T200 72 V120 H0Z" fill="${c1}"/><path d="M0 96 Q50 80 100 92 T200 88 V120 H0Z" fill="${c2}"/>`;
// Little sun-and-mana pictures (no letters, no runes) for the patterns on the Clerics'
// robes, each about 3 x 6, placed at [x, y, which] (the top-left of its box):
// 0 a sun with straight rays, 1 a mana orb with a wave inside, 2 a mana drop,
// 3 a small sun: a dot in a ring. Suns' rays stay straight, never bent or hooked.
const MOTIFS = [
  (x, y) => `<circle cx="${x}" cy="${y}" r="1"/>` + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const a = (i * Math.PI) / 4, c = Math.cos(a), sn = Math.sin(a); return `<path d="M${(x + c * 1.6).toFixed(2)} ${(y + sn * 1.6).toFixed(2)}L${(x + c * 2.4).toFixed(2)} ${(y + sn * 2.4).toFixed(2)}"/>`; }).join(""),
  (x, y) => `<circle cx="${x}" cy="${y}" r="1.9"/><path d="M${x - 1.5} ${y + 0.3}q0.75 -0.7 1.5 0t1.5 0"/>`,
  (x, y) => `<path d="M${x} ${y - 2.2}c1 1.3 1.6 2.2 1.6 2.9a1.6 1.6 0 0 1-3.2 0c0-.7.6-1.6 1.6-2.9z"/>`,
  (x, y) => `<circle cx="${x}" cy="${y}" r="1.7"/><circle cx="${x}" cy="${y}" r="0.5" fill="currentColor"/>`,
];
const motifs = (at, color, s = 0.85) => `<g fill="none" stroke="${color}" color="${color}" stroke-width="${(0.8 / s).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">${at.map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${s})">${MOTIFS[k % MOTIFS.length](1.5, 3)}</g>`).join("")}</g>`;
const svg = (body) => `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;

export const CARD_ART = {
  // Clerics: a hooded cleric on a dark hillside, face hidden in the hood, holding a
  // lantern out low before them, its clear light driving Gloom's red-and-purple mist back
  // off the glen. Robe and hood are worked all over in suns and mana, blue on white and white on
  // blue (the hood is blue, never plain white).
  knight: (() => {
    const clip = "clr" + skies++;
    const ROBE = "M52 118 Q57 88 62 68 Q68 60 76 60 Q86 62 90 70 Q95 92 100 118Z";
    const HOOD = "M60 58 Q58 34 74 30 Q90 32 88 56 Q84 66 74 66 Q64 66 60 58Z";
    // Rows of suns and mana: along the hem, up the front, and over the hood.
    const hem = Array.from({ length: 9 }, (_, i) => [54 + i * 5, 108, i % 2]);
    const front = Array.from({ length: 5 }, (_, i) => [73, 68 + i * 7.5, [1, 0, 2, 3, 1][i]]);
    const hood = [[62, 46, 3], [64, 38, 2], [70, 33, 3], [78, 33, 3], [84, 38, 2], [85, 46, 3]];
    return svg(`${sky("#2a1c3e", "#6a4a72")}${hills("#3e4a52", "#2c363e")}
    <path d="M200 30 Q170 40 168 60 Q150 58 146 76 Q130 80 134 100 L200 120Z" fill="#5a1a3e" opacity=".75"/>
    <path d="M200 46 Q180 52 178 68 Q164 70 160 86 Q150 92 156 120 H200Z" fill="#3a1046" opacity=".85"/>
    <g fill="#e4f2ff">${[0.26, 0.16, 0.1].map((o, i) => `<circle cx="116" cy="97" r="${58 - i * 17}" opacity="${o}"/>`).join("")}</g>
    <defs><clipPath id="${clip}"><path d="${ROBE}"/></clipPath></defs>
    <path d="${ROBE}" fill="#f4f6fa"/>
    <g clip-path="url(#${clip})">
      <rect x="40" y="103" width="70" height="16" fill="#2f6fd0"/><rect x="69" y="60" width="13" height="50" fill="#2f6fd0"/>
      <path d="M40 100.5 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0 q1.5 -2 3 0 t3 0" fill="none" stroke="#2f6fd0" stroke-width="1.2"/>
      ${motifs(hem, "#f4f6fa")}${motifs(front, "#f4f6fa")}
      ${motifs([[60, 84, 0], [87, 82, 2], [62, 74, 2], [85, 94, 0]], "#2f6fd0", 0.7)}
    </g>
    <path d="${ROBE}" fill="none" stroke="#2b1d33" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M86 72 Q98 82 112 86" fill="none" stroke="#2b1d33" stroke-width="11" stroke-linecap="round"/>
    <path d="M86 72 Q98 82 112 86" fill="none" stroke="#f4f6fa" stroke-width="7" stroke-linecap="round"/>
    <path d="M106 83.5 L111 85.5" fill="none" stroke="#2f6fd0" stroke-width="7"/>
    <path d="${HOOD}" fill="#2f6fd0" stroke="#2b1d33" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M64 58 Q63 42 74 40 Q86 42 85 56" fill="none" stroke="#f4f6fa" stroke-width="1.2"/>
    ${motifs(hood, "#f4f6fa", 0.62)}
    <ellipse cx="75" cy="52" rx="8" ry="9.5" fill="#1e1828" stroke="#2b1d33" stroke-width="2"/>
    <circle cx="72" cy="52" r="1.2" fill="#cfe4ff"/><circle cx="78" cy="52" r="1.2" fill="#cfe4ff"/>
    <g stroke="#2b1d33" stroke-width="2" stroke-linejoin="round">
      <circle cx="114" cy="86" r="3" fill="#f4f6fa"/>
      <path d="M115 88 V91" fill="none"/>
      <path d="M109 91 H121 L119 105 H111Z" fill="#f4fbff" stroke-width="2.2"/>
      <path d="M109 91 H121 M111 105 H119 M115 91 V105" fill="none" stroke="#2f6fd0" stroke-width="1.4"/>
    </g>
    <circle cx="115" cy="98" r="3.5" fill="#ffffff"/>`);
  })(),
  // Standing Stones: a ring of old stones on the machair at dusk.
  vp: svg(`${sky("#4b4580", "#f0b88a")}<circle cx="150" cy="40" r="14" fill="#ffe7a8"/>${hills("#6f7f5a", "#4f6243")}
    <g fill="#9a96a8" stroke="#2b1d33" stroke-width="2.5" stroke-linejoin="round">
      <path d="M34 98 L38 54 L48 50 L50 98Z"/><path d="M62 96 L64 62 L74 60 L76 96Z"/><path d="M90 98 L92 44 L104 40 L108 98Z"/>
      <path d="M124 96 L126 60 L136 58 L138 96Z"/><path d="M152 98 L154 66 L164 64 L166 98Z"/>
    </g>`),
  // Drovers' Gathering: a drove road winding down the glen, black cattle on it.
  roads: svg(`${sky("#9fd0f0", "#e8f4f8")}${hills("#8ab86a", "#6f9e52")}
    <path d="M200 70 Q140 76 120 88 T40 120 H86 Q120 100 150 92 T200 80Z" fill="#d9b98a" stroke="#2b1d33" stroke-width="2"/>
    <g fill="#3a2a22" stroke="#2b1d33" stroke-width="1.5">
      <ellipse cx="96" cy="102" rx="12" ry="6"/><circle cx="85" cy="99" r="4"/><ellipse cx="128" cy="90" rx="10" ry="5"/><circle cx="119" cy="88" r="3.5"/>
      <ellipse cx="156" cy="82" rx="8" ry="4"/><circle cx="149" cy="80" r="3"/>
    </g>
    <path d="M60 100 L62 80" stroke="#6b4a2a" stroke-width="3"/><circle cx="62" cy="76" r="5" fill="#f2c8a0" stroke="#2b1d33" stroke-width="1.5"/>`),
  // Good Harvest: oat stooks in the rigs under a high summer sun.
  plenty: svg(`${sky("#a8dcff", "#fff4d6")}<circle cx="40" cy="32" r="16" fill="#ffd84a"/>
    <path d="M0 78 H200 V120 H0Z" fill="#e8c45c"/>
    <g stroke="#b88a2a" stroke-width="2">${[0, 1, 2, 3].map((i) => `<path d="M0 ${86 + i * 9} H200"/>`).join("")}</g>
    <g fill="#f0d27a" stroke="#2b1d33" stroke-width="2.5" stroke-linejoin="round">
      <path d="M58 98 L70 52 L82 98Z"/><path d="M104 96 L116 46 L128 96Z"/><path d="M150 98 L162 56 L174 98Z"/>
    </g>
    <g stroke="#2b1d33" stroke-width="2"><path d="M64 80 H76"/><path d="M110 76 H122"/><path d="M156 82 H168"/></g>`),
  // Black Rent: a reiver on a hill at moonrise, a purse of black mail in his fist.
  monopoly: svg(`${sky("#1d2048", "#5a4a7a")}<circle cx="156" cy="34" r="16" fill="#e8e4ff"/>${hills("#2f3a4a", "#232a38")}
    <g fill="#14101c">
      <ellipse cx="86" cy="76" rx="26" ry="11"/><path d="M106 72 L120 60 L126 64 L114 78Z"/>
      <path d="M68 82 L64 100 M78 84 L76 100 M96 84 L98 100 M104 82 L108 100" stroke="#14101c" stroke-width="5"/>
      <path d="M80 66 L84 42 L96 42 L98 66Z"/><circle cx="90" cy="36" r="7"/><path d="M80 34 Q90 26 100 34Z"/>
      <path d="M96 48 L104 30" stroke="#14101c" stroke-width="2.5"/>
    </g>
    <path d="M104 28 Q112 22 110 34 Q104 40 100 32Z" fill="#c9a03a" stroke="#2b1d33" stroke-width="1.5"/>`),

  // Progress decks (knights rules).
  // Learning: an open book, a quill and a candle on a schoolroom desk.
  learning: svg(`<rect width="200" height="120" fill="#e9dcc0"/><rect y="86" width="200" height="34" fill="#8a5a33"/>
    <path d="M50 88 Q75 72 100 84 Q125 72 150 88 L150 52 Q125 38 100 50 Q75 38 50 52Z" fill="#fffaf0" stroke="#2b1d33" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M100 50 V84" stroke="#2b1d33" stroke-width="2"/>
    <g stroke="#9a8a70" stroke-width="1.5" fill="none">${[0, 1, 2, 3].map((i) => `<path d="M60 ${58 + i * 6} Q75 ${52 + i * 6} 92 ${58 + i * 6}"/><path d="M108 ${58 + i * 6} Q125 ${52 + i * 6} 140 ${58 + i * 6}"/>`).join("")}</g>
    <path d="M160 86 L176 30" stroke="#2b1d33" stroke-width="2"/><path d="M176 30 Q186 40 170 56 Q166 44 176 30Z" fill="#f4ead8" stroke="#2b1d33" stroke-width="1.5"/>
    <rect x="24" y="56" width="12" height="30" fill="#fffaf0" stroke="#2b1d33" stroke-width="2"/><path d="M30 54 Q26 46 30 40 Q34 46 30 54Z" fill="#ffb03a"/>`),
  // Trade: a birlinn under sail, laden for the Low Countries.
  trade: svg(`${sky("#a8dcff", "#e8f4f8")}<rect y="84" width="200" height="36" fill="#4fb4dc"/>
    <g stroke="#2b1d33" stroke-width="2.5" stroke-linejoin="round">
      <path d="M44 84 Q100 104 156 84 L148 76 H52Z" fill="#8a5a33"/><path d="M52 76 L44 62 M148 76 L158 62" stroke-width="3"/>
      <path d="M100 76 V22" stroke-width="3"/><path d="M74 28 H126 L122 66 H78Z" fill="#d6a72a"/>
    </g>
    <g fill="#fffaf0" stroke="#2b1d33" stroke-width="1.5"><rect x="64" y="66" width="12" height="10"/><rect x="124" y="66" width="12" height="10"/></g>
    <g stroke="#fffaf0" stroke-width="2" fill="none"><path d="M20 98 q8 -5 16 0"/><path d="M164 104 q8 -5 16 0"/></g>`),
  // Clan: a clan banner and a targe before a castle on its rock.
  clan: svg(`${sky("#8fb4d8", "#e8e0f0")}<path d="M110 84 L120 50 L180 50 L190 84Z" fill="#7a7a8a"/>
    <g fill="#d6cfbf" stroke="#2b1d33" stroke-width="2.5"><rect x="128" y="30" width="22" height="30"/><rect x="152" y="38" width="20" height="22"/></g>
    ${hills("#7d9a6a", "#5d7d4e")}
    <path d="M50 102 V22" stroke="#6b4a2a" stroke-width="3.5"/>
    <path d="M52 24 H96 L88 38 L96 52 H52Z" fill="#3a64a8" stroke="#2b1d33" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M60 30 L80 46 M80 30 L60 46" stroke="#fffaf0" stroke-width="4"/>
    <circle cx="92" cy="90" r="16" fill="#8a5a33" stroke="#2b1d33" stroke-width="2.5"/><circle cx="92" cy="90" r="4" fill="#c9ccd6"/>`),
};
