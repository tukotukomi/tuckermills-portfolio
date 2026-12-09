// Hex geometry for Hearth & Highlands. Pointy-top hexes in axial coordinates (q, r).
//
// Every corner of the grid is the top ("N") or bottom ("S") corner of exactly one hex,
// so a corner's id is "q,r,N" or "q,r,S". An edge's id is its two corner ids, sorted,
// joined with "|". Shared by the rules engine, the server and the browser.

export const SQRT3 = Math.sqrt(3);
export const hexKey = (q, r) => q + "," + r;
export function parseHex(k) {
  const [q, r] = k.split(",").map(Number);
  return { q, r };
}
// E, NE, NW, W, SW, SE
export const NEIGHBORS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

// Corners of hex (q, r), clockwise from the top: N, NE, SE, S, SW, NW.
export function hexCorners(q, r) {
  return [`${q},${r},N`, `${q + 1},${r - 1},S`, `${q},${r + 1},N`, `${q},${r},S`, `${q - 1},${r + 1},N`, `${q},${r - 1},S`];
}

// The three hexes that meet at a corner.
export function cornerHexes(id) {
  const [qs, rs, d] = id.split(",");
  const q = +qs, r = +rs;
  return d === "N"
    ? [hexKey(q, r), hexKey(q, r - 1), hexKey(q + 1, r - 1)]
    : [hexKey(q, r), hexKey(q - 1, r + 1), hexKey(q, r + 1)];
}

export const edgeId = (a, b) => (a < b ? a + "|" + b : b + "|" + a);

export function hexToPixel(q, r, size = 1) {
  return { x: size * SQRT3 * (q + r / 2), y: size * 1.5 * r };
}
export function cornerToPixel(id, size = 1) {
  const [q, r, d] = id.split(",");
  const p = hexToPixel(+q, +r, size);
  return { x: p.x, y: p.y + (d === "N" ? -size : size) };
}

// Builds the corner/edge graph for a list of hexes ({q, r, t}; t === "sea" for water).
export function buildTopology(hexes) {
  const hexMap = new Map();
  for (const h of hexes) hexMap.set(hexKey(h.q, h.r), h);
  const vertices = new Map(), edges = new Map(), hexVerts = new Map(), hexEdges = new Map();
  for (const [k, h] of hexMap) {
    const cs = hexCorners(h.q, h.r);
    hexVerts.set(k, cs);
    const es = [];
    for (let i = 0; i < 6; i++) {
      const a = cs[i], b = cs[(i + 1) % 6], id = edgeId(a, b);
      es.push(id);
      if (!edges.has(id)) edges.set(id, { id, v: a < b ? [a, b] : [b, a], hexes: [] });
      edges.get(id).hexes.push(k);
    }
    hexEdges.set(k, es);
    for (const c of cs) {
      if (!vertices.has(c)) vertices.set(c, { id: c, hexes: [], edges: [], adj: [] });
      vertices.get(c).hexes.push(k);
    }
  }
  // Fog is neither: nothing is built along it until it has been found.
  const isLand = (k) => { const t = hexMap.get(k).t; return t !== "sea" && t !== "fog"; };
  const isSea = (k) => hexMap.get(k).t === "sea";
  for (const e of edges.values()) {
    for (const v of e.v) vertices.get(v).edges.push(e.id);
    e.land = e.hexes.some(isLand);
    e.sea = (e.hexes.length < 2 && !e.hexes.some((k) => hexMap.get(k).t === "fog")) || e.hexes.some(isSea);
  }
  for (const v of vertices.values()) {
    v.adj = v.edges.map((eid) => {
      const [a, b] = edges.get(eid).v;
      return a === v.id ? b : a;
    });
    v.land = v.hexes.some(isLand);
    // Height (Volcanic Ruin): a corner stands as high as the highest land hex at it (where
    // buildings go), and reaches down to the lowest (low): where those differ, the corner is
    // a cliff, climbed by a Ladder up the corner itself.
    const zs = v.hexes.filter(isLand).map((k) => hexMap.get(k).z || 0);
    v.z = Math.max(0, ...zs);
    v.low = zs.length ? Math.min(...zs) : 0;
  }
  // An edge (a hex side) lies flat, at the height of the higher of its land hexes (along a
  // cliff, its top). climb: how far its two corners' tops differ (the old slope rule; kept
  // for Ladders built under it).
  for (const e of edges.values()) {
    e.level = Math.max(0, ...e.hexes.filter(isLand).map((k) => hexMap.get(k).z || 0));
    e.climb = Math.abs(vertices.get(e.v[0]).z - vertices.get(e.v[1]).z);
  }
  return { hexMap, vertices, edges, hexVerts, hexEdges };
}
