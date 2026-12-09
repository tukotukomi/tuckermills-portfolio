// Fixed rules data for Hearth & Highlands. Display names live in the language files;
// see LORE.md for what each key is called in the game.

export const RES = ["timber", "limestone", "chicken", "oats", "stone"];
export const COMM = ["paper", "feathers", "silver"];

export const COST = {
  road: { timber: 1, limestone: 1 },
  ship: { timber: 1, chicken: 1 },
  croft: { timber: 1, limestone: 1, chicken: 1, oats: 1 },
  tower: { oats: 2, stone: 3 },
  dev: { chicken: 1, oats: 1, stone: 1 },
  wall: { limestone: 2 },
  knight: { chicken: 1, stone: 1 },
  promote: { chicken: 1, stone: 1 },
  activate: { oats: 1 },
  ladder: { timber: 2, chicken: 1, oats: 1 }, // King of the Hill: the only way up a height
};

export const LIMITS = { road: 15, ship: 15, croft: 5, tower: 4, wall: 3, knightPerLevel: 2, ladder: 6 };
export const BANK_RES = 19;
export const BANK_COMM = 12;

// Improvement track -> the commodity that pays for it.
export const TRACKS = { learning: "paper", trade: "feathers", clan: "silver" };

export const DEV_DECK = { knight: 14, vp: 5, roads: 2, plenty: 2, monopoly: 2 };

// The 54 progress cards: same effects and counts as the standard ruleset, under our own
// names (see LORE.md).
export const PROGRESS = {
  learning: {
    chooseDice: 2, cheapImprovement: 2, freeWall: 1, swapNumbers: 2, oatsBonus: 2,
    cheapTower: 2, stoneBonus: 2, vpLearning: 1, freeRoads: 2, freePromotions: 2,
  },
  trade: { harbourTrade: 2, masterMerchant: 2, merchant: 6, merchantFleet: 2, resourceMonopoly: 4, commodityMonopoly: 2 },
  clan: {
    robberAll: 2, vpClan: 1, deserter: 2, removeRoad: 2, intrigue: 2, saboteur: 2, spy: 3, activateAll: 2, wedding: 2,
  },
};
export const PROGRESS_VP = new Set(["vpLearning", "vpClan"]);
export const PROGRESS_HAND = 4;

// Event die: three longship faces, one gate for each improvement track.
export const EVENT_FACES = ["ship", "ship", "ship", "learning", "trade", "clan"];
export const BARBARIAN_TRACK = 7;
