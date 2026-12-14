// Each hopper's FitMon is its own pocket device, coloured from its Hearth & Highlands colours
// (highlands/avatar-list.js): major is the shell, minor the buttons. Two more are worked out:
//
//   1 primary (major)   the device's plastic shell: the top bar and the frame round the buttons
//   2 secondary (minor) the main buttons (Start session, Add exercise, Start, Log It), the + steppers
//   3 third: "screen off"  the primary sunk almost to black: everything below the device
//   4 fourth: "screen lit" the primary washed almost to white: the LCD's wall, with the floor in between
//
// Text is never left to chance: every colour that sits on another is checked for contrast
// (WCAG ratio, 4.5 for text) and pushed lighter or darker until it passes.

export const COLOURS = {
  betty: ['#ff5fa2', '#3e6fd8'],     // pink sneakers and shirt; denim overalls
  axolotl: ['#ff4f9a', '#ffd23f'],   // pink gills; gold crown
  catstar: ['#8a5cff', '#ffcf2a'],   // purple cap; gold star
  leafwish: ['#5fc23a', '#b48cff'],  // leaf green; lavender wish
  tuko: ['#ff8a2a', '#3f8fe0'],      // fox orange; blue hat
  spider: ['#3f7fe0', '#5a4774'],    // blue hearts; spider purple
  lyla: ['#5fbf5a', '#a9a9b6'],      // green onesie; grey fur
  carla: ['#ffd84a', '#a8754a'],     // yellow dress; capybara brown
  siracha: ['#e53935', '#ffffff'],   // red-lined hoodie; white duck
  ribbit: ['#6fd24a', '#8a5cff'],    // frog green; purple headphones
  moonbun: ['#b49cff', '#ffd23f'],   // lavender fur; gold moon
  captain: ['#3d5f9a', '#f6f4ef'],   // denim; white beard
  pumpking: ['#ff8a1a', '#5b2a8a'],  // pumpkin head; purple robe
};

const NIGHT = '#0d0a1c', WHITE = '#ffffff';
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };   // t of the way from a to b
const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// Move `c` toward `to` until it reads on `bg` (at least `need`), in small steps.
function readable(c, bg, need = 4.5, to = lum(bg) < 0.2 ? WHITE : NIGHT) {
  for (let t = 0; t <= 1.0001 && contrast(c, bg) < need; t += 0.05) c = mix(c, to, 0.05 / (1 - Math.min(t, 0.95)));
  return c;
}
const rgba = (h, a) => `rgba(${rgb(h).join(',')},${a})`;

export function themeFor(id) {
  const [c1, c2] = COLOURS[id] || COLOURS.betty;
  // 3: the primary sunk toward night, dark enough that light text always reads
  let c3 = mix(c1, NIGHT, 0.8);
  while (lum(c3) > 0.03) c3 = mix(c3, NIGHT, 0.15);
  const c3hi = mix(c3, c1, 0.12), deep = mix(c3, NIGHT, 0.5);
  // 4: the primary washed toward white, light enough that dark ink always reads
  let c4 = mix(c1, WHITE, 0.84);
  while (lum(c4) < 0.75) c4 = mix(c4, WHITE, 0.15);
  const c4d = mix(c1, WHITE, 0.7);
  const ink = readable(mix(c1, NIGHT, 0.85), c4, 7);             // writing on the lit screen
  const on = c => contrast(c, WHITE) >= contrast(c, ink) ? WHITE : ink;   // text on a coloured button or shell
  // A colour neither white nor ink reads on (a mid brown, a mid purple) is nudged, same hue, until one does.
  const fit = c => { const o = on(c); return readable(c, o, 4.5, o === WHITE ? NIGHT : WHITE); };
  const shell = fit(c1), btn = fit(c2);
  const text = readable(mix(c1, WHITE, 0.9), c3, 12);
  const muted = readable(mix(c1, WHITE, 0.55), c3, 4.5);
  const accent = readable(contrast(c2, c3) >= contrast(c1, c3) ? c2 : c1, c3, 4.5);   // numbers, links, the picked day
  const floor = mix(c1, '#4a4660', 0.55), floorD = mix(floor, NIGHT, 0.18);
  const shellHi = mix(shell, WHITE, 0.18), shellLo = mix(shell, NIGHT, 0.18);
  return {
    '--c1': c1, '--c2': c2, '--c3': c3, '--c4': c4,
    '--shell': shell, '--shell-hi': shellHi, '--shell-lo': shellLo, '--shell-on': on(shell), '--shell-ink': mix(c1, NIGHT, 0.55),
    '--btn': btn, '--btn-hi': mix(btn, WHITE, 0.25), '--btn-lo': mix(btn, NIGHT, 0.25), '--btn-on': on(btn),
    '--btn2': c4d, '--btn2-hi': c4, '--btn2-on': ink,
    '--bg': c3, '--bg-top': c3hi, '--bezel': deep,
    '--text': text, '--muted': muted, '--hair': rgba(text, 0.13),
    '--lime': accent, '--accent-on': on(accent), '--pink': readable(c1, c3, 3),
    '--lcd-ink': ink, '--wall': c4, '--wall-d': c4d, '--stripe': c1, '--stripe2': c2,
    '--floor': floor, '--floor-d': floorD, '--grid': rgba(ink, 0.24),
  };
}

export function applyTheme(id) {
  const vars = themeFor(id), root = document.documentElement.style;
  for (const [k, v] of Object.entries(vars)) root.setProperty(k, v);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', vars['--shell']);
  root.backgroundColor = vars['--shell'];   // the fallback Safari tints from
  try { localStorage.setItem('fitmon-bars', JSON.stringify({ top: vars['--shell'], bottom: vars['--shell-lo'] })); } catch { }
  if (vars['--shell'] !== tinted) { tinted = vars['--shell']; tint(); }
}

// iOS 26 Safari colours its top and bottom bars from a fixed, solid-coloured element touching each
// edge (not theme-color, not gradients). Two slim strips do that job, in the shell colour at the top
// and its darker shade at the bottom. They live in whatever is on top (an open dialog sits in the top
// layer, above the page), and are swapped for fresh copies so Safari samples them again.
let tinted = '';
export function tint() {
  const host = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
  if (!host) return;
  for (const id of ['tintTop', 'tintBottom']) {
    const old = document.getElementById(id);
    const bar = document.createElement('div');
    bar.id = id; bar.className = 'tintbar'; bar.setAttribute('aria-hidden', 'true');
    old?.remove();
    host.append(bar);
  }
}
if (typeof MutationObserver !== 'undefined') {   // a dialog opened or closed: move the strips on top
  new MutationObserver(() => tint()).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
}
