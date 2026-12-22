# Hearth & Highlands — lore and naming guide

The game is a hex-island trading and building game. Its rules follow the familiar
settle-trade-build family, but **every name, card, picture and tune is our own**,
drawn from the history of the Scots and Ulster Scots ("Scotch-Irish"): the Highlands
and Hebrides, the Anglo-Scottish Border, the short sea crossing to Ulster, and the
later voyage to the Appalachian back country.

Never use another game's name, expansion names, card names, card text or art. Code
keys (`timber`, `croft`, `knight`, ...) are plain words; players only ever see the
names below (from the language files).

## Historical grounding (what each theme rests on)

| Theme | History it draws on |
|---|---|
| **Gloom** (the robber) | Our own: a woman's shade, dark red and purple, half-seen in a mist that shrouds the tile she stands on. The fantasy side of the "Hearth": where Gloom lies, the hearth-light can't reach and nothing grows. She is driven off by Clerics bearing light, not by swords. (Before Gloom the robber was the Reiver, after the Border reivers; "black mail" in the Black Rent card still comes from them.) |
| **Black Rent** / **Blackmail** cards | The same protection-rent idea: every player must pay you. |
| **Towers** (cities) and **Barmkins** (city walls) | Border tower houses and smaller *peel* towers (mid-14th century to about 1600), and the *barmkin*, the walled yard round them. A 1535 Act of James V told landed men on the Border to build "a sufficient barmkin". Small farmers built *bastle* houses: thick walls, cattle on the ground floor. |
| **Crofts** (settlements) | Small Highland holdings; blackhouses with dry-stone walls and turf-and-thatch roofs. |
| **Drove roads** (roads) | Cattle were walked along drove roads to the great trysts (fairs) at Crieff and later Falkirk. |
| **Birlinns** (ships) | The birlinn, a Hebridean oar-and-sail galley descended from the Viking longship, ruled West Highland waters for about four centuries, into the 1600s. The Lords of the Isles kept the largest fleet in the Hebrides, and birlinns carried Highland fighters across to Ireland. |
| **Mana Torch → Mana Totem → Mana Turret** (knight levels; together, the *mana wards*) | Our own: a staff with a flame of mana, a carved stone pillar with an orb, a little round turret with a great orb floating over it. Charged (activated), they blast Tempest away with beams of mana; they also drive off Gloom. (Before these, the knights were Kern, Redshank and Galloglass, after Irish and Highland soldiers.) |
| **Tempest** (the barbarians) | Our own: a lightning dragon, female, a storm dragon of black faceted stone with lightning glowing cyan in her chest, her eyes and her open jaws, and bat wings of glowing cyan skin. She draws nearer up the track, circling closer in the far sky; when she comes, if the mana wards aren't strong enough, each losing player picks a tower and she breathes lightning on it and breaks it. She breathes her lightning; she never calls it down from the sky. Menacing, never cute. The knights rules with Tempest are called **Tempest's Fury**. (Before Tempest the barbarians were the Norse longships.) |
| **The Kraken** (the pirate) | A great red beast of the deep that rises off the Isles and holds the sea lanes. |
| **Crossing to Ulster** (sea map) | From 1609 the Plantation of Ulster settled Lowland Scots, many of them Presbyterian, in the north of Ireland. Kintyre lies only about 20 km from Antrim. |
| **Over the Western Ocean** (sea map) | Between the 1680s and 1815 at least 100,000 Ulster Scots sailed for America, landing mostly at Pennsylvania and moving into the Appalachian back country. |
| **The Seven Hunters** (sea map) | An old name for the Flannan Isles, a cluster of small islands west of Lewis, where three lighthouse keepers vanished in December 1900. |
| **Hy-Brasil** (sea map) | The phantom isle of Irish legend, drawn on sea charts west of Ireland from the 1300s on, and said to be hidden in mist but for one day every seven years. |
| **Innse Gall** (sea map) | Gaelic for the Hebrides, "islands of the foreigners", from the Norse years. |
| **Gold burns** (gold fields) | Scotland's 1869 Kildonan gold rush, panning in Highland burns (streams). |
| **Beacon Fires** card | In 1455 the Scots Parliament had beacons laid ready on the hills, so that a chain of fires could carry warning of invasion across the country in a night: one fire meant the enemy was coming, two that he was coming indeed, four that he came in great strength. (Was the Fiery Cross; renamed in 2026 because the name reads as a Ku Klux Klan reference.) |
| **The Covenant** card | The National Covenant of 1638. |
| **Learning** track | Scotland's parish schools (the 1696 Education Act set out a school in every parish) and its old universities (St Andrews, 1413). |
| **Feathers** | Hen feathers, gathered for quills, bedding and bonnet plumes (key `feathers`, was `tweed`). |

## Names players see

### Land and resources
| Code | Terrain | Gives | Commodity (towers, knights rules) |
|---|---|---|---|
| `pine` | Pinewood (old Caledonian pine forest) | Timber | Paper |
| `quarry` | Limestone Quarry (a pavement of pale limestone slabs, split by dark cracks with ferns in them, veined like marble, and a stack of cut blocks; was Turf Moss) | Limestone (key `limestone`, was `turf`) | — |
| `glen` | Hen Glen (hens running wild on bright grass, a tumbledown plank coop with a straw roof, a straw heap, the posts of an old fence; was the sheep Glen) | Chicken (key `chicken`, was `wool`) | Feathers |
| `rigs` | Mana Spring (a big glowing pond of mana on deep teal grass, like a koi pond with mana for koi: lily pads, glowing blue and purple flowers, stepping stones, a broken ring of mossy limestone, an old carved fountain and a limestone mound with mana welling up; never built ruins. The hearth-magic of the land; code key stays `oats`) | Mana | — |
| `crags` | Amethyst Crags (grey crags split open on clusters of violet crystal; code key stays `stone`) | Amethyst | Silver |
| `moor` | Heather Moor (gives nothing; Gloom starts here) | — | — |
| `gold` | Gold Burn (you choose any resource) | any | — |
| `sea` | Sea | — | — |

### Pieces
Croft (1 VP) · Tower (2 VP) · Barmkin (wall; each one lets you hold 2 more cards when a 7 is rolled) · Drove Road · Ladder (King of the Hill: the only way up a height; 2 Timber, 1 Chicken, 1 Mana; part of a road and its length) · Birlinn (ship) · Mana Torch / Mana Totem / Mana Turret (the mana wards, i.e. knights) · Gloom · the Kraken · the Chapman (the merchant: a travelling Scots pedlar)

### Maps with heights (Volcanic Ruin) and King of the Hill
Volcanic Ruin: two crescent isles, mirror images in shape (each three hexes across at its widest, tapering to one at the horns), curl round an old volcano in the middle of the sea. The volcano rises in levels: a wide base (one up), a neck of three hexes (two) and the summit, a double Gold Burn in a lava-filled crater (three): it pays twice the picks of any other gold burn, and buildings on its corners are drawn on its top. Three lava flows run down from the crater across alternate sides of the summit: no road crosses one, so no road can ring the top, and three crofts still fit on its alternate corners. The first to build on one of the summit's own corners (never the neck or base below) is **King of the Hill** (👑, +4 VP, kept for good). Four players play Volcanic Ruin to 19 (fewer, to 13). The outer ring of the base (12 hexes) lies in the haar, the only fog on the map: found, it's the base's land, one level up, or (three of the twelve) open water. Three hexes of open water part the crescents from the volcano. Each level of the volcano is a Ladder's height. Every hex side lies flat, at the height of the higher of its hexes (along a cliff, its top), so it takes a road like any other. A corner where land of two heights meets, or a raised shore over the water, is a cliff, and no birlinn can tie up under the neck or summit's cliffs. **King of the Hill** (a lightweight rules mode with the sea rules): the only way up a cliff is a Ladder up the corner itself, from your road on the lower ground there or your birlinn at a raised shore (no croft needed). A Ladder belongs to the corner, not a hex side (unlike anything in the classic game): it runs up the hex's vertical corner, so roads and birlinns still pass, and your birlinns at that corner can no longer sail. A croft on raised ground needs a road at its height or a Ladder at it. No road runs straight off a Ladder: up a Ladder, a croft first, and the road goes on from the croft along the higher ground; and a Ladder counts as a step, as a road does, so croft, road, Ladder, croft keeps the distance rule though the two crofts' corners touch; turning it on is what opens Volcanic Ruin (greyed out in the lobby without it).

### Awards
Longest Drove (longest road/route, 2 VP) · Brightest Light (largest army: most Clerics played, 2 VP) · King of the Hill (Volcanic Ruin: first to build on the summit, 4 VP, kept for good) · Shield of the Glens (beating off Tempest, 1 VP each) · Seat of Learning / Merchant Burgh / Clan Seat (the three metropolis awards, +2 VP each)

### Lore cards (development deck: base and sea rules)
| Code | Name | Effect |
|---|---|---|
| `knight` | Clerics | Drive Gloom off with light: move her (or the Kraken) and take a card; counts toward Brightest Light |
| `vp` | Standing Stones, Broch, Kirk, Ceilidh Hall, Market Cross | 1 VP, kept hidden |
| `roads` | Drovers' Gathering | Build 2 roads/birlinns free |
| `plenty` | Good Harvest | Take any 2 resources |
| `monopoly` | Black Rent | Name a resource; everyone gives you all of theirs |

### Progress cards (knights rules)
The same 54 cards and the same effects as the standard ruleset; only the names and
wording are ours. Code key in brackets.

**Learning (Kirk & School), 18 cards**
| Name | Key | × | Effect |
|---|---|---|---|
| Laird's Almanac | `chooseDice` | 2 | Play instead of rolling: choose both number dice, then roll the event die (resolved first) |
| Master Wright | `cheapImprovement` | 2 | One improvement this turn costs 1 commodity less |
| Barmkin Builders | `freeWall` | 1 | Build a barmkin free |
| Weather Lore | `swapNumbers` | 2 | Swap two number tokens (never 2, 12, 6 or 8) |
| Drawing the Wells | `oatsBonus` | 2 | 2 Mana for each Mana Wells touching your crofts/towers |
| Lime Kiln | `cheapTower` | 2 | Croft to tower for 2 Amethyst + 1 Mana |
| Quarrymen | `stoneBonus` | 2 | 2 Amethyst for each Amethyst Crags touching your crofts/towers |
| Printing Press | `vpLearning` | 1 | 1 VP, shown at once |
| Drovers' Guide | `freeRoads` | 2 | 2 free drove roads/birlinns |
| Smithy | `freePromotions` | 2 | Promote up to 2 knights free (normal rules) |

**Trade (Market & Harbour), 18 cards**
| Name | Key | × | Effect |
|---|---|---|---|
| Harbour Barter | `harbourTrade` | 2 | This turn, offer each opponent 1 resource; each must give you a commodity of their choice (none: your card comes back) |
| Burgess | `masterMerchant` | 2 | Look at the hand of a player with more VP; take any 2 cards |
| Chapman | `merchant` | 6 | Put the chapman by your croft/tower: 2:1 for that land's resource, +1 VP while you hold him |
| Herring Fleet | `merchantFleet` | 2 | This turn, one resource or commodity of your choice trades 2:1 with the bank |
| Market Day | `resourceMonopoly` | 4 | Name a resource; everyone gives you 2 (or their 1) |
| Guild Levy | `commodityMonopoly` | 2 | Name a commodity; everyone gives you 1 |

**Clan (Council & Clan), 18 cards**
| Name | Key | × | Effect |
|---|---|---|---|
| Gloomfall | `robberAll` | 2 | Move Gloom (only after Tempest first strikes); take 1 card from each player beside her |
| The Covenant | `vpClan` | 1 | 1 VP, shown at once |
| Turncoat | `deserter` | 2 | An opponent removes a mana ward of their choice; you may place one of the same rank and state (a Mana Torch if you have none of that rank; a Mana Turret needs no Fortress here) |
| Sheriff's Writ | `removeRoad` | 2 | Remove any open road/birlinn; if it was yours you may rebuild it elsewhere free |
| Feud | `intrigue` | 2 | Push out an opponent's knight standing on your road/birlinn line, without a knight of your own |
| Fire-Raising | `saboteur` | 2 | Each player with at least your VP discards half their cards |
| Informer | `spy` | 3 | Look at a player's progress cards and take 1 |
| Beacon Fires | `activateAll` | 2 | Activate all your knights free (they can't act this turn) |
| Handfasting | `wedding` | 2 | Each player with more VP gives you 2 cards of their choice |

Rules that go with them: hold at most 4 (VP cards are shown at once and don't count);
a 5th drawn on someone else's turn is discarded at once, on your own turn before you end
it; play any number, any time after rolling (Laird's Almanac before); used and discarded
cards go under their deck.

### City improvements (knights rules)
| Level | Learning (Paper) | Trade (Feathers) | Clan (Silver) |
|---|---|---|---|
| 1 | Parish School | Market Cross | Muster Ground |
| 2 | Kirk Library | Feather Hall | Clan Hall |
| 3 | Printing House — *Mill Lade*: if a roll gives you nothing, take 1 resource | Merchant Guild — *commodities trade 2:1* | Fortress — *Mana Turret allowed* |
| 4 | University (metropolis) | Royal Burgh (metropolis) | Council of the Isles (metropolis; Finlaggan was the Lordship's seat) |
| 5 | Enlightenment | Tolbooth Exchange | High Seat |

## Art direction
- Palette: heather purple, peat brown, loch slate-blue, lichen green, oat gold, limewash white. Tartan only in **our own setts**: no registered clan tartans.
- Ornament: Pictish-stone and Insular knotwork *in the style of*, drawn fresh (no traced museum pieces).
- Characters (player portraits): a drover with collie, a crofter woman at the quern, a piper, a galloglass with an axe, a Hebridean birlinn steersman, an Ulster linen weaver, a Presbyterian minister, a herring girl.
- Clerics: hooded, face hidden in shadow; robe and hood patterned all over in blue and white with sun and mana pictures (straight-rayed suns, mana orbs, drops, waves). The hood is blue, never plain white, so they can never be mistaken for the KKK. No writing and no runes: real runes are letters, and several (algiz, sowilo, tiwaz) are used as extremist symbols. Suns keep straight rays, never bent or hooked. They hold their lantern out low before them.
- Gloom: a hooded woman's shade, see-through, edges lit crimson, red eyes, gown trailing into wisps; in a drifting red-and-purple mist over her whole tile (glowing faintly at night). Not too frightening: ominous, not gory.
- Tempest: see the table above. Mana wards: pale well-stone and mana blue, a band of the owner's colour; lit when charged, dull grey when not.
- Volcanic Ruin: raised hexes stand on dark basalt columns, a paler band at each level; the summit is a basalt crater ring round a pool of lava, gold cooling on the rim. A volcano, never ruined buildings. Ladders: two wooden rails, rungs in the owner's colour, laid up the slope; one up from a birlinn runs up the hex's vertical corner, its foot in the water by the boat, so you climb from the deck to the land above.
- Birlinns: single square sail, high stem and stern posts, oars. The Kraken: a dark crimson head under a ridge of spines, big glowing gold eyes with slit pupils under brows drawn down into a glare, a hooked beak with teeth, tentacles looping through the waves and three reared up, curling over at the tips. Menacing, never gory. Moved, it rears up slapping the water, plunges under in a burst of spray and erupts at its new place, to splashes, bubbles and a low growl.

## Music
Great Highland bagpipe sound, made in the browser: a chanter on the nine-note pipe scale (low G to high A, Mixolydian with a flat 7th) over drones on A, with gracenotes between notes (the pipes can't stop the air, so gracenotes separate repeated notes). **Original tunes only**, in pipe forms: a slow air for menus, a 6/8 jig and a 2/4 march for play, a lament when the longships win, and a quickstep for the winner.
