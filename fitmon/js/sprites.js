// FitMon buddies: Farm Hop's hoppers as 16x16 pixel sprites, in Fantasy Radio
// Companion's style. Colours come from each hopper's build function in farmhop/game.js.
// One letter per pixel, '.' is see-through.

const PAL = {
  k: '#2e2230', W: '#ffffff', w: '#fff4e6', e: '#222222', m: '#c2475f', c: '#ff9eb5',
  S: '#ffd3b4', R: '#ff5a5a', O: '#ffa53c', Y: '#ffd23f', G: '#6fd24a', B: '#46a6ff', P: '#8a5cff',
  H: '#ff8fc8', D: '#3e6fd8', d: '#2c56b0', p: '#ff5fa2',
  F: '#ff8a2a', C: '#3f8fe0', b: '#2c6fc0',
  K: '#262630', V: '#8a5cff', i: '#ff8fb0', g: '#9ee34a', r: '#e2412f',
  A: '#ffb3d1', a: '#ff8fbf', L: '#ffe0ec', X: '#ff4f9a',
  q: '#4fae36', l: '#e9f7b0', v: '#5a3cc0',
  U: '#cdb8ff', u: '#a98be8',
};

export const BUDDIES = [
  { id: 'betty', name: 'Betty Lou', bg: '#ffd6ec', pad: '#ff7fb8', px: [
    '....RRRRRRRR....',
    '...OOOOOOOOOO...',
    '..YYYYYYYYYYYY..',
    '..GYSYYSSYYSYG..',
    '..GSSSSSSSSSSG..',
    '.BSSeSSSSSSeSSB.',
    '.BScSSSSSSSScSB.',
    '.PSSSSSmmSSSSSP.',
    '..PPSSSSSSSSPP..',
    '....HDHHHHDH....',
    '..HHHDHHHHDHHH..',
    '..SSDDYDDYDDSS..',
    '...SDDDddDDDS...',
    '....DDDDDDDD....',
    '....dDD..DDd....',
    '...WWpp..ppWW...',
  ] },
  { id: 'tuko', name: 'Tuko', bg: '#ffe1c4', pad: '#ff9a3c', px: [
    '.kk..........kk.',
    '.kFk........kFk.',
    '.FwF.CCCCCC.FwF.',
    '.FwFCCCCCCCCFwF.',
    '..FFbbbbbbbbFF..',
    '..FFFFFFFFFFFF..',
    '.FFFeFFFFFFeFFF.',
    '.FwwwFFFFFFwwwF.',
    '.FwwwwwkkwwwwwF.',
    '..FwwwwmmwwwwF..',
    '...FFFFFFFFFF...',
    '..FFFwwwwwwFFF..',
    '..kFFwwwwwwFFk..',
    '....FFwwwwFF....',
    '....FFF..FFF....',
    '...kkkk..kkkk...',
  ] },
  { id: 'catstar', name: 'Catstar', bg: '#fff1b8', pad: '#ffd24a', px: [
    '..K..........K..',
    '.KiK........KiK.',
    '.KiK.VVVVVV.KiK.',
    '.KKKVVVVVVVVKKK.',
    '..KKKKKWWKKKKK..',
    '.KKKKKKWWKKKKKK.',
    '.KKgeKKWWKKgeKK.',
    '.KKggKKKKKKggKK.',
    'WKKKWWWiiWWWKKKW',
    '..KKKWWWWWWKKK..',
    '...KKKKKKKKKK...',
    '..KrKKWWWWKKrK..',
    '..WrKKWWWWKKrW..',
    '....KKWWWWKK....',
    '....KKK..KKK....',
    '...WWWW..WWWW...',
  ] },
  { id: 'axolotl', name: 'Axolotl Princess', bg: '#d9f2ff', pad: '#7fd0ff', px: [
    '......Y..Y......',
    '.....YYBBYY.....',
    '...AAAAAAAAAA...',
    'XX.AAAAAAAAAA.XX',
    '.XAAAAAAAAAAAAX.',
    'XXAAeAAAAAAeAAXX',
    '.XAcAAAAAAAAcAX.',
    'XXAAAAmmmmAAAAXX',
    '...AAAAAAAAAA...',
    '....AALLLLAA....',
    '..aAALLLLLLAAa..',
    '...AALLLLLLAA...',
    '....AALLLLAA....',
    '....AAA..AAA....',
    '....AAA..AAA....',
    '...aaaa..aaaa...',
  ] },
  { id: 'ribbit', name: 'DJ Ribbit', bg: '#dcf7c8', pad: '#6fd24a', px: [
    '...GGG....GGG...',
    '..GWWWG..GWWWG..',
    '..GWeWG..GWeWG..',
    '.vvGGGGGGGGGGvv.',
    'vHGGGGGGGGGGGGHv',
    'vHGGGGGGGGGGGGHv',
    'vHGcGGGGGGGGcGHv',
    '.vGGmmmmmmmmGGv.',
    '...GGGGGGGGGG...',
    '....GGllllGG....',
    '..qGGllllllGGq..',
    '...GGllllllGG...',
    '....GGllllGG....',
    '....GGG..GGG....',
    '....GGG..GGG....',
    '..qqqqq..qqqqq..',
  ] },
  { id: 'moonbun', name: 'Moonbun', bg: '#efe6ff', pad: '#cdb8ff', px: [
    '...UU......UU...',
    '...UiU....UiU...',
    '...UiU....UiU...',
    '...UiU....UiU...',
    '...UiU....UiU...',
    '..UUUUUUUUUUYY..',
    '.UUUUUUUUUUUUYY.',
    '.UUUeUUUUUUeUUU.',
    '.UiUUUWiiWUUUiU.',
    '..UUUUWWWWUUUU..',
    '...UUUUUUUUUU...',
    '..UUUWWWWWWUUU..',
    '..WUUWWWWWWUUW..',
    '....UUWWWWUU....',
    '....UUU..UUU....',
    '...WWWW..WWWW...',
  ] },
];

export const buddy = id => BUDDIES.find(b => b.id === id) || BUDDIES[0];

const cache = new Map();
// The sprite as a canvas, `scale` screen pixels per sprite pixel. blink: eyes shut.
export function spriteCanvas(id, scale = 4, blink = false) {
  const key = id + scale + blink;
  if (cache.has(key)) return cache.get(key);
  const px = buddy(id).px, cv = document.createElement('canvas');
  cv.width = cv.height = 16 * scale;
  const g = cv.getContext('2d');
  px.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    // Blinking: an eye becomes the colour of the face beside it.
    const col = blink && ch === 'e' ? PAL[row[x - 1]] || PAL[row[x + 1]] : PAL[ch];
    g.fillStyle = col;
    g.fillRect(x * scale, y * scale, scale, scale);
  }));
  cache.set(key, cv);
  return cv;
}

export function spriteURL(id, scale = 4) { return spriteCanvas(id, scale).toDataURL(); }
